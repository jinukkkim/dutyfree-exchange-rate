import { pick, type Lang } from "./format"
import { isBusinessDay, nextFixingDate } from "./freshness"
import { isTomorrowConfirmed, nextDay, type Rate } from "./rates"

/** data/forecast.csv 의 한 행. 체결일 하나가 낸 다음 고시 예상이다. */
export type Forecast = { tradeDate: string; value: number }

/**
 * 예상 오차의 반폭(원). 차트의 막대 길이가 이 값이다. 2026년 방식(하루 평균 추정)으로 잰
 * 폭이다. 2027년부터는 고시의 재료인 16시 TWAP 을 그대로 쓰므로 오차가 없어야 하지만,
 * 실제 고시와 계속 같은지 확인할 때까지 Beta 표시와 함께 그대로 둔다.
 */
export const FORECAST_ERROR = 1.1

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
 * 돌고 16:03 이전 회차는 예상을 쓰지 않으므로(collector FORECAST_AFTER) 첫 기록은
 * 16:17 이다. 거기에 기록 커밋 → Vercel 재배포가 2~3분이라 16:20 으로 둔다.
 */
export const FORECAST_SHOWN_AT = "16:20"

export type DayAfter =
  | { kind: "forecast"; date: string; value: number } // 16시 TWAP 으로 낸 예상
  | { kind: "pending"; date: string; at: string; late: boolean } // 오늘 16시 값 수집 전

/**
 * 다음에 바뀌는 환율과 그 값이 처음 적용되는 날(date). 보여줄 수 없으면 null.
 *
 * 다음 고시일 D 의 값은 D+1 부터 적용된다. 그 고시는 아직 안 나왔고 직전 체결일
 * 16시 TWAP 이 정하므로 늘 예상이다. 날짜는 대개 달력상 모레(목요일이면 토요일)이고,
 * 금·토요일에만 화요일이다(월요일 고시 = 금요일 체결). 주말 내내 이어지는 내일 값을
 * 되풀이하지 않고 다음에 바뀌는 값을 미리 보여 준다.
 *
 * 예상 행은 "체결일 다음 첫 고시가 다음 영업일인 것"을 고른다. 평일에는 오늘 행이고,
 * 토·일요일에는 금요일 행이다.
 *
 * 숨기는 경우: 내일 값이 확정이 아닐 때(고시 전·낡음), 그 고시가 휴장일
 * 목록 밖일 때, 그리고 평일이 아닌데 행이 없을 때(기다려도 오지 않는다).
 * 오늘이 영업일이고 행만 없으면 계산 전이다.
 */
export function dayAfter(
  forecasts: Forecast[],
  rates: Rate[],
  today: string,
  minutesNow: number,
): DayAfter | null {
  if (!isTomorrowConfirmed(rates, today)) return null
  const fixing = nextFixingDate(today)
  if (!fixing) return null
  const date = nextDay(fixing)

  const row = forecasts.find((forecast) => nextFixingDate(forecast.tradeDate) === fixing)
  if (row) return { kind: "forecast", date, value: row.value }

  if (!isBusinessDay(new Date(`${today}T00:00:00Z`))) return null
  const [hour, minute] = FORECAST_SHOWN_AT.split(":").map(Number)
  return { kind: "pending", date, at: FORECAST_SHOWN_AT, late: minutesNow >= hour * 60 + minute }
}

/**
 * 셋째 칸 이름. 달력상 모레면 "모레", 아니면(금·토요일 → 화요일) null 이라 날짜만 쓴다.
 * 영어는 "Day after tomorrow" 가 칸 폭에 비해 길어 늘 날짜만 쓴다. 날짜에 요일이 붙어 있다.
 */
export function aheadName(today: string, date: string, lang: Lang = "ko"): string | null {
  return date === nextDay(nextDay(today))
    ? pick(lang)("모레", null, "明後日", "后天", "後天")
    : null
}
