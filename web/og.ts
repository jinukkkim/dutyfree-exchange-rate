import { createRequire } from "node:module"

import { Resvg } from "@resvg/resvg-js"

import { formatDayLabel, formatRate, pick, type Lang } from "./src/lib/format"
import { nextFixingDate } from "./src/lib/freshness"
import { aheadName, dayAfter, type Forecast } from "./src/lib/forecast"
import { appliedOn, nextDay, type Rate } from "./src/lib/rates"

/*
 * 한국어 설명문. 검색 결과 설명(meta description)과 링크 미리보기(og:description)가
 * 같은 문장을 쓴다. 오늘 내일 모레 값과 등락을 날짜와 함께 말한다.
 *
 * "오늘"은 최신 고시일이다. 설명은 그 고시가 나온 시점에 빌드되고, 검색 결과와
 * 카카오톡 카드는 며칠 지난 사본일 수 있다. 그래서 어느 값이든 날짜를 같이 적어
 * 낡아도 거짓이 되지 않게 한다.
 *
 * 셋째 값은 다음에 바뀌는 환율이다(대개 모레, 금요일이면 화요일). 예상(체결 평균으로 계산. 문장에는 Beta 를
 * 따로 적지 않는다) 또는 계산 전(평일 16:20 이전). 계산 전에는 값 대신 시각을 안내하고,
 * 예상을 못 내는 날(2027 TWAP 이후)에는 그 문장을 뺀다. 표제 "오늘 내일 모레"는 검색어라 둔다. 판정은 화면과 같은
 * lib/forecast.ts 의 dayAfter 를 쓴다. data 커밋마다 재빌드하므로 16:20 쯤 예상이
 * 기록되면 이 문장도 값이 들어간 것으로 바뀐다.
 */
const round2 = (n: number) => Math.round(n * 100) / 100

/** 등락 문장 조각. 뒤에 이어지는 말이 있으면 "오르고", 끝이면 "오름". */
function move(delta: number, more: boolean): string {
  const size = formatRate(Math.abs(delta))
  if (delta > 0) return `${size}원 ${more ? "오르고" : "오름"}`
  if (delta < 0) return `${size}원 ${more ? "내리고" : "내림"}`
  return more ? "변동 없고" : "변동 없음"
}

function koDescription(rates: Rate[], forecasts: Forecast[]): string {
  const latest = rates.at(-1)
  if (!latest) throw new Error("og: rates.csv 에 고시가 없음")
  const today = latest.fixingDate
  const tomorrow = nextDay(today)
  const day = (iso: string) => formatDayLabel(iso)
  // 고시일 당일에 적용되는 것은 그 전 고시다. 첫 행이면 없으니 오늘 값은 뺀다.
  const current = appliedOn(rates, today)
  const after = dayAfter(forecasts, rates, today, 0)
  // 금요일 고시로 빌드하면 셋째 값이 화요일이라 "모레"가 아니다. 그때는 날짜만 쓴다.
  const name = after && aheadName(today, after.date)
  const ahead = name ?? (after ? day(after.date) : "")
  const aheadWithDate = name ? `${name} ${day(after!.date)}` : ahead

  const values = []
  if (current) values.push(`오늘 ${day(today)} ${formatRate(current.rate)}원`)
  values.push(`내일 ${day(tomorrow)} ${formatRate(latest.rate)}원`)
  if (after && after.kind !== "pending") {
    values.push(`${aheadWithDate} ${formatRate(after.value)}원`)
  }

  // 등락은 둘 다 오늘 대비다. 오늘 값이 없으면(첫 고시) 견줄 곳이 없어 뺀다.
  const changes = []
  const hasAfter = after !== null && after.kind !== "pending"
  if (current) {
    changes.push(`오늘 대비 내일은 ${move(round2(latest.rate - current.rate), hasAfter)}`)
    if (after && after.kind !== "pending") changes.push(`${ahead}는 ${move(round2(after.value - current.rate), false)}`)
  }
  const sentences = [`오늘 내일 모레 면세점 환율을 확인하세요. ${values.join(", ")}.`]
  if (changes.length) sentences.push(`${changes.join(", ")}.`)
  if (after?.kind === "pending") sentences.push(`${ahead} 값은 평일 ${after.at} 이후에 표시됩니다.`)
  return sentences.join(" ")
}

export function ogDescription(rates: Rate[], forecasts: Forecast[] = []): string {
  return koDescription(rates, forecasts)
}

/*
 * 검색 결과 설명(meta description)과 JS 를 안 돌리는 크롤러용 본문 문장.
 * 네이버는 이 설명을 그대로 보여 주고(2026-11-10 확인), 구글은 렌더된 화면 글자를 쓴다.
 *
 * 한국어는 위의 koDescription 을 그대로 쓴다. 외국어판 설명에는 모레를 넣지 않고(화면에는 있다)
 * 적용 기간(period)과 등락만 말한다. 숫자에는 날짜를 붙인다 — 검색 결과는 하루 이상
 * 지난 사본일 수 있어서, 숫자를 "내일"이라고만 부르면 다음 날 틀린 문장이 된다.
 *
 * 한국어 문구의 "모레"는 2027-01 TWAP 전환 때 예상을 내리면(lib/forecast.ts MAR_UNTIL)
 * 모레 값·등락 문장은 저절로 빠진다(dayAfter 가 null). 표제 "오늘 내일 모레"는 손으로 고친다.
 *
 * "08시"는 쓰지 않는다. 값은 보통 새벽에 반영되어 아직 안 온 시각이 되기 때문이다.
 */
export function searchDescription(rates: Rate[], lang: Lang = "ko", forecasts: Forecast[] = []): string {
  const latest = rates.at(-1)
  if (!latest) throw new Error("og: rates.csv 에 고시가 없음")

  const t = pick(lang)
  const day = (iso: string) => formatDayLabel(iso, lang)
  const from = nextDay(latest.fixingDate)
  const through = nextFixingDate(latest.fixingDate)
  const period =
    through && through > from ? `${day(from)}${t("~", " - ", "〜", "至", "至")}${day(through)}` : day(from)

  const current = appliedOn(rates, latest.fixingDate)
  let comparison = ""
  if (current) {
    const delta = latest.rate - current.rate
    const change = formatRate(Math.abs(delta))
    const before = formatRate(current.rate)
    const was = day(latest.fixingDate)
    const up = delta > 0
    comparison =
      delta === 0
        ? t(
            `, ${was} ${before}원에서 변동 없음`,
            `, unchanged from ${before} on ${was}`,
            `、${was}の${before}ウォンから変動なし`,
            `，与${was}的${before}韩元持平`,
            `，與${was}的${before}韓元持平`,
          )
        : t(
            `, ${was} ${before}원보다 ${change}원 ${up ? "오름" : "내림"}`,
            `, ${up ? "up" : "down"} ${change} from ${before} on ${was}`,
            `、${was}の${before}ウォンから${change}ウォン${up ? "上昇" : "下落"}`,
            `，比${was}的${before}韩元${up ? "上涨" : "下降"}${change}韩元`,
            `，比${was}的${before}韓元${up ? "上漲" : "下降"}${change}韓元`,
          )
  }

  const fixed = day(latest.fixingDate).split("(")[0].trim()
  const rate = formatRate(latest.rate)
  return t(
    koDescription(rates, forecasts),
    `Korea duty free exchange rate. ${period} 1 USD = ${rate} KRW${comparison}. Published ${fixed}.`,
    `韓国免税店の為替レート。${period} 1ドル = ${rate}ウォン${comparison}。${fixed}公表。`,
    `韩国免税店汇率。${period} 1美元 = ${rate}韩元${comparison}。${fixed}公布。`,
    `韓國免稅店匯率。${period} 1美元 = ${rate}韓元${comparison}。${fixed}公布。`,
  )
}

const require = createRequire(import.meta.url)
const font = (weight: string) => require.resolve(`pretendard/dist/public/static/Pretendard-${weight}.otf`)
const FONT = {
  fontFiles: [font("Regular"), font("Bold")],
  loadSystemFonts: false,
  defaultFontFamily: "Pretendard",
}

/** 렌더된 글자의 오른쪽 끝. 배지 알약 폭을 날짜 길이(1/5 ~ 12/31)에 맞추려고 잰다. */
function inkRight(text: string, size: number): number {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="200"><text x="0" y="100" font-family="Pretendard" font-weight="700" font-size="${size}">${text}</text></svg>`
  const box = new Resvg(svg, { font: FONT }).innerBBox()
  if (!box?.width) throw new Error("og: 글꼴을 읽지 못해 글자 폭을 잴 수 없음")
  return box.x + box.width
}

/** 캔버스 D안(1200×630). 색은 tailwind.config.js 의 토큰 값이다. */
export function renderOgImage(rates: Rate[]): Buffer {
  const latest = rates.at(-1)
  if (!latest) throw new Error("og: rates.csv 에 고시가 없음")
  const badge = `${formatDayLabel(latest.fixingDate)} 08시 고시 완료`
  const from = formatDayLabel(nextDay(latest.fixingDate))
  const pill = 22 + 26 + 12 + inkRight(badge, 28) + 24

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#FFFFFF"/>
  <rect width="1200" height="14" fill="#0071E3"/>
  <rect x="96" y="102" width="${pill}" height="58" rx="29" fill="#E7EFFF"/>
  <path d="M122 131.5 L128 137.5 L139.5 125" fill="none" stroke="#0B4EC2" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="156" y="141" font-family="Pretendard" font-weight="700" font-size="28" fill="#0B4EC2">${badge}</text>
  <g font-family="Pretendard" font-weight="700" font-size="96" letter-spacing="-3.8" fill="#1D1D1F">
    <text x="96" y="290">${from} 면세점 환율을</text>
    <text x="96" y="396">확인하세요</text>
  </g>
  <text x="96" y="580" font-family="Pretendard" font-weight="400" font-size="28" fill="#424245">롯데·신라·신세계·현대 공통</text>
  <text x="1104" y="580" text-anchor="end" font-family="Pretendard" font-weight="400" font-size="28" fill="#6E6E73">dutyfreerate.com</text>
</svg>`
  return new Resvg(svg, { font: FONT }).render().asPng()
}
