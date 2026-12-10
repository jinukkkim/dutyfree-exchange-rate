import { pick, type Lang } from "./format"
import { isBusinessDay, nextFixingDate } from "./freshness"
import { isTomorrowConfirmed, nextDay, type Rate } from "./rates"

/** data/forecast.csv 의 한 행. 체결일 하나가 낸 다음 고시 예상이다. */
export type Forecast = { tradeDate: string; value: number }

/**
 * 예상 오차의 반폭(원). 수집기가 휴장일을 거른 영업일 53일을 되짚어 본 최대 오차가
 * 1.08원이었다(collector/src/dfx/forecast.py). 차트의 막대 길이가 이 값이다.
 */
export const FORECAST_ERROR = 1.1

// 예상의 평균 구간(09:00~15:30)은 2026 년까지의 시장평균환율(MAR) 용이다.
// 2027-01-01 TWAP 전환 후에는 수집기 구간을 15:57:30~16:02:30 으로 바꾸고
// 새 오차를 잰 다음에 이 날짜를 올린다. 그 전에는 틀린 예상을 내지 않고 숨긴다.
// 숨기는 날에는 index.html 제목·og.ts 표제의 "모레", og.ts 설명 문구, 가이드의 "모레" 문장도 같이 뺀다.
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
  | { kind: "forecast"; date: string; value: number } // 체결 평균으로 낸 예상
  | { kind: "pending"; date: string; at: string; late: boolean } // 오늘 체결분 계산 전

/**
 * 다음에 바뀌는 환율과 그 값이 처음 적용되는 날(date). 보여줄 수 없으면 null.
 *
 * 다음 고시일 D 의 값은 D+1 부터 적용된다. 그 고시는 아직 안 나왔고 직전 체결일
 * 09:00~15:30 체결이 정하므로 늘 예상이다. 날짜는 대개 달력상 모레(목요일이면 토요일)이고,
 * 금·토요일에만 화요일이다(월요일 고시 = 금요일 체결). 주말 내내 이어지는 내일 값을
 * 되풀이하지 않고 다음에 바뀌는 값을 미리 보여 준다.
 *
 * 예상 행은 "체결일 다음 첫 고시가 다음 영업일인 것"을 고른다. 평일에는 오늘 행이고,
 * 토·일요일에는 금요일 행이다.
 *
 * 숨기는 경우: 내일 값이 확정이 아닐 때(고시 전·낡음), 그 고시가 2027 TWAP 이후이거나
 * 휴장일 목록 밖일 때, 그리고 평일이 아닌데 행이 없을 때(기다려도 오지 않는다).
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
  if (!fixing || fixing >= MAR_UNTIL) return null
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
