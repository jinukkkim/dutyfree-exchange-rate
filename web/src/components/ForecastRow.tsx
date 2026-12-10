import { Fragment, type ReactNode } from "react"

import { formatDayLabel, formatRate, pick, type Lang } from "../lib/format"
import { aheadName, type DayAfter } from "../lib/forecast"
import { nextDay } from "../lib/rates"

const NUMBER = "font-semibold leading-none tracking-[-0.035em] tabular-nums"

/** 확정이 아니라 시험 중인 값이라는 표시. 확정 숫자보다 눈에 띄지 않게 회색 글자만 쓴다. */
const BETA = (
  <span className="ml-1.5 align-middle text-[11px] font-semibold tracking-[0.04em] text-muted">
    Beta
  </span>
)

/** 소수 둘째 자리로 맞춘 차이. 부동소수점 잡음(1e-13)이 "▲ 0.00" 으로 새지 않게 한다. */
const diff = (a: number, b: number) => Math.round((a - b) * 100) / 100

function Pill({ delta, className }: { delta: number; className: string }) {
  const tone =
    delta > 0 ? "bg-upTint text-up" : delta < 0 ? "bg-downTint text-down" : "bg-flatTint text-muted"
  return (
    <span className={`inline-block whitespace-nowrap rounded-full font-semibold tabular-nums ${tone} ${className}`}>
      {`${delta > 0 ? "▲ " : delta < 0 ? "▼ " : ""}${formatRate(Math.abs(delta))}`}
    </span>
  )
}

/**
 * 오늘 · 내일 · 모레. 셋째 칸을 보여줄 수 있을 때만 쓴다(모든 언어).
 * 금·토요일에는 셋째 칸이 모레가 아니라 화요일이라 이름 없이 날짜만 쓴다.
 * 셋째 칸은 예상(Beta) 또는 계산 전(시각 안내)이다.
 *
 * 한 줄 세 칸은 폭이 약 830px 이라 lg(1024) 부터다. 그보다 좁으면 세로 목록이다 —
 * 모바일 폭에서는 세 숫자가 가로로 들어가지 않는다. 두 벌을 두고 CSS 로 한쪽만
 * 보이게 하는 것은 헤더의 언어 링크와 같은 방식이다(display:none 은 접근성 트리에서도 빠진다).
 * 셋째 칸 숫자 색은 오늘·내일과 같다. 구분은 Beta 글자와 크기가 한다.
 */
export default function ForecastRow({
  today,
  todayRate,
  tomorrowRate,
  dayAfter,
  lang = "ko",
  convert = () => null,
}: {
  today: string
  todayRate: number
  tomorrowRate: number
  dayAfter: DayAfter
  lang?: Lang
  /** 숫자 밑 현지 통화 환산 줄(일본어·중국어판). 없으면 null. */
  convert?: (krw: number) => ReactNode
}) {
  const t = pick(lang)
  const day = (iso: string) => formatDayLabel(iso, lang)
  const tomorrow = nextDay(today)
  const rows = [
    { name: t("오늘", "Today", "今日", "今天", "今天"), iso: today, rate: todayRate, delta: null, beta: false },
    { name: t("내일", "Tomorrow", "明日", "明天", "明天"), iso: tomorrow, rate: tomorrowRate, delta: diff(tomorrowRate, todayRate), beta: false },
    {
      name: aheadName(today, dayAfter.date, lang),
      iso: dayAfter.date,
      rate: dayAfter.kind === "pending" ? null : dayAfter.value,
      delta: dayAfter.kind === "pending" ? null : diff(dayAfter.value, tomorrowRate),
      beta: true,
    },
  ]
  const wait =
    dayAfter.kind !== "pending"
      ? ""
      : dayAfter.late
        ? t("곧 표시됩니다", "Coming soon", "まもなく表示されます", "即将显示", "即將顯示")
        : t(`${dayAfter.at}에 표시됩니다`, `Shown at ${dayAfter.at}`, `${dayAfter.at}に表示されます`, `${dayAfter.at}显示`, `${dayAfter.at}顯示`)
  const converted = (krw: number | null) => (krw === null ? null : convert(krw))

  return (
    <>
      {/* 환산 줄은 흐름 밖(h-0)이라 그 높이를 pb-7 로 비운다. TodayTomorrow 의 두 칸과 같은 방식이다. */}
      <div className={`mx-auto hidden max-w-page items-start justify-center gap-5 lg:flex ${converted(todayRate) ? "pb-7" : ""}`}>
        {rows.map((row) => (
          <Fragment key={row.iso}>
            {row.iso !== today && (
              <div className="flex shrink-0 flex-col items-center gap-2.5 pt-5">
                <svg width="34" height="12" viewBox="0 0 34 12" aria-hidden="true">
                  <path d="M0 6 H25 M20 1.5 L27 6 L20 10.5" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-muted" />
                </svg>
                {/* 계산 전에는 등락이 없어 칩만 비운다. 화살표와 자리는 값이 있을 때와 같다. */}
                {row.delta !== null && <Pill delta={row.delta} className="px-3.5 py-1.5 text-[17px]" />}
              </div>
            )}
            <div>
              <div className="whitespace-nowrap text-[17px] tracking-[-0.01em] text-muted">
                {/* Beta 는 날짜 바로 위 가운데에 띄운다. 흐름 밖이라 칸 폭에 안 들어가고, 중심선 위에 얹혀
                    날짜·값 중심이 항상 같다. */}
                <span className="relative">
                  {/* 이름과 날짜는 구분점 대신 굵기·색으로 나눈다. 모바일 목록의 이름 줄과 같은 굵기다. */}
                  {row.name && <span className="font-medium text-ink">{row.name}</span>}
                  {row.name ? ` ${day(row.iso)}` : day(row.iso)}
                  {row.beta && (
                    <span className="absolute bottom-full left-1/2 mb-px -translate-x-1/2 text-[11px] font-semibold leading-none tracking-[0.04em] text-muted">
                      Beta
                    </span>
                  )}
                </span>
              </div>
              {row.rate === null ? (
                <div className="mt-2.5 text-[17px] leading-[40px] text-muted">{wait}</div>
              ) : (
                <div className={`mt-2.5 ${NUMBER} ${row.beta ? "text-[40px]" : "text-[44px]"}`}>
                  {formatRate(row.rate)}
                </div>
              )}
              {converted(row.rate) && (
                <div className="h-0">
                  <div className="whitespace-nowrap pt-2 text-[14px] tabular-nums text-muted">{converted(row.rate)}</div>
                </div>
              )}
            </div>
          </Fragment>
        ))}
      </div>

      <div className="mx-auto max-w-sm text-left lg:hidden">
        {rows.map((row) => (
          <div key={row.iso} className="flex h-[72px] items-center justify-between border-b border-rule last:border-b-0">
            <div>
              <div className="text-[15px] font-medium">
                {row.name ?? day(row.iso)}
                {row.beta && BETA}
              </div>
              {row.name && <div className="mt-0.5 text-[13px] text-muted">{day(row.iso)}</div>}
            </div>
            <div className="flex items-center gap-2.5">
              {row.delta !== null && <Pill delta={row.delta} className="px-2.5 py-[3px] text-[13px]" />}
              {row.rate === null ? (
                <span className="text-[15px] text-muted">{wait}</span>
              ) : (
                <div className="text-right">
                  <div className={`text-[34px] ${NUMBER}`}>{formatRate(row.rate)}</div>
                  {converted(row.rate) && (
                    <div className="mt-1 whitespace-nowrap text-[12px] tabular-nums text-muted">{converted(row.rate)}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
