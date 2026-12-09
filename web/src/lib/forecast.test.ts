import { expect, test } from "vitest"

import { dayAfterForecast, parseForecasts } from "./forecast"
import { parseRates } from "./rates"

const CSV = `trade_date,forecast,bars,computed_at
2026-12-08,1316.40,78,2026-12-08T22:00:00+09:00
2026-12-09,1319.26,78,2026-12-09T22:07:24+09:00
`

// 12/9(수) 고시까지 있는 평일. 내일(12/10)도 고시일이다.
const RATES = parseRates(`fix_date,rate,method,source,collected_at
2026-12-08,1315.2,MAR,smbs,2026-12-08T00:00:00+09:00
2026-12-09,1316.8,MAR,smbs,2026-12-09T00:00:00+09:00
`)

test("체결일과 값을 읽고 깨진 행은 버린다", () => {
  const broken = `${CSV}not-a-date,1300,78,x\n2026-12-10,abc,78,x\n2026-12-11,-5,78,x\n`
  expect(parseForecasts(broken)).toEqual([
    { tradeDate: "2026-12-08", value: 1316.4 },
    { tradeDate: "2026-12-09", value: 1319.26 },
  ])
  expect(parseForecasts("")).toEqual([])
})

test("체결일이 오늘인 행만 쓴다 — 어제 행은 이미 확정으로 바뀐 값이다", () => {
  const forecasts = parseForecasts(CSV)
  expect(dayAfterForecast(forecasts, RATES, "2026-12-09")).toBe(1319.26)
  expect(dayAfterForecast(forecasts, RATES, "2026-12-10")).toBeNull()
})

test("내일이 고시일이 아니면 숨긴다 — 이 예상은 모레가 아니라 더 뒤에 적용된다", () => {
  // 12/11(금) 체결분의 다음 고시는 월요일이다.
  const friday = parseForecasts("trade_date,forecast,bars,computed_at\n2026-12-11,1320,78,x\n")
  const rates = parseRates(`${"fix_date,rate,method,source,collected_at"}\n2026-12-11,1316.8,MAR,smbs,x\n`)
  expect(dayAfterForecast(friday, rates, "2026-12-11")).toBeNull()
  // 휴장일(12/25) 앞날도 마찬가지다.
  const eve = parseForecasts("trade_date,forecast,bars,computed_at\n2026-12-24,1320,78,x\n")
  const eveRates = parseRates(`${"fix_date,rate,method,source,collected_at"}\n2026-12-24,1316.8,MAR,smbs,x\n`)
  expect(dayAfterForecast(eve, eveRates, "2026-12-24")).toBeNull()
})

test("오늘 고시가 없으면 숨긴다 — 내일이 확정이 아니면 등락을 견줄 곳이 없다", () => {
  const forecasts = parseForecasts(CSV)
  const stale = parseRates("fix_date,rate,method,source,collected_at\n2026-12-08,1315.2,MAR,smbs,x\n")
  expect(dayAfterForecast(forecasts, stale, "2026-12-09")).toBeNull()
})

test("TWAP 전환(2027-01-01) 이후 고시에 걸리는 예상은 숨긴다", () => {
  // 12/30 체결분은 12/31 고시가 되므로 아직 MAR 이다. 12/31 체결분은 목록이 덮지 못하는 날로 넘어간다.
  const f = parseForecasts("trade_date,forecast,bars,computed_at\n2026-12-30,1320,78,x\n2026-12-31,1320,78,x\n")
  const rates = parseRates("fix_date,rate,method,source,collected_at\n2026-12-30,1316.8,MAR,smbs,x\n2026-12-31,1316.8,MAR,smbs,x\n")
  expect(dayAfterForecast(f, rates, "2026-12-30")).toBe(1320)
  expect(dayAfterForecast(f, rates, "2026-12-31")).toBeNull()
})
