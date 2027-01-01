"""smbs TWAP 차트 XML → 16시 값."""

import pytest

from dfx.forecast import ForecastError, parse


def xml(*points):
    sets = "".join(f"<set label='{t[:2]}시' value='{v}' toolText='{t}, {v}' />\n" for t, v in points)
    return f'<?xml version="1.0" encoding="EUC-KR"?><chart caption=\'TWAP\'>{sets}</chart>'.encode("euc-kr")


def test_reads_the_four_pm_value_only():
    # 2026-12-31 실제 응답의 일부.
    assert parse(xml(("15:00", "1326.1"), ("16:00", "1328.8"), ("17:00", "1329.7"))) == 1328.8


@pytest.mark.parametrize("body", [
    xml(),  # 자료 없는 날
    xml(("14:00", "1329.1"), ("15:00", "1326.1")),  # 16시 값이 아직 안 올라온 때
    b"<html>error</html>",
], ids=["empty", "not-yet", "html"])
def test_missing_four_pm_is_an_error(body):
    with pytest.raises(ForecastError, match="no 16:00"):
        parse(body)


@pytest.mark.parametrize("value, message", [("", "bad"), ("-", "bad"), ("0", "outside"), ("nan", "outside")])
def test_unusable_value_is_rejected(value, message):
    """한 번 적은 행은 다시 쓰지 않으므로 이상한 값은 적지 않는다."""
    with pytest.raises(ForecastError, match=message):
        parse(xml(("16:00", value)))
