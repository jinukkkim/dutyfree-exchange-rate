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


def test_missing_closes_do_not_count_toward_the_minimum():
    bars = five_minute_bars(DAY, [1300.0] * 75 + [None] * 3)
    assert window_mean(payload(bars), DAY) == (1300.0, 75)
    with pytest.raises(ForecastError, match="only 74 bars"):
        window_mean(payload(five_minute_bars(DAY, [1300.0] * 74 + [None] * 4)), DAY)


def test_truncated_response_is_not_recorded():
    """끝이 잘린 응답(14:30 까지만)으로 낸 평균은 한 번 적히면 고칠 수 없다."""
    with pytest.raises(ForecastError, match="only 66 bars"):
        window_mean(payload(five_minute_bars(DAY, [1300.0] * 66)), DAY)


@pytest.mark.parametrize("stamp", [1e20, -1e20, float("nan")])
def test_absurd_timestamp_is_a_forecast_error(stamp):
    """예외가 새면 main() 까지 올라가 같은 회차의 rates·jpy 수집이 멈춘다."""
    bad = payload(five_minute_bars(DAY, [1300.0] * 78))
    bad["chart"]["result"][0]["timestamp"][5] = stamp
    with pytest.raises(ForecastError, match="unexpected"):
        window_mean(bad, DAY)


@pytest.mark.parametrize("bad", [{}, {"chart": {"result": None}}, {"chart": {"result": []}}, None])
def test_unexpected_shape_is_a_forecast_error(bad):
    with pytest.raises(ForecastError, match="unexpected"):
        window_mean(bad, DAY)


def test_out_of_range_mean_is_rejected():
    with pytest.raises(ForecastError, match="outside"):
        window_mean(payload(five_minute_bars(DAY, [13.0] * 78)), DAY)
