import { expect, test } from "vitest"

import { dayAfter, parseForecasts } from "./forecast"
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

const HEAD = "fix_date,rate,method,source,collected_at"
const rows = (...pairs: [string, number][]) =>
  parseRates([HEAD, ...pairs.map(([d, r]) => `${d},${r},MAR,smbs,x`)].join("\n"))
const fc = (...pairs: [string, number][]) =>
  parseForecasts(["trade_date,forecast,bars,computed_at", ...pairs.map(([d, v]) => `${d},${v},78,x`)].join("\n"))

const AFTER = 17 * 60 // 17:00
const BEFORE = 10 * 60

test("평일에는 오늘 체결분 예상을 모레로 쓴다", () => {
  expect(dayAfter(parseForecasts(CSV), RATES, "2026-12-09", AFTER)).toEqual({ kind: "forecast", value: 1319.26 })
})

test("오늘 행이 아직 없으면 계산 전이고, 안내 시각을 지나면 late 가 선다", () => {
  const none = fc()
  expect(dayAfter(none, RATES, "2026-12-09", BEFORE)).toEqual({ kind: "pending", at: "16:20", late: false })
  expect(dayAfter(none, RATES, "2026-12-09", 16 * 60 + 20)).toEqual({ kind: "pending", at: "16:20", late: true })
  // 어제 행은 오늘 값이 아니다.
  expect(dayAfter(parseForecasts(CSV), RATES, "2026-12-10", BEFORE)).toBeNull()
})

test("금요일·토요일의 모레는 이미 나온 금요일 고시가 이어지는 확정이다", () => {
  const friday = rows(["2026-12-10", 1316.8], ["2026-12-11", 1320])
  // 금: 모레=일요일, 토: 모레=월요일. 둘 다 금요일 고시(1320)가 적용된다.
  expect(dayAfter(fc(), friday, "2026-12-11", BEFORE)).toEqual({ kind: "confirmed", value: 1320 })
  expect(dayAfter(fc(), friday, "2026-12-12", BEFORE)).toEqual({ kind: "confirmed", value: 1320 })
})

test("일요일의 모레는 화요일 — 월요일 고시를 정하는 금요일 체결분 예상이다", () => {
  const friday = rows(["2026-12-11", 1320])
  expect(dayAfter(fc(["2026-12-11", 1322.5]), friday, "2026-12-13", BEFORE)).toEqual({ kind: "forecast", value: 1322.5 })
  // 금요일 행이 비었으면 기다려도 오지 않으므로 계산 전이라고 하지 않는다.
  expect(dayAfter(fc(), friday, "2026-12-13", BEFORE)).toBeNull()
})

test("휴장일 앞날도 같다 — 12/25 휴장이면 12/24 의 모레는 확정", () => {
  expect(dayAfter(fc(), rows(["2026-12-24", 1320]), "2026-12-24", BEFORE)).toEqual({ kind: "confirmed", value: 1320 })
})

test("오늘 고시가 없거나 데이터가 낡았으면 숨긴다 — 내일 값이 확정이 아니다", () => {
  const stale = rows(["2026-12-08", 1315.2])
  expect(dayAfter(parseForecasts(CSV), stale, "2026-12-09", AFTER)).toBeNull()
})

test("TWAP 전환(2027-01-01) 이후 고시에 걸리는 모레는 숨긴다", () => {
  const rates = rows(["2026-12-30", 1316.8], ["2026-12-31", 1316.8])
  expect(dayAfter(fc(["2026-12-30", 1320]), rates, "2026-12-30", AFTER)).toEqual({ kind: "forecast", value: 1320 })
  expect(dayAfter(fc(["2026-12-31", 1320]), rates, "2026-12-31", AFTER)).toBeNull()
})
