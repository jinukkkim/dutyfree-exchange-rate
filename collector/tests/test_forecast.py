"""Yahoo 5분봉 → 09:00~15:30 평균. 구간·날짜·결측을 고정한다."""

from datetime import date, datetime, time

import pytest

from dfx.fixing import KST
from dfx.forecast import ForecastError, window_mean

DAY = date(2026, 12, 9)


def payload(bars):
    """bars: (날짜, 시각, 종가) — 종가 None 은 거래 없는 봉."""
    stamps = [int(datetime.combine(d, t, KST).timestamp()) for d, t, _ in bars]
    return {"chart": {"result": [{
        "timestamp": stamps,
        "indicators": {"quote": [{"close": [c for _, _, c in bars]}]},
    }]}}


def five_minute_bars(day, closes, start=(9, 0)):
    minutes = start[0] * 60 + start[1]
    return [(day, time((minutes + 5 * i) // 60, (minutes + 5 * i) % 60), c) for i, c in enumerate(closes)]


def test_mean_covers_exactly_the_interbank_session():
    inside = five_minute_bars(DAY, [1300.0] * 78)  # 09:00 ~ 15:25 봉
    outside = [
        (DAY, time(8, 55), 9999.0),  # 개장 전
        (DAY, time(15, 30), 9999.0),  # 15:30 봉은 마감 이후 구간
        (date(2026, 12, 8), time(10, 0), 9999.0),  # 다른 날
    ]
    assert window_mean(payload(outside + inside), DAY) == (1300.0, 78)


def test_missing_closes_are_skipped_but_count_toward_the_minimum():
    bars = five_minute_bars(DAY, [1300.0] * 70 + [None] * 8)
    assert window_mean(payload(bars), DAY) == (1300.0, 70)
    with pytest.raises(ForecastError, match="only 59 bars"):
        window_mean(payload(five_minute_bars(DAY, [1300.0] * 59 + [None] * 19)), DAY)


@pytest.mark.parametrize("bad", [{}, {"chart": {"result": None}}, {"chart": {"result": []}}, None])
def test_unexpected_shape_is_a_forecast_error(bad):
    with pytest.raises(ForecastError, match="unexpected"):
        window_mean(bad, DAY)


def test_out_of_range_mean_is_rejected():
    with pytest.raises(ForecastError, match="outside"):
        window_mean(payload(five_minute_bars(DAY, [13.0] * 78)), DAY)
