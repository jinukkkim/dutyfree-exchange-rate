"""모레 적용환율 예상 — 서울외국환중개가 공개하는 당일 16시 TWAP.

모레 적용환율은 내일 08:00 고시치이고, 2027-01-01 부터 그 값은 오늘 16시
시간가중평균환율(TWAP, 15:57:30~16:02:30)이다. smbs 가 매시 TWAP 을 공개하므로
추정하지 않고 그 값을 그대로 읽는다. 실제 고시치는 자정 무렵 올라오므로 약 8시간
먼저 얻는다.

2026-12-30 체결분까지는 고시가 하루 평균(MAR)이라 Yahoo 5분봉의 09:00~15:30 평균으로
추정했다(forecast.csv 의 bars=78 행). 그 방법은 16시 TWAP 과 평균 2.31원, 최대 10.46원
어긋나서(2026-10~12, 58 영업일) 더는 쓸 수 없다.

저장 단위는 **체결일**이다. 어느 고시일에 대응하는지는 휴장 때문에 달라지므로
(직전 고시일이 아니라 체결일 다음 첫 고시일) 읽는 쪽이 rates.csv 와 맞춘다.
"""

import re

from dfx.validate import MAX_RATE, MIN_RATE

# TWAP 조회 화면(Twap.jsp)의 차트가 쓰는 엔드포인트다. 응답에 날짜가 없지만, 자료가 없는
# 날은 직전 날로 대신하지 않고 빈 차트를 준다(2027-01-01·02 로 확인).
URL_TEMPLATE = "http://www.smbs.biz/ExRate/Twap_xml.jsp?arr_value={day}"

# label 은 '16시' 지만 15:30 도 '15시' 로 나온 적이 있어(2026-07-03) 분까지 있는 toolText 를 본다.
_FOUR_PM = re.compile(r"value='([^']*)'\s+toolText='16:00,")


class ForecastError(Exception):
    """16시 값이 아직 없거나 믿을 수 없다."""


def parse(xml_bytes: bytes) -> float:
    """하루치 TWAP 차트 XML 에서 16시 값."""
    match = _FOUR_PM.search(xml_bytes.decode("euc-kr", errors="replace"))
    if not match:
        raise ForecastError("no 16:00 TWAP in response")
    try:
        rate = float(match[1])
    except ValueError as exc:
        raise ForecastError(f"bad 16:00 TWAP {match[1]!r}") from exc
    if not MIN_RATE <= rate <= MAX_RATE:
        raise ForecastError(f"16:00 TWAP {rate} outside [{MIN_RATE}, {MAX_RATE}]")
    return rate
