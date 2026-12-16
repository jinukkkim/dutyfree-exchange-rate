"""수집 엔트리포인트. GitHub Actions 가 매시간 호출한다.

규정상 고시는 "영업일 1회 08:00" 이지만 그것은 제도상의 시각이고, 값은 훨씬 먼저
원본에 올라온다 — 직전 영업일 09:00~15:30 체결분의 가중평균이므로 15:30 이면 이미
계산이 끝난 값이다. 실제로 2026-09-21(월) 고시치는 그날 03:08 에 이미 조회됐다.

적용환율은 00시에 전환되므로, 하루 한 번 09:00 에만 받으면 이미 확정된 내일치를
최대 17시간 동안 "예상" 으로 표시하게 된다. 이 프로젝트의 주장이 "예측이 아니다"
인 이상 그 구간이 곧 틀린 표시다. 그래서 매시간 돌린다.

창을 좁히지 않고 24시간 균일하게 도는 이유: 공표 시각을 아무도 모른다. 원본은
날짜와 값만 주고 공표 시각을 주지 않으므로 과거 데이터로는 영영 알 수 없다.
대신 upsert 가 값이 안 바뀐 행을 건드리지 않으므로 `collected_at` 이 곧 "그 값을
처음 본 시각" 이 되고, 매시간 돌리면 그것이 ±1시간 정밀도의 공표 시각 관측치가
된다. 몇 주 쌓인 뒤에 창을 좁힐지 정하면 된다. 2027-01-01 에 산출식이 TWAP(16:00
기준)로 바뀌므로, 지금 창을 박아두면 어차피 그때 틀린 창이 된다.

하루치가 아니라 최근 10일을 겹쳐 받는다. 장애나 연휴로 빠진 날이 자동으로 메워지고,
과거 값이 정정되면 그때 드러난다.
"""

import csv
import os
import subprocess
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from time import sleep

import httpx

from dfx import HEADERS, ecos, forecast, reference, smbs, ssgdfs
from dfx.fixing import KST, fixing_for, now_kst, today_kst
from dfx.store import (
    Row,
    method_for,
    read_forecast,
    read_jpy,
    read_rates,
    read_reference_rates,
    read_seen,
    upsert,
    write_forecast,
    write_jpy,
    write_rates,
    write_reference_rates,
    write_seen,
)
from dfx.validate import ValidationError, check_range, is_abnormal_move

REPO_ROOT = Path(__file__).resolve().parents[3]
RATES_PATH = REPO_ROOT / "data" / "rates.csv"
ECOS_SEEN_PATH = REPO_ROOT / "data" / "ecos_seen.csv"
JPY_PATH = REPO_ROOT / "data" / "jpy.csv"
REFERENCE_PATH = REPO_ROOT / "data" / "reference.csv"
FORECAST_PATH = REPO_ROOT / "data" / "forecast.csv"

OVERLAP_DAYS = 10
FORECAST_AFTER = time(15, 35)  # 체결 구간 마감(15:30) 뒤 마지막 봉이 확정될 시간
STALE_AFTER_DAYS = 7  # 한국 최장 연휴가 설·추석 + 주말로 5일 안팎이다
TIMEOUT = httpx.Timeout(45.0)
USD_RETRY_WAITS = (5, 20)  # 초. 다음 시도 전에 쉬는 시간이고, 개수가 곧 재시도 횟수다


def fetch_usd(client: httpx.Client, start: date, end: date) -> list[tuple[date, float]]:
    """달러 매매기준율. 원본이 가끔 302·5xx 를 주거나 응답을 끌어서 몇 번 더 묻는다.

    엔·대만달러 조회는 재시도하지 않는다. 실패해도 경고로 끝나고 다음 회차가 채우는
    값인데, 원본이 느린 날 그 재시도가 작업 제한 10분을 다 쓰면 달러까지 저장되지
    않는다. 연결 실패(ConnectError·ConnectTimeout)를 뺀 것도 같은 이유다 —
    HTTPTransport(retries=3) 가 이미 재시도했다.
    """
    for wait in USD_RETRY_WAITS:
        try:
            return smbs.fetch_window(client, start, end)
        except (httpx.HTTPStatusError, httpx.ReadTimeout, httpx.ReadError, httpx.RemoteProtocolError) as exc:
            print(f"WARN smbs usd failed, retrying in {wait}s: {exc}", file=sys.stderr)
            sleep(wait)
    return smbs.fetch_window(client, start, end)


def fetch_jpy(client: httpx.Client, start: date, end: date) -> list[tuple[date, float]] | None:
    """원/100엔 재정환율. /ja 의 엔 환산 참고값용이라 실패해도 수집을 막지 않는다.

    범위 밖 행은 버린다. 화면에 그대로 곱해지는 숫자라 이상한 값은 내보내지
    않는다 (2016 년 이후 실제 범위는 약 800~1,100). 행 단위로 버리는 까닭: 응답을
    통째로 버리면 이상치 하나가 10일 창에서 빠질 때까지 정상인 새 값도 막힌다.
    단위가 바뀌는 식의 형식 변경이면 모든 행이 걸러져 결국 아무것도 쓰지 않는다.
    """
    try:
        rows = smbs.fetch_window(client, start, end, "JPY")
    except (httpx.HTTPError, smbs.ParseError) as exc:
        print(f"WARN jpy unavailable: {exc}", file=sys.stderr)
        return None
    good = [(d, rate) for d, rate in rows if 500 < rate < 2000]
    if len(good) < len(rows):
        print(f"WARN jpy out of range, skipped: {sorted(set(rows) - set(good))}", file=sys.stderr)
    return good


def fetch_ecos(client: httpx.Client, start: date, end: date) -> list[tuple[date, float]] | None:
    """ECOS 의 같은 구간. 실패하면 None — ssgdfs 와 같은 이유로 수집을 막지 않는다.

    ssgdfs 와 달리 매 회차 부른다. 처음 본 시각을 재려면 smbs 보다 늦게
    올라오는 회차도 봐야 하고, 남의 상용 사이트가 아니라 공개 API 라 매시간
    한 번은 부담이 아니다.
    """
    key = os.environ.get("ECOS_API_KEY")
    if not key:
        print("WARN ecos skipped: ECOS_API_KEY not set", file=sys.stderr)
        return None
    try:
        response = client.get(
            ecos.URL_TEMPLATE.format(key=key, start=start, end=end), headers=HEADERS
        )
        response.raise_for_status()
        return ecos.parse(response.json())
    except (httpx.HTTPError, ValueError, ecos.EcosError) as exc:
        # 키가 URL 경로에 들어가고 httpx 예외는 URL 을 메시지에 품는다. Actions 가
        # 시크릿을 가려 주지만, 공개 저장소 로그에 키를 맡기지 않는다.
        print(f"WARN ecos unavailable: {str(exc).replace(key, '***')}", file=sys.stderr)
        return None


def cross_check(client: httpx.Client, rows: list[tuple[date, float]], today: date) -> bool:
    """신세계가 게시한 당일 적용환율이 우리 매핑과 일치하는지 본다.

    실패해도 예외를 올리지 않는다. 검증 소스이지 1차 소스가 아니다.
    """
    expected_fixing = fixing_for([d for d, _ in rows], today)
    if expected_fixing is None:
        return False
    expected = dict(rows)[expected_fixing]

    try:
        response = client.get(ssgdfs.URL, headers=HEADERS, follow_redirects=True)
        response.raise_for_status()
        posted = ssgdfs.parse_today_rate(response.text)
    except (httpx.HTTPError, ssgdfs.CrossCheckError) as exc:
        print(f"WARN cross-check unavailable: {exc}", file=sys.stderr)
        return False

    if abs(posted - expected) > 0.005:
        print(
            f"WARN cross-check mismatch: ssgdfs={posted} smbs={expected} "
            f"(fixing {expected_fixing.isoformat()})",
            file=sys.stderr,
        )
        return False
    return True


def record_ecos(
    ecos_rows: list[tuple[date, float]], smbs_rows: dict[date, float], collected_at: str
) -> list[date]:
    """smbs 와 값을 대조하고, 처음 보는 고시일에 지금 시각을 적는다.

    불일치는 경고만 한다. 10년치가 전부 일치했던 공식 사본과 어긋났다면 smbs 쪽이
    의심스럽지만, 어느 쪽이 맞는지 수집기가 판정할 수는 없다.
    """
    for fixing_date, rate in ecos_rows:
        expected = smbs_rows.get(fixing_date)
        if expected is not None and abs(expected - rate) > 0.005:
            print(
                f"WARN ecos mismatch on {fixing_date.isoformat()}: "
                f"ecos={rate} smbs={expected}",
                file=sys.stderr,
            )

    seen = read_seen(ECOS_SEEN_PATH)
    new = [d for d, _ in ecos_rows if d not in seen]
    if new:
        seen.update({d: (r, collected_at) for d, r in ecos_rows if d in new})
        write_seen(ECOS_SEEN_PATH, seen)
    return new


def fetch_forecast(
    client: httpx.Client, today: date, now: datetime, fixing_dates: set[date]
) -> tuple[float, int] | None:
    """오늘 체결분으로 낸 모레 예상. 낼 때가 아니거나 실패하면 None.

    ssgdfs·ECOS 와 같은 이유로 실패해도 수집을 막지 않는다. 비공식 소스라 429 나
    형식 변경이 언제든 있고, 예상이 없어도 사이트는 확정치만으로 정상이다.

    휴장일은 오늘자 고시가 있는지로 가린다. 고시는 영업일 08:00 에만 나오므로 오늘
    고시가 있으면 오늘은 영업일이다. Yahoo 는 한국 휴장일에도 거래돼서, 거르지 않으면
    추석·대체공휴일에 엉뚱한 평균이 적힌다(백테스트의 큰 오차 3건이 전부 그랬다).
    공휴일 달력을 따로 두지 않는 것도 fixing_for 와 같은 발상이다.

    15:35 이후 회차가 하루 여덟 번 있으므로(16:17 ~ 23:17) 한 번 놓쳐도 그날 안에
    채워진다. 이미 적힌 날은 Yahoo 를 다시 치지 않는다.
    """
    if today not in fixing_dates or now.time() < FORECAST_AFTER:
        return None
    try:
        if today in read_forecast(FORECAST_PATH):
            return None
        response = client.get(forecast.URL, headers=HEADERS)
        response.raise_for_status()
        return forecast.window_mean(response.json(), today)
    except (httpx.HTTPError, ValueError, TypeError, OSError, KeyError, csv.Error, forecast.ForecastError) as exc:
        # 손상된 forecast.csv 도 여기서 걸러 본 수집을 막지 않는다. 덮어쓰지 않는다.
        print(f"WARN forecast unavailable: {exc}", file=sys.stderr)
        return None


def main() -> int:
    today = today_kst()
    now = now_kst()
    collected_at = now.isoformat(timespec="seconds")

    # 재시도가 없으면 원본의 순간 장애가 그대로 실패가 된다. 하루 1회일 때는
    # 넘어갈 만했지만 매시간이면 딸꾹질 한 번이 실패 메일 한 통이다. 여기의 retries 는
    # 연결 실패만 다시 시도한다. 302·5xx·응답 지연은 fetch_usd 가 맡는다.
    with httpx.Client(timeout=TIMEOUT, transport=httpx.HTTPTransport(retries=3)) as client:
        start = today - timedelta(days=OVERLAP_DAYS)
        try:
            fetched = fetch_usd(client, start, today)
        except (httpx.HTTPError, smbs.ParseError) as exc:
            print(f"FATAL collection failed: {exc}", file=sys.stderr)
            return 1
        ecos_rows = fetch_ecos(client, start, today)
        jpy_rows = fetch_jpy(client, start, today)
        reference_rows = reference.fetch(client, start, today)
        forecast_row = fetch_forecast(client, today, now, {d for d, _ in fetched})

        existing = read_rates(RATES_PATH)
        known = {row.fixing_date: row.rate for row in existing}
        known_dates = sorted(known)

        checked: list[tuple[date, float, str]] = []
        for fixing_date, rate in fetched:
            try:
                check_range(rate, fixing_date)
            except ValidationError as exc:
                print(f"FATAL {exc}", file=sys.stderr)
                return 1

            # 달력상 어제가 아니라 **직전 고시일**을 본다. 고시는 영업일에만 있으므로
            # 어제로 찾으면 월요일과 연휴 다음 첫 거래일에 previous 가 None 이 되어
            # 검사가 통째로 빠진다 — 며칠치가 몰려 변동이 가장 클 수 있는 바로 그 날이다.
            previous_date = fixing_for(known_dates, fixing_date)
            previous = known.get(previous_date) if previous_date is not None else None
            if previous is not None and is_abnormal_move(previous, rate):
                print(
                    f"WARN abnormal move on {fixing_date.isoformat()}: "
                    f"{previous} -> {rate}",
                    file=sys.stderr,
                )

            checked.append((fixing_date, rate, method_for(fixing_date)))

        # 교차검증은 쓸 값이 있을 때만 한다. 매시간 도는 24 회 중 새 고시가 들어오는
        # 회차는 하루 한 번뿐인데, 나머지 23 번까지 남의 상용 사이트를 칠 이유가 없다.
        #
        # 변경 여부를 여기서 다시 판정하지 않고 upsert 에 물어본다. 같은 규칙
        # (rate, method 만 비교) 이 두 군데로 갈라지면 언젠가 어긋나고, 어긋난 쪽이
        # 교차검증을 조용히 건너뛰어도 아무 증상이 없다.
        _, pending = upsert(
            existing, [Row(d, r, m, "smbs", collected_at) for d, r, m in checked]
        )
        verified = cross_check(client, fetched, today) if pending else False

    source = "smbs+ssgdfs" if verified else "smbs"
    merged, changed = upsert(
        existing, [Row(d, r, m, source, collected_at) for d, r, m in checked]
    )

    latest = merged[-1].fixing_date
    if (today - latest).days > STALE_AFTER_DAYS:
        print(
            f"WARN data stale: latest fixing {latest.isoformat()} is "
            f"{(today - latest).days} days old",
            file=sys.stderr,
        )

    newly_seen = record_ecos(ecos_rows or [], dict(fetched), collected_at)

    # 재정환율은 달러 매매기준율보다 늦게(08:30 전) 올라와서, 새 엔 값만 들어오는
    # 회차가 따로 생긴다.
    jpy = read_jpy(JPY_PATH)
    jpy_merged = {**jpy, **dict(jpy_rows or [])}
    jpy_changed = jpy_merged != jpy

    reference_changes = []
    try:
        references = read_reference_rates(REFERENCE_PATH)
        reference_merged = {**references, **{(r.fixing_date, r.currency): r for r in reference_rows}}
        reference_changes = [row for key, row in reference_merged.items() if references.get(key) != row]
    except (OSError, ValueError, KeyError, TypeError, csv.Error) as exc:
        # 빈 이력으로 대체해 덮어쓰지 않는다. 손상된 원본은 복구할 수 있게 남긴다.
        print(f"WARN reference update skipped: {exc}", file=sys.stderr)

    if changed == 0 and not newly_seen and not jpy_changed and not reference_changes and not forecast_row:
        print(f"no change (latest fixing {latest.isoformat()})")
        return 0

    paths = []
    if changed:
        write_rates(RATES_PATH, merged)
        paths.append(str(RATES_PATH))
        message = f"data(collect): rates through {latest.isoformat()}"
    elif newly_seen:
        message = f"data(collect): ecos seen through {max(newly_seen).isoformat()}"
    elif jpy_changed:
        message = f"data(collect): jpy through {max(jpy_merged).isoformat()}"
    elif reference_changes:
        message = f"data(collect): reference rates through {max(r.fixing_date for r in reference_changes).isoformat()}"
    else:
        message = f"data(collect): day-after forecast from {today.isoformat()} trading"
    if newly_seen:
        paths.append(str(ECOS_SEEN_PATH))
    if jpy_changed:
        write_jpy(JPY_PATH, jpy_merged)
        paths.append(str(JPY_PATH))
    if reference_changes:
        write_reference_rates(REFERENCE_PATH, reference_merged)
        paths.append(str(REFERENCE_PATH))

    if forecast_row:
        value, bars = forecast_row
        write_forecast(FORECAST_PATH, {**read_forecast(FORECAST_PATH), today: (value, bars, collected_at)})
        paths.append(str(FORECAST_PATH))

    subprocess.run(["git", "add", *paths], cwd=REPO_ROOT, check=True)
    subprocess.run(["git", "commit", "-m", message], cwd=REPO_ROOT, check=True)
    # 체크아웃은 잡 시작 시점의 스냅샷이다. 그 뒤 push 까지 사이에 main 이 움직이면
    # non-fast-forward 로 거부되고, 데이터와 무관한 남의 머지 때문에 실패 메일이
    # 날아간다. 지운 collect.sh 도 같은 이유로 push 전에 pull 을 먼저 했다.
    subprocess.run(["git", "pull", "--rebase"], cwd=REPO_ROOT, check=True)
    subprocess.run(["git", "push"], cwd=REPO_ROOT, check=True)
    print(
        f"committed {changed} row(s), {len(newly_seen)} ecos first-seen, "
        f"jpy {'updated' if jpy_changed else 'unchanged'}, "
        f"references {'updated' if reference_changes else 'unchanged'}, "
        f"forecast {'recorded' if forecast_row else 'unchanged'}, latest fixing {latest.isoformat()}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
