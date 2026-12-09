import { nextFixingDate } from "./freshness"
import { nextDay, type Rate } from "./rates"

/** data/forecast.csv 의 한 행. 체결일 하나가 낸 모레 적용환율 예상이다. */
export type Forecast = { tradeDate: string; value: number }

/**
 * 예상 오차의 반폭(원). 수집기가 휴장일을 거른 영업일 53일을 되짚어 본 최대 오차가
 * 1.08원이었다(collector/src/dfx/forecast.py). 차트의 막대 길이가 이 값이다.
 */
export const FORECAST_ERROR = 1.1

// 예상의 평균 구간(09:00~15:30)은 2026 년까지의 시장평균환율(MAR) 용이다.
// 2027-01-01 TWAP 전환 후에는 수집기 구간을 15:57:30~16:02:30 으로 바꾸고
// 새 오차를 잰 다음에 이 날짜를 올린다. 그 전에는 틀린 예상을 내지 않고 숨긴다.
const MAR_UNTIL = "2027-01-01"

export function parseForecasts(csv: string): Forecast[] {
  return csv
    .trim()
    .split("\n")
    .slice(1)
    .flatMap((line) => {
      const [tradeDate, raw] = line.trim().split(",")
      const value = Number(raw)
      return /^\d{4}-\d{2}-\d{2}$/.test(tradeDate) && Number.isFinite(value) && value > 0
        ? [{ tradeDate, value }]
        : []
    })
}

/**
 * 오늘 화면에 올릴 모레 적용환율 예상. 올릴 수 없으면 null.
 *
 * 오늘 체결분(09:00~15:30)이 내일 고시를 정하고, 그 고시가 모레 적용된다. 그래서
 * 체결일이 오늘인 행만 쓴다 — 어제 행은 이미 고시가 나와 확정으로 바뀐 값이다.
 *
 * 내일이 고시일이 아니면(금요일·연휴 앞) 숨긴다. 이 예상은 **다음 고시**의 값이고,
 * 그 고시는 모레가 아니라 더 뒤에 적용된다. 목록이 덮지 못한 날짜도 같은 이유로
 * 숨긴다(nextFixingDate 가 null).
 *
 * 오늘 고시가 있어야 한다. 내일 값이 확정이어야 "▲ 2.46" 이 무엇에 대한 차이인지
 * 말이 된다. 주말·휴장일에는 수집기가 행을 쓰지 않으므로 이 검사가 둘째 안전망이다.
 */
export function dayAfterForecast(
  forecasts: Forecast[],
  rates: Rate[],
  today: string,
): number | null {
  const row = forecasts.find((forecast) => forecast.tradeDate === today)
  if (!row) return null
  if (nextFixingDate(today) !== nextDay(today) || nextDay(today) >= MAR_UNTIL) return null
  if (!rates.some((rate) => rate.fixingDate === today)) return null
  return row.value
}
