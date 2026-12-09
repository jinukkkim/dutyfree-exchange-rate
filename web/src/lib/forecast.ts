import { isBusinessDay, nextFixingDate } from "./freshness"
import { appliedOn, isTomorrowConfirmed, nextDay, type Rate } from "./rates"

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
// 숨기는 날에는 index.html 제목, og.ts 검색 설명·미리보기 문구, 가이드의 "모레" 문장도 같이 뺀다.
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
 * 예상이 화면에 오르는 시각(KST). 수집은 매시 17분(.github/workflows/collect.yml)에
 * 돌고 15:35 이전 회차는 예상을 쓰지 않으므로(collector FORECAST_AFTER) 첫 기록은
 * 16:17 이다. 거기에 기록 커밋 → Vercel 재배포가 2~3분이라 16:20 으로 둔다.
 */
export const FORECAST_SHOWN_AT = "16:20"

export type DayAfter =
  | { kind: "confirmed"; value: number } // 이미 나온 고시가 이어진다 (금·토·휴장 앞)
  | { kind: "forecast"; value: number } // 체결 평균으로 낸 예상
  | { kind: "pending"; at: string; late: boolean } // 오늘 체결분 계산 전

/**
 * 모레(오늘+2일)에 적용될 환율. 보여줄 수 없으면 null.
 *
 * 모레 적용값은 **내일 이전의 마지막 고시**다. 내일이 고시일이면 그 고시는 아직
 * 안 나왔고, 직전 체결일 09:00~15:30 체결이 정한다(그래서 예상). 내일이 고시일이
 * 아니면(토·일·휴장) 이미 나온 직전 고시가 이어지므로 확정이다.
 *
 * 예상 행은 "체결일 다음 첫 고시가 내일인 것"을 고른다. 평일에는 오늘 행이고,
 * 일요일에는 금요일 행이다(월요일 고시를 금요일 체결이 정한다).
 *
 * 숨기는 경우: 내일 값이 확정이 아닐 때(고시 전·낡음), 그 고시가 2027 TWAP 이후일
 * 때(평균 구간이 다르다), 그리고 평일이 아닌데 행이 없을 때(기다려도 오지 않는다).
 * 오늘이 영업일이고 행만 없으면 계산 전이다.
 */
export function dayAfter(
  forecasts: Forecast[],
  rates: Rate[],
  today: string,
  minutesNow: number,
): DayAfter | null {
  if (!isTomorrowConfirmed(rates, today)) return null
  const tomorrow = nextDay(today)
  const target = nextDay(tomorrow)

  if (!isBusinessDay(new Date(`${tomorrow}T00:00:00Z`))) {
    const carried = appliedOn(rates, target)
    return carried ? { kind: "confirmed", value: carried.rate } : null
  }

  if (tomorrow >= MAR_UNTIL) return null
  const row = forecasts.find((forecast) => nextFixingDate(forecast.tradeDate) === tomorrow)
  if (row) return { kind: "forecast", value: row.value }

  if (!isBusinessDay(new Date(`${today}T00:00:00Z`))) return null
  const [hour, minute] = FORECAST_SHOWN_AT.split(":").map(Number)
  return { kind: "pending", at: FORECAST_SHOWN_AT, late: minutesNow >= hour * 60 + minute }
}
