import { ogDescription, searchDescription } from "./og"
import { parseForecasts } from "./src/lib/forecast"
import { parseRates } from "./src/lib/rates"

const csv = (...rows: string[]) =>
  ["fix_date,rate,method,source,collected_at", ...rows.map((r) => `${r},MAR,smbs,x`)].join("\n")

const fcsv = (...rows: string[]) => ["trade_date,forecast,bars,computed_at", ...rows.map((r) => `${r},78,x`)].join("\n")
const LEAD = "오늘·내일·모레 면세점 환율을 확인하세요. "

test("예상이 있으면 오늘·내일·2영업일 후 값과 등락을 날짜와 함께 말한다", () => {
  const rates = parseRates(csv("2026-12-09,1316.8", "2026-12-10,1320"))
  expect(ogDescription(rates, parseForecasts(fcsv("2026-12-10,1322.46")))).toBe(
    LEAD +
      "오늘 12/10(목) 1,316.80원, 내일 12/11(금) 1,320.00원, 2영업일 후 12/14(월) 1,322.46원. " +
      "오늘 대비 내일은 3.20원 오르고, 2영업일 후는 5.66원 오름.",
  )
})

test("링크 미리보기와 검색 설명은 같은 문장이다", () => {
  const rates = parseRates(csv("2026-12-09,1316.8", "2026-12-10,1320"))
  const forecasts = parseForecasts(fcsv("2026-12-10,1322.46"))
  expect(ogDescription(rates, forecasts)).toBe(searchDescription(rates, "ko", forecasts))
})

test("내일이 내리면 내리고로 잇고 2영업일 후도 오늘 대비로 쓴다", () => {
  const rates = parseRates(csv("2026-12-09,1320", "2026-12-10,1316.8"))
  expect(ogDescription(rates, parseForecasts(fcsv("2026-12-10,1315")))).toContain(
    "오늘 대비 내일은 3.20원 내리고, 2영업일 후는 5.00원 내림.",
  )
})

test("계산 전에는 2영업일 후 값 대신 표시 시각을 안내한다", () => {
  const rates = parseRates(csv("2026-12-09,1316.8", "2026-12-10,1320"))
  expect(ogDescription(rates)).toBe(
    LEAD +
      "오늘 12/10(목) 1,316.80원, 내일 12/11(금) 1,320.00원. 오늘 대비 내일은 3.20원 오름. " +
      "2영업일 후 값은 평일 16:20 이후에 표시됩니다.",
  )
})

test("금요일 고시 뒤의 2영업일 후는 금요일 체결분으로 정해지는 화요일이다", () => {
  const rates = parseRates(csv("2026-12-10,1316.8", "2026-12-11,1320"))
  expect(ogDescription(rates, parseForecasts(fcsv("2026-12-11,1322.5")))).toBe(
    LEAD +
      "오늘 12/11(금) 1,316.80원, 내일 12/12(토) 1,320.00원, 2영업일 후 12/15(화) 1,322.50원. " +
      "오늘 대비 내일은 3.20원 오르고, 2영업일 후는 5.70원 오름.",
  )
})

test("값이 같으면 변동 없음이라고 쓴다", () => {
  const rates = parseRates(csv("2026-12-09,1320", "2026-12-10,1320"))
  expect(ogDescription(rates)).toContain("오늘 대비 내일은 변동 없음.")
})

test("비교할 이전 고시가 없으면 오늘 값과 비교 없이 쓴다", () => {
  expect(ogDescription(parseRates(csv("2026-12-10,1355.7")))).toBe(
    LEAD + "내일 12/11(금) 1,355.70원. 2영업일 후 값은 평일 16:20 이후에 표시됩니다.",
  )
})

test("TWAP 전환 뒤에 걸리는 예상은 내지 않으므로 그 값·안내를 뺀다", () => {
  const text = ogDescription(parseRates(csv("2099-01-01,1300")))
  expect(text).toBe(LEAD + "내일 1/2(금) 1,300.00원.")
})

test.each([
  { lang: "zh-Hans", name: "韩国免税店汇率", unit: "韩元", published: "公布", down: "下降", flat: "持平" },
  { lang: "zh-Hant", name: "韓國免稅店匯率", unit: "韓元", published: "公布", down: "下降", flat: "持平" },
] as const)("$lang 검색 설명에 적용일·원화 환율·등락을 적는다", ({ lang, name, unit, published, down, flat }) => {
  const description = (...rows: string[]) => searchDescription(parseRates(csv(...rows)), lang)
  expect(description("2026-11-09,1357.9", "2026-11-10,1355.7")).toBe(
    `${name}。11/11(三) 1美元 = 1,355.70${unit}，比11/10(二)的1,357.90${unit}${down}2.20${unit}。11/10${published}。`,
  )
  expect(description("2026-11-05,1340.7", "2026-11-06,1342")).toContain("11/7(六)至11/9(一)")
  expect(description("2026-11-09,1357.9", "2026-11-10,1357.9")).toContain(flat)
})

test("영어 검색 설명도 날짜·환율·등락을 말한다", () => {
  const en = (...rows: string[]) => searchDescription(parseRates(csv(...rows)), "en")
  expect(en("2026-11-09,1357.9", "2026-11-10,1355.7")).toBe(
    "Korea duty free exchange rate. Nov 11 (Wed) 1 USD = 1,355.70 KRW, down 2.20 from 1,357.90 on Nov 10 (Tue). Published Nov 10.",
  )
  expect(en("2026-11-05,1340.7", "2026-11-06,1342")).toBe(
    "Korea duty free exchange rate. Nov 7 (Sat) - Nov 9 (Mon) 1 USD = 1,342.00 KRW, up 1.30 from 1,340.70 on Nov 6 (Fri). Published Nov 6.",
  )
  expect(en("2026-11-09,1357.9", "2026-11-10,1357.9")).toContain("unchanged from 1,357.90 on Nov 10 (Tue)")
})

test("일본어 검색 설명도 날짜·환율·등락을 말한다", () => {
  const ja = (...rows: string[]) => searchDescription(parseRates(csv(...rows)), "ja")
  expect(ja("2026-11-09,1357.9", "2026-11-10,1355.7")).toBe(
    "韓国免税店の為替レート。11/11(水) 1ドル = 1,355.70ウォン、11/10(火)の1,357.90ウォンから2.20ウォン下落。11/10公表。",
  )
  expect(ja("2026-11-05,1340.7", "2026-11-06,1342")).toContain("11/7(土)〜11/9(月) 1ドル = 1,342.00ウォン")
  expect(ja("2026-11-09,1357.9", "2026-11-10,1357.9")).toContain("11/10(火)の1,357.90ウォンから変動なし")
})
