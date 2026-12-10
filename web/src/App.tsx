import { Analytics } from "@vercel/analytics/react"

import forecastCsv from "../../data/forecast.csv?raw"
import jpyCsv from "../../data/jpy.csv?raw"
import ratesCsv from "../../data/rates.csv?raw"
import referenceCsv from "../../data/reference.csv?raw"

import Footer from "./components/Footer"
import RateChart from "./components/RateChart"
import RateGuide, { RateGuideEn, RateGuideJa, RateGuideZh } from "./components/RateGuide"
import TodayTomorrow from "./components/TodayTomorrow"
import { dayAfter, parseForecasts } from "./lib/forecast"
import { pick, type Lang } from "./lib/format"
import { latestConversions, latestYen, parseRates, type Conversion } from "./lib/rates"

// 전량이 100KB 수준이라 번들에 싣는다. fetch 폭포와 로딩 상태가 사라지고,
// "두 숫자"가 첫 페인트에 이미 들어 있다.
const rates = parseRates(ratesCsv)
const forecasts = parseForecasts(forecastCsv)

/** KST 기준 오늘 날짜. 방문자의 타임존과 무관하게 한국 날짜여야 한다. */
function todayKst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

/** KST 자정부터 흐른 분. 계산 전 안내가 시각을 지났는지 가린다. */
function minutesKst(): number {
  const [hour, minute] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .split(":")
    .map(Number)
  return hour * 60 + minute
}

const LANGS: { code: Lang; prefix: string; label: string }[] = [
  { code: "ko", prefix: "", label: "한국어" },
  { code: "en", prefix: "/en", label: "English" },
  { code: "ja", prefix: "/ja", label: "日本語" },
  { code: "zh-Hans", prefix: "/zh-Hans", label: "简体中文" },
  { code: "zh-Hant", prefix: "/zh-Hant", label: "繁體中文" },
]

const SITE_TITLE = "text-[13px] font-semibold tracking-[-0.01em]"

export default function App() {
  // 링크가 평범한 <a> 라서 페이지 전환이 곧 새 문서 로드다. 라우팅 상태도,
  // 스크롤 리셋도 브라우저가 한다. 대신 /guide 직접 접속이 index.html 로
  // 떨어져야 하고, 그 몫은 vercel.json 의 rewrite 가 진다.
  // 끝의 / 를 떼어 /guide/ 도 같은 경로로 본다. "/" 는 ""가 되지만 어차피 else 다.
  const route = window.location.pathname
    .replace(/\/+$/, "")
    .replace(/^\/zh-hans(?=\/|$)/i, "/zh-Hans")
    .replace(/^\/zh-hant(?=\/|$)/i, "/zh-Hant")
  const today = todayKst()
  const lang = (route.match(/^\/(en|ja|zh-Hans|zh-Hant)(?=\/|$)/)?.[1] ?? "ko") as Lang
  // 언어별 정적 HTML 은 각 언어 홈과 /guide 뿐이다. /ja/foo 같은 나머지 경로는
  // lang="ko" 인 index.html 을 받으므로, 스크린리더·번역기가 본문을 한국어로 읽지 않게 맞춘다.
  document.documentElement.lang = lang
  const isGuide = route.replace(/^\/(en|ja|zh-Hans|zh-Hant)(?=\/|$)/, "") === "/guide"
  // 모레(다음에 바뀌는 환율) 예상은 한국어 홈에만 둔다. 다른 언어판의 문구는 따로 정해야 한다.
  const tomorrowAfter = lang === "ko" && !isGuide ? dayAfter(forecasts, rates, today, minutesKst()) : null
  const forecast = tomorrowAfter?.kind === "forecast" ? tomorrowAfter.value : null
  // 가이드에는 환산할 숫자가 없으니 푸터의 환산 안내도 뺀다.
  const yen = lang === "ja" && !isGuide ? latestYen(jpyCsv, today) : null
  const currencies = lang === "zh-Hans" ? ["CNY"] : lang === "zh-Hant" ? ["TWD", "HKD"] : []
  const references = currencies.length && !isGuide ? latestConversions(referenceCsv, today) : []
  const conversions: Conversion[] = currencies.flatMap((currency) => references.filter((rate) => rate.currency === currency))
  if (yen) conversions.push({ currency: "JPY", fixingDate: yen.fixingDate, krwPerUnit: yen.krwPer100 / 100, source: "smbs" })
  const siteName = pick(lang)("면세점 적용환율", "Korea Duty Free Exchange Rate", "韓国免税店の為替レート", "韩国免税店汇率", "韓國免稅店匯率")
  const languageLabel = pick(lang)("언어", "Language", "言語", "语言", "語言")
  const otherLangs = LANGS.filter((other) => other.code !== lang).map((other) => ({
    ...other,
    href: other.prefix + (isGuide ? "/guide" : "") || "/",
  }))

  return (
    <div className="flex min-h-screen flex-col bg-white text-ink">
      {/* 내비 바의 제목은 본문 라우트에서만 h1 이다. 가이드 페이지는 자기
          h1 을 이미 갖고 있어서, 여기서도 h1 을 내면 한 화면에 최상위 제목이
          둘이 되고 헤딩으로 훑는 사용자가 어느 쪽이 페이지 제목인지 알 수 없다. */}
      <header className="flex min-h-12 items-center border-b border-rule bg-nav px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-page items-center justify-between gap-4">
          {isGuide ? (
            <div className={SITE_TITLE}>{siteName}</div>
          ) : (
            <h1 className={SITE_TITLE}>{siteName}</h1>
          )}
          {/* 링크 넷을 펼치면 모바일 폭에서 제목과 한 줄에 못 들어가 헤더가 두 줄이 된다.
              그래서 sm 미만은 <details> 로 접는다. 링크를 한 벌로 두고 sm 이상에서만
              펼치려면 ::details-content 가 필요한데 구형 브라우저에선 링크가 통째로
              사라지므로, 두 벌을 두고 CSS 로 한쪽만 보인다(display:none 은 접근성 트리에서도 빠진다). */}
          <details className="relative sm:hidden">
            {/* 모바일에서 언어를 바꾸는 유일한 입구라 터치 영역을 키운다. -my-3 이 헤더의 py-3 을 상쇄해 헤더 높이는 그대로다. */}
            <summary className="-my-3 flex cursor-pointer list-none items-center gap-1 py-3 text-[13px] text-link [&::-webkit-details-marker]:hidden">
              {languageLabel}
              <span aria-hidden="true">▾</span>
            </summary>
            <nav aria-label={languageLabel} className="absolute right-0 top-full z-10 mt-2 flex flex-col rounded-md border border-rule bg-white py-1 shadow-md">
              {otherLangs.map((other) => (
                <a key={other.code} href={other.href} hrefLang={other.code} lang={other.code} className="whitespace-nowrap px-4 py-2 text-[13px] text-link">
                  {other.label}
                </a>
              ))}
            </nav>
          </details>
          <nav aria-label={languageLabel} className="hidden gap-x-3 sm:flex">
            {otherLangs.map((other) => (
              <a key={other.code} href={other.href} hrefLang={other.code} lang={other.code} className="text-[13px] text-link hover:underline">
                {other.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-grow">
        {isGuide ? (
          <div className="mx-auto max-w-2xl">
            {pick(lang)(<RateGuide />, <RateGuideEn />, <RateGuideJa />, <RateGuideZh lang="zh-Hans" />, <RateGuideZh lang="zh-Hant" />)}
          </div>
        ) : (
          <>
            <TodayTomorrow rates={rates} today={today} lang={lang} conversions={conversions} dayAfter={tomorrowAfter} />
            <RateChart rates={rates} today={today} lang={lang} forecast={forecast} forecastDate={tomorrowAfter?.date} />
          </>
        )}
      </main>

      <Footer latestFixingDate={rates.at(-1)?.fixingDate} lang={lang} conversions={conversions} forecastShown={tomorrowAfter !== null} />

      {/* 운영 확인용 방문자 집계. 프로덕션에서만 전송하고 dev 에선 no-op 이다.
          경로가 진짜 URL 이라 /guide 가 제 몫으로 잡힌다. */}
      <Analytics />
    </div>
  )
}
