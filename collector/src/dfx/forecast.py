"""모레 적용환율 예상 — 당일 09:00~15:30 Yahoo 5분봉 종가 평균.

모레 적용환율은 내일 08:00 고시치이고, 그 값은 오늘 09:00~15:30 은행간 체결의
가중평균이다. 체결 내역은 비공개라 같은 구간의 Yahoo `KRW=X` 5분봉 평균으로 대신한다.
2026-09-17 ~ 12-08 의 56 영업일로 재 봤을 때 평균 오차 1.0원(중앙값 0.28원)이었고,
오차가 컸던 3건은 모두 한국 휴장일이었다 — 수집기가 휴장일을 거르는 방법은
collect.fetch_forecast 에 있다.

실제 고시치는 자정 무렵 올라오므로 이 값은 15:35 부터 약 8시간 먼저 얻는 추정이다.
저장 단위는 **체결일**이다. 어느 고시일에 대응하는지는 휴장 때문에 달라지므로
(직전 고시일이 아니라 체결일 다음 첫 고시일) 읽는 쪽이 rates.csv 와 맞춘다.

# ponytail: 평균 구간 09:00~15:30 은 MAR(~2026-12) 용이다. 2027-01 TWAP 전환 후에는
# 15:57:30~16:02:30 5분으로 바꿔야 하고, 그 오차는 첫 고시와 대조해 재야 한다.
"""

from datetime import date, datetime, time
from typing import Any

from dfx.fixing import KST
from dfx.validate import MAX_RATE, MIN_RATE

URL = "https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?interval=5m&range=5d"
OPEN, CLOSE = time(9, 0), time(15, 30)
# 구간은 5분봉 78개다. 한 번 적은 행은 다시 쓰지 않으므로 끝이 잘린 응답이 그대로
# 영구 기록이 되지 않게 거의 전부를 요구한다. 최근 59일 중 51일이 78개, 4일이 75~76개였고
# 68개 이하는 휴장·단축 거래일뿐이었다. 모자란 날은 기록 없이 넘어간다 — 틀린 행보다 낫다.
MIN_BARS = 75


class ForecastError(Exception):
    """응답 형식이 다르거나 봉이 모자라 평균을 믿을 수 없다."""


def window_mean(payload: Any, day: date) -> tuple[float, int]:
    """day(KST)의 09:00~15:30 5분봉 종가 평균과 쓴 봉 수."""
    try:
        result = payload["chart"]["result"][0]
        closes = result["indicators"]["quote"][0]["close"]
        stamps = result["timestamp"]
        values = [
            close
            for stamp, close in zip(stamps, closes)
            if isinstance(close, (int, float))
            and (at := datetime.fromtimestamp(stamp, KST)).date() == day
            and OPEN <= at.time() < CLOSE
        ]
    except (KeyError, IndexError, TypeError, ValueError, OverflowError, OSError) as exc:
        raise ForecastError(f"unexpected Yahoo response: {exc!r}") from exc

    if len(values) < MIN_BARS:
        raise ForecastError(f"{day.isoformat()}: only {len(values)} bars in window")
    mean = sum(values) / len(values)
    if not MIN_RATE <= mean <= MAX_RATE:
        raise ForecastError(f"{day.isoformat()}: mean {mean} outside [{MIN_RATE}, {MAX_RATE}]")
    return mean, len(values)
