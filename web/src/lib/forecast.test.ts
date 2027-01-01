import { expect, test } from "vitest"

import { aheadName, dayAfter, parseForecasts } from "./forecast"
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

test("평일에는 오늘 체결분 예상을 모레 값으로 쓴다", () => {
  // 12/9(수) → 다음 고시 12/10(목) → 12/11(금)부터 적용.
  expect(dayAfter(parseForecasts(CSV), RATES, "2026-12-09", AFTER)).toEqual({ kind: "forecast", date: "2026-12-11", value: 1319.26 })
})

test("오늘 행이 아직 없으면 계산 전이고, 안내 시각을 지나면 late 가 선다", () => {
  const none = fc()
  expect(dayAfter(none, RATES, "2026-12-09", BEFORE)).toEqual({ kind: "pending", date: "2026-12-11", at: "16:20", late: false })
  expect(dayAfter(none, RATES, "2026-12-09", 16 * 60 + 20)).toEqual({ kind: "pending", date: "2026-12-11", at: "16:20", late: true })
  // 어제 행은 오늘 값이 아니다.
  expect(dayAfter(parseForecasts(CSV), RATES, "2026-12-10", BEFORE)).toBeNull()
})

test("목요일의 셋째 칸은 토요일(모레) — 금요일 고시를 정하는 목요일 체결분이다", () => {
  const thursday = rows(["2026-12-10", 1320])
  expect(dayAfter(fc(["2026-12-10", 1322.5]), thursday, "2026-12-10", AFTER)).toEqual({ kind: "forecast", date: "2026-12-12", value: 1322.5 })
})

test("금·토·일요일의 셋째 칸은 화요일 — 월요일 고시를 정하는 금요일 체결분 예상이다", () => {
  const friday = rows(["2026-12-10", 1316.8], ["2026-12-11", 1320])
  const row = fc(["2026-12-11", 1322.5])
  for (const today of ["2026-12-11", "2026-12-12", "2026-12-13"]) {
    expect(dayAfter(row, friday, today, BEFORE)).toEqual({ kind: "forecast", date: "2026-12-15", value: 1322.5 })
  }
  // 금요일 16:20 전에는 계산 전이다.
  expect(dayAfter(fc(), friday, "2026-12-11", BEFORE)).toEqual({ kind: "pending", date: "2026-12-15", at: "16:20", late: false })
  // 주말에 금요일 행이 비었으면 기다려도 오지 않으므로 계산 전이라고 하지 않는다.
  expect(dayAfter(fc(), friday, "2026-12-13", BEFORE)).toBeNull()
})

test("휴장일을 건너뛴다 — 12/25 휴장이면 12/24 의 셋째 칸은 다음 고시(12/28) 다음 날", () => {
  expect(dayAfter(fc(["2026-12-24", 1321]), rows(["2026-12-24", 1320]), "2026-12-24", AFTER)).toEqual({ kind: "forecast", date: "2026-12-29", value: 1321 })
})

test("칸 이름은 달력상 모레일 때만 모레다", () => {
  expect(aheadName("2026-12-10", "2026-12-12")).toBe("모레")
  expect(aheadName("2026-12-13", "2026-12-15")).toBe("모레")
  expect(aheadName("2026-12-10", "2026-12-12", "en")).toBeNull()
  expect(aheadName("2026-12-10", "2026-12-12", "ja")).toBe("明後日")
  expect(aheadName("2026-12-11", "2026-12-15")).toBeNull()
  expect(aheadName("2026-12-12", "2026-12-15")).toBeNull()
})

test("오늘 고시가 없거나 데이터가 낡았으면 숨긴다 — 내일 값이 확정이 아니다", () => {
  const stale = rows(["2026-12-08", 1315.2])
  expect(dayAfter(parseForecasts(CSV), stale, "2026-12-09", AFTER)).toBeNull()
})

test("TWAP 전환과 새해 휴장을 넘어 첫 고시(01-04) 다음 날 값을 보여 준다", () => {
  const rates = rows(["2026-12-31", 1334.8])
  for (const today of ["2026-12-31", "2027-01-01", "2027-01-03"]) {
    expect(dayAfter(fc(["2026-12-31", 1328.8]), rates, today, AFTER)).toEqual({ kind: "forecast", date: "2027-01-05", value: 1328.8 })
  }
})

test("휴장일 목록 밖(2028)에 걸리는 예상은 숨긴다", () => {
  expect(dayAfter(fc(["2027-12-31", 1320]), rows(["2027-12-31", 1316.8]), "2027-12-31", AFTER)).toBeNull()
})
