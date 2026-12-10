import { useMemo, useState } from "react"

import { formatDayLabel, formatRate, pick, type Lang } from "../lib/format"
import { FORECAST_ERROR } from "../lib/forecast"
import { isTomorrowConfirmed, nextDay, type Rate } from "../lib/rates"

const RANGES = [
  { ko: "1개월", en: "1M", ja: "1か月", "zh-Hans": "1个月", "zh-Hant": "1個月", days: 30 },
  { ko: "6개월", en: "6M", ja: "6か月", "zh-Hans": "6个月", "zh-Hant": "6個月", days: 182 },
  { ko: "1년", en: "1Y", ja: "1年", "zh-Hans": "1年", "zh-Hant": "1年", days: 365 },
  { ko: "5년", en: "5Y", ja: "5年", "zh-Hans": "5年", "zh-Hant": "5年", days: 1826 },
  { ko: "전체", en: "All", ja: "全期間", "zh-Hans": "全部", "zh-Hant": "全部", days: Number.POSITIVE_INFINITY },
] as const

const DEFAULT_DAYS = 30

const WIDTH = 640
const HEIGHT = 240
const PAD = { top: 16, right: 16, bottom: 28, left: 56 }

type Point = { date: string; rate: number; method: Rate["method"] }

/** "2026-08-19" → "08.19". 축 눈금은 연도를 적을 자리가 없다. */
function monthDay(iso: string): string {
  return iso.slice(5).replace("-", ".")
}

/** 방법론이 바뀌는 지점에서 끊는다. MAR 과 TWAP 은 같은 선으로 이으면 안 된다. */
function splitByMethod(points: Point[]): Point[][] {
  const segments: Point[][] = []
  for (const point of points) {
    const last = segments.at(-1)
    if (last && last[0].method === point.method) last.push(point)
    else segments.push([point])
  }
  return segments
}

export default function RateChart({
  rates,
  today,
  lang = "ko",
  forecast = null,
  forecastDate = "",
}: {
  rates: Rate[]
  today: string
  lang?: Lang
  /** 다음에 바뀌는 적용환율 예상. null 이면 점을 그리지 않는다. */
  forecast?: number | null
  /** 그 예상이 적용되는 날(가리킬 때 라벨). 금요일이면 화요일이다. */
  forecastDate?: string
}) {
  const t = pick(lang)
  const [days, setDays] = useState<number>(DEFAULT_DAYS)
  const [hover, setHover] = useState<number | null>(null)

  // 차트의 x 축은 고시일이 아니라 **적용일**이다. 고시 D 는 D+1 에 적용되므로,
  // 마지막 고시(오늘 08:00)는 내일 적용분이 되어 미래 구간으로 자동으로 들어온다.
  const series = useMemo<Point[]>(() => {
    const points = rates.map((rate) => ({
      date: nextDay(rate.fixingDate),
      rate: rate.rate,
      method: rate.method,
    }))

    // 주말·공휴일에는 내일 적용분이 직전 고시의 이월이라 새 점이 생기지 않는다.
    // 그래도 차트는 내일까지 닿아야 하므로 같은 값으로 하루 늘린다.
    const last = points.at(-1)
    const tomorrow = nextDay(today)
    if (last && last.date < tomorrow && isTomorrowConfirmed(rates, today)) {
      points.push({ ...last, date: tomorrow })
    }
    return points
  }, [rates, today])

  // 행을 세면 안 된다. 고시는 영업일에만 있으므로 slice(-30) 은 달력상 약 6 주,
  // slice(-365) 는 약 1.5 년이 된다. 버튼 문구가 "1개월"·"1년" 이므로 달력으로 자른다.
  const visible = useMemo(() => {
    const last = series.at(-1)
    if (!Number.isFinite(days) || !last) return series

    const cutoff = new Date(`${last.date}T00:00:00Z`)
    cutoff.setUTCDate(cutoff.getUTCDate() - days)
    const cutoffIso = cutoff.toISOString().slice(0, 10)
    return series.filter((point) => point.date >= cutoffIso)
  }, [series, days])

  // 예상 점은 가장 짧은 구간에만 둔다(오늘 표시와 같은 이유). 막대까지 차트 안에
  // 들어오도록 눈금 범위에 오차 폭을 넣는다.
  const showForecast = forecast !== null && days === RANGES[0].days

  const { min, max } = useMemo(() => {
    const values = visible.map((point) => point.rate)
    if (showForecast) values.push(forecast - FORECAST_ERROR, forecast + FORECAST_ERROR)
    return { min: Math.min(...values), max: Math.max(...values) }
  }, [visible, showForecast, forecast])
  // 눈금 끝(min/max)에는 오차 막대 폭이 섞인다. "최저·최고" 라고 읽어 주는 값은
  // 실제 고시값이어야 하므로 따로 구한다.
  const actual = visible.map((point) => point.rate)
  const lowest = Math.min(...actual)
  const highest = Math.max(...actual)

  // 선을 그리려면 점이 둘은 있어야 한다. 다만 섹션을 통째로 지우면 구간 버튼까지
  // 사라져 빠져나갈 길이 없다 — 연휴로 고시가 7일 넘게 비는 해가 실제로 있다
  // (2017 추석 11일, 2025 추석 8일). 버튼은 남기고 안내만 바꾼다.
  if (visible.length < 2) {
    return (
      <section className="px-6 pb-16 pt-10 text-center">
        <ChartHeader days={days} setDays={setDays} lang={lang} />
        <p className="py-10 text-[17px] text-muted">
          {t(
            "이 구간에는 고시가 없습니다. 더 긴 구간을 선택해 주세요.",
            "No rates were published in this period. Please choose a longer one.",
            "この期間に公表されたレートはありません。より長い期間を選んでください。",
            "此期间没有公布汇率，请选择更长的时间范围。",
            "此期間沒有公布匯率，請選擇更長的時間範圍。",
          )}
        </p>
      </section>
    )
  }

  const span = max - min || 1
  const innerWidth = WIDTH - PAD.left - PAD.right
  const innerHeight = HEIGHT - PAD.top - PAD.bottom

  // 예상 점이 오른쪽 끝에 한 칸을 더 차지한다.
  const slots = visible.length + (showForecast ? 1 : 0)
  const x = (index: number) => PAD.left + (index / (slots - 1)) * innerWidth
  const y = (rate: number) => PAD.top + (1 - (rate - min) / span) * innerHeight

  const toPath = (points: Point[], start: number) =>
    points
      .map(
        (point, offset) =>
          `${offset === 0 ? "M" : "L"}${x(start + offset).toFixed(1)} ${y(point.rate).toFixed(1)}`,
      )
      .join(" ")

  // 아직 오지 않은 날의 적용환율은 이미 확정돼 있다(오늘 고시 = 내일 적용).
  // 확정이지만 겪지 않은 구간이므로 실선과 구분해 점선으로 잇는다.
  const futureStart = visible.findIndex((point) => point.date > today)
  const past = futureStart === -1 ? visible : visible.slice(0, futureStart)
  const future = futureStart <= 0 ? [] : visible.slice(futureStart - 1)

  let cursor = 0
  const pastPaths = splitByMethod(past).map((segment) => {
    const path = toPath(segment, cursor)
    cursor += segment.length
    return path
  })

  /** 커서 x 좌표에서 가장 가까운 데이터 포인트. viewBox 좌표로 되돌려 계산한다. */
  function pointAt(clientX: number, target: SVGSVGElement) {
    const box = target.getBoundingClientRect()
    const viewX = ((clientX - box.left) / box.width) * WIDTH
    const index = Math.round(((viewX - PAD.left) / innerWidth) * (slots - 1))
    setHover(index >= 0 && index < slots ? index : null)
  }

  // 마지막 칸은 예상 점이다.
  const hovered: (Point & { estimate?: boolean }) | null =
    hover === null
      ? null
      : hover < visible.length
        ? visible[hover]
        : showForecast && hover === visible.length
          ? { date: forecastDate, rate: forecast, method: "MAR", estimate: true }
          : null

  // 오늘 표시는 가장 짧은 구간에만 둔다. 반 년 이상을 펼치면 오른쪽 끝이
  // 곧 현재라, 그 자리에 선을 하나 더 긋는 것이 아무것도 더해 주지 않는다.
  const showToday = futureStart > 0 && days === RANGES[0].days

  return (
    <section className="px-6 pb-16 pt-10 text-center">
      <ChartHeader days={days} setDays={setDays} lang={lang} />

      <div className="mx-auto mt-3 max-w-page px-6 pb-4">
        {/* 위쪽 pt-7 은 hover 라벨 자리다. 라벨이 점을 가리지 않도록 차트 밖에 둔다. */}
        <div className="relative mx-auto max-w-chart pt-7">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="block w-full touch-none"
            role="img"
            aria-label={t(
              `적용환율 추이, 최저 ${formatRate(lowest)} 최고 ${formatRate(highest)}${showForecast ? `, ${formatDayLabel(forecastDate)} 예상 ${formatRate(forecast)}` : ""}`,
              `Duty free rate history, low ${formatRate(lowest)}, high ${formatRate(highest)}${showForecast ? `, estimate for ${formatDayLabel(forecastDate, lang)} ${formatRate(forecast)}` : ""}`,
              `免税店レートの推移、最低 ${formatRate(lowest)}、最高 ${formatRate(highest)}${showForecast ? `、${formatDayLabel(forecastDate, lang)}の予想 ${formatRate(forecast)}` : ""}`,
              `免税店汇率走势，最低 ${formatRate(lowest)}，最高 ${formatRate(highest)}${showForecast ? `，${formatDayLabel(forecastDate, lang)}预估 ${formatRate(forecast)}` : ""}`,
              `免稅店匯率走勢，最低 ${formatRate(lowest)}，最高 ${formatRate(highest)}${showForecast ? `，${formatDayLabel(forecastDate, lang)}預估 ${formatRate(forecast)}` : ""}`,
            )}
            onMouseMove={(event) => pointAt(event.clientX, event.currentTarget)}
            onMouseLeave={() => setHover(null)}
            onTouchMove={(event) => {
              const touch = event.touches[0]
              if (touch) pointAt(touch.clientX, event.currentTarget)
            }}
            onTouchEnd={() => setHover(null)}
          >
            <text x={4} y={PAD.top + 4} className="fill-muted text-[10px]">
              {formatRate(max)}
            </text>
            <text
              x={4}
              y={HEIGHT - PAD.bottom}
              className="fill-muted text-[10px]"
            >
              {formatRate(min)}
            </text>

            {/* 오늘이 어디인지 그어 준다. 이 선 오른쪽은 아직 겪지 않은 날이다. */}
            {showToday && (
              <line
                x1={x(futureStart - 1)}
                y1={PAD.top}
                x2={x(futureStart - 1)}
                y2={HEIGHT - PAD.bottom}
                stroke="currentColor"
                strokeDasharray="2 3"
                className="text-rule"
              />
            )}

            {pastPaths.map((d, index) => (
              <path
                key={index}
                data-testid="rate-line"
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                className="text-ink"
              />
            ))}

            {/* 다음 값 예상. 점선은 위의 "확정이지만 아직 안 온 내일"이 이미 쓰므로, 예상은
                속 빈 점과 오차 막대로 구분한다. 이어 주는 선은 눈에 안 띄는 점으로만 찍는다. */}
            {showForecast && (
              <g aria-hidden="true" data-testid="forecast-marker">
                <path
                  d={`M${x(visible.length - 1).toFixed(1)} ${y(visible[visible.length - 1].rate).toFixed(1)} L${x(visible.length).toFixed(1)} ${y(forecast).toFixed(1)}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeDasharray="0.5 5"
                  className="text-muted"
                />
                <line
                  x1={x(visible.length)}
                  y1={y(forecast + FORECAST_ERROR)}
                  x2={x(visible.length)}
                  y2={y(forecast - FORECAST_ERROR)}
                  stroke="currentColor"
                  strokeWidth={5}
                  strokeLinecap="round"
                  opacity={0.35}
                  className="text-muted"
                />
                <circle
                  cx={x(visible.length)}
                  cy={y(forecast)}
                  r={4.5}
                  fill="white"
                  stroke="currentColor"
                  strokeWidth={1.6}
                  className="text-sub"
                />
                <text x={x(visible.length)} y={HEIGHT - 8} textAnchor="middle" className="fill-sub text-[10px]">
                  {t("예상", "Est.", "予想", "预估", "預估")}
                </text>
              </g>
            )}

            {/* MAR 과 TWAP 은 잇지 않는다. 전환 당일 하루는 내일 구간이 그려지지
            않고, 오늘 세로선 오른쪽이 비어 있는 것으로만 보인다. */}
            {future.length >= 2 && future[0].method === future[1].method && (
              <path
                data-testid="rate-line-future"
                d={toPath(future, futureStart - 1)}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                className="text-key"
              />
            )}

            {/* futureStart 가 1 이면 "오늘" 눈금이 첫 점과 같은 x 에 놓인다 —
              연휴 직후 1개월 구간에 지나간 점이 하나뿐일 때 실제로 생긴다.
              그때는 날짜보다 "오늘"이 필요한 정보라 날짜 쪽을 접는다. */}
            {!(showToday && futureStart === 1) && (
              <text
                x={PAD.left}
                y={HEIGHT - 8}
                className="fill-muted text-[10px]"
              >
                {monthDay(visible[0].date)}
              </text>
            )}
            {visible.length >= 6 && (
              <text
                x={x(Math.floor((visible.length - 1) / 2))}
                y={HEIGHT - 8}
                textAnchor="middle"
                className="fill-muted text-[10px]"
              >
                {monthDay(visible[Math.floor((visible.length - 1) / 2)].date)}
              </text>
            )}
            {showToday && (
              <text
                x={x(futureStart - 1)}
                y={HEIGHT - 8}
                textAnchor="middle"
                className="fill-sub text-[10px]"
              >
                {t("오늘", "Today", "今日", "今天", "今天")}
              </text>
            )}

            {hovered && (
              <g pointerEvents="none">
                <line
                  x1={x(hover!)}
                  y1={0}
                  x2={x(hover!)}
                  y2={HEIGHT - PAD.bottom}
                  stroke="currentColor"
                  className="text-rule"
                />
                <circle
                  cx={x(hover!)}
                  cy={y(hovered.rate)}
                  r={3.5}
                  className="fill-ink"
                />
              </g>
            )}
          </svg>

          {/* 박스 없이 세로선 꼭대기에 붙인다. 라벨을 자기 폭의 같은 비율만큼
              당겨서(왼쪽 끝 0%, 가운데 50%, 오른쪽 끝 100%) 폭을 몰라도 차트
              밖으로 나가지 않는다. 가운데 정렬 + 고정 폭 clamp 는 "· 내일" 이
              붙은 오른쪽 끝 라벨(약 146px)에서 넘쳤다. */}
          {hovered && (
            <div
              aria-hidden="true"
              data-testid="chart-hover-label"
              className="pointer-events-none absolute top-0 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums"
              style={{
                left: `${(x(hover!) / WIDTH) * 100}%`,
                transform: `translateX(-${(x(hover!) / WIDTH) * 100}%)`,
              }}
            >
              <span className="text-[15px] font-semibold">
                {formatRate(hovered.rate)}
              </span>
              <span className="text-[12px] text-muted">
                {formatDayLabel(hovered.date, lang)}
                {hovered.estimate
                  ? t(" · 예상", " · Est.", " · 予想", " · 预估", " · 預估")
                  : hovered.date > today
                    ? t(" · 내일", " · Tomorrow", " · 明日", " · 明天", " · 明天")
                    : ""}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** 데이터가 모자라 차트를 못 그리는 경우에도 이 헤더는 남는다. */
function ChartHeader({
  days,
  setDays,
  lang,
}: {
  days: number
  setDays: (days: number) => void
  lang: Lang
}) {
  return (
    <div className="mx-auto max-w-page">
      <h2 className="text-[24px] font-semibold tracking-[-0.02em] sm:text-[32px]">
        {pick(lang)("적용환율 추이", "Rate History", "レート推移", "汇率走势", "匯率走勢")}
      </h2>
      <div className="mt-6 inline-flex flex-wrap justify-center gap-2">
        {RANGES.map((range) => (
          <button
            key={range.days}
            type="button"
            onClick={() => setDays(range.days)}
            className={
              days === range.days
                ? "rounded-full bg-key px-[18px] py-2 text-[15px] font-medium tracking-[-0.01em] text-white"
                : "rounded-full px-[18px] py-2 text-[15px] font-medium tracking-[-0.01em] text-ink hover:bg-black/5"
            }
          >
            {range[lang]}
          </button>
        ))}
      </div>
    </div>
  )
}
