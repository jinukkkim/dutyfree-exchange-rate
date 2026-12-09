import BaseRateChart from "./BaseRateChart"
import BaseRateHistory from "./BaseRateHistory"

/**
 * 환율 정보 페이지.
 *
 * 내용의 근거는 전부 docs/domain-reference.md 에 있다. 숫자·법조문을 고칠 때는
 * 그쪽을 먼저 고치고 여기를 맞춘다.
 */
export default function RateGuide() {
  return (
    <article className="px-4 pb-16 pt-10 text-slate-700">
      <p className="text-sm">
        <a href="/" className="text-slate-500 underline underline-offset-2">
          ← 오늘·내일·모레 환율로 돌아가기
        </a>
      </p>

      <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900">
        면세점 환율, 어떤 환율이 쓰이나요?
      </h1>
      <p className="mt-4 leading-relaxed">
        면세점에서 본 달러 가격에 곱해지는 환율은 은행 앱에 뜨는 그 환율이
        아닙니다. 이름이 비슷한 환율이 여럿이고, 그중 면세점에 쓰이는 건
        딱 하나입니다.
      </p>

      <Section title="환율에도 종류가 있습니다">
        <p>
          같은 &lsquo;환율&rsquo;이라는 말이 서로 다른 값을 가리킵니다. 자주
          헷갈리는 네 가지를 먼저 갈라 두겠습니다.
        </p>
        <Terms
          items={[
            [
              "매매기준율",
              "서울외국환중개가 영업일마다 오전 8시에 한 번 고시하는 원/달러 기준값입니다. 직전 영업일에 실제로 체결된 은행 간 거래를 거래량으로 가중평균해 냅니다. 한 번 고시되면 그날 안에는 바뀌지 않습니다.",
            ],
            [
              "은행 고시환율",
              "은행이 창구에 내거는 환율표입니다. 매매기준율에 은행 스프레드(살 때·팔 때 차이)를 붙인 값이고, 하루에도 여러 회차로 바뀝니다. 앱에서 보는 ‘매매기준율’도 1회차 이후에는 은행이 장중 시세를 반영해 움직인 값이라, 그날 고시된 매매기준율과 다를 수 있습니다.",
            ],
            [
              "면세점 적용환율",
              "면세점이 달러 표시가를 원화로 환산할 때 쓰는 환율입니다. 아래에서 자세히 다룹니다. 면세점에서 실제로 결제 금액을 만드는 건 이 환율 하나입니다.",
            ],
            [
              "면세점 기준환율",
              "국산 브랜드의 원화 공급가를 달러 진열가로 바꿀 때 면세점이 쓰는 자체 값입니다. 1년에 서너 번만 바뀌고, 법령 근거 없이 면세점이 스스로 정합니다. 이름이 비슷하지만 적용환율과는 전혀 다른 값입니다.",
            ],
          ]}
        />
        <Note>
          관세청이 주 단위로 고시하는 <strong>과세환율</strong>도 있지만, 이건
          수입 물품의 과세가격을 매길 때 쓰는 값이라 면세점 판매가와는 관계가
          없습니다.
        </Note>
      </Section>

      <Section title="면세점에 적용되는 건 &lsquo;적용환율&rsquo;입니다">
        <p>
          이건 업계 관행이 아니라 법에 정해진 의무입니다.{" "}
          <strong>보세판매장 운영에 관한 고시 제3조 제4항</strong>이 세 가지를
          정하고 있습니다.
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            물품을 파는 날의 <strong>전일(최종 고시한 날)</strong>에 고시된
            기준환율 또는 재정환율을 적용할 것
          </li>
          <li>
            소수점 이하 3자리에서 버린 뒤 <strong>소수점 2자리까지</strong> 표시할
            것 — 그래서 면세점 환율은 늘 <code>1,353.30</code> 처럼 두 자리입니다
          </li>
          <li>
            당일 적용환율을 매장 입구나 홈페이지에 <strong>게시</strong>할 것
          </li>
        </ol>
        <p className="mt-3">
          여기서 &lsquo;전일&rsquo;은 달력상의 어제가 아니라{" "}
          <strong>직전 고시일</strong>입니다. 주말과 공휴일에는 고시가 없으므로
          직전 영업일 값이 그대로 이어집니다. 예를 들어 금요일 아침에 고시된 값이
          토·일·월 사흘 내내 적용됩니다.
        </p>
      </Section>

      <Section title="그래서 내일 환율은 예측이 아닙니다">
        <p>
          적용환율이 만들어지는 순서를 펴 보면 이렇습니다.
        </p>
        <pre className="mt-3 overflow-x-auto rounded bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
{`이틀 전  09:00~15:30   은행 간 달러 거래 체결
                              │ 거래량 가중평균
어제     08:00          매매기준율 고시
                              │ 보세판매장 고시 §3④1
오늘     00:00          면세점 적용환율으로 전환 — 하루 종일 고정`}
        </pre>
        <p className="mt-3">
          오늘 아침 8시에 고시된 값은 <strong>내일</strong>의 면세점 적용환율로
          이미 확정돼 있습니다. 이 사이트가 내일 값을 보여줄 수 있는 이유가
          그것입니다. 예측이 아니라 이미 발표된 사실입니다.
        </p>
        <p className="mt-3">
          반대로 <strong>모레</strong> 값은 내일 아침 고시를 기다려야 정식으로
          알 수 있습니다. 그래서 이 사이트는 모레 값을 확정이라 부르지 않고,
          직접 계산한 <strong>예상값(Beta)</strong>으로 따로 보여 줍니다.
        </p>
      </Section>

      <Section title="모레 환율은 이렇게 계산합니다">
        <p>
          내일 아침 고시를 만드는 거래는 이미 오늘 끝났습니다. 매매기준율은
          직전 영업일 09:00~15:30 은행 간 달러 거래의 평균이라서, 오늘 15:30이
          지나면 내일 고시값은 사실상 정해져 있고 발표만 남습니다.
        </p>
        <p className="mt-3">
          이 사이트는 같은 시간대의 시장 시세(5분 간격 종가)를 평균해 모레
          환율을 미리 계산합니다. 평일 16:20쯤부터 화면에 나타나고, 그 전에는
          표시될 시각을 안내합니다.
        </p>
        <p className="mt-3">
          공식 고시가 아니라 이 사이트의 계산값입니다. 같은 방식을 2026년 9월부터
          12월까지 53영업일에 맞춰 보니 실제 고시와의 차이는 평균{" "}
          <strong>0.30원</strong>, 중앙값 0.26원, 최대 1.08원이었고 98%가 1원
          안이었습니다. 그래도 어긋날 수 있어 Beta 표시를 붙이며, 내일 아침
          고시가 나오면 그 값이 확정값입니다.
        </p>
        <p className="mt-3">
          내일이 주말이나 휴장일이라 모레에도 이미 나온 고시가 이어지는
          날(금·토요일 등)에는 Beta 없이 확정값을 보여 줍니다.
        </p>
      </Section>

      <Section title="뉴스에서 본 환율과 방향이 반대인 날이 절반입니다">
        <p>
          오늘 뉴스에 &lsquo;환율이 올랐다&rsquo;고 나와도, 오늘 면세점에서
          적용되는 환율은 내린 경우가 많습니다. 뉴스가 말하는 건 오늘 시장이고,
          면세점이 쓰는 건 이틀 전 시장을 반영한 값이기 때문입니다.
        </p>
        <p className="mt-3">
          2016년 1월부터 2026년 9월까지 2,560일을 전수 계산해 보면, 두 방향이
          반대인 날이 <strong>47.1%</strong>였습니다. 거의 정확히 반반입니다.
          이상 현상이 아니라 이틀의 시차가 만드는 구조적인 결과입니다.
        </p>
        <p className="mt-3">
          하루 차이로 벌어지는 폭은 중앙값 3.5원, 열흘에 하루꼴로는 10원을
          넘습니다. $300을 산다면 하루 차이로 3,000원 이상이 갈리는 날이
          한 달에 두세 번 있다는 뜻입니다.
        </p>
      </Section>

      <Section title="면세점 기준환율은 다른 이야기입니다">
        <p>
          국산 브랜드는 원화 공급가를 면세점 기준환율로 <strong>나눠서</strong>{" "}
          달러 진열가를 만듭니다. 기준환율을 올리면 달러 표시가는 오히려{" "}
          <strong>내려갑니다.</strong>
        </p>
        <pre className="mt-3 overflow-x-auto rounded bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
{`수입 브랜드   글로벌 달러가 → 진열가 $X → × 적용환율 → 원화 결제액
국산 브랜드   원화 공급가 ÷ 기준환율 → 진열가 $X → × 적용환율 → 원화 결제액`}
        </pre>
        <p className="mt-3">
          면세점의 정가는 달러입니다. 사이트에 뜨는 원화는 가격이 아니라 적용환율로
          환산한 표시값입니다. 기준환율은 1년에 서너 번만 바뀌고, 수입 브랜드에는
          적용되지 않습니다.
        </p>
        <BaseRateChart />
        <BaseRateHistory />
      </Section>

      <Section title="2027년부터 산출 방식이 바뀝니다">
        <p>
          외국환거래규정 개정으로 2027년 1월부터 매매기준율은 시장평균환율(MAR)
          대신 <strong>시간가중평균환율(TWAP)</strong> 방식으로 산출됩니다. 외환시장이
          24시간 운영으로 바뀌면서 09:00~15:30 거래만으로 기준을 잡는 것이 맞지
          않게 됐기 때문입니다. 아침 8시 고시와 전일 적용 규칙은 그대로입니다.
        </p>
        <p className="mt-3">
          모레 예상도 새 방식에 맞춰 다시 검증하기 전까지는 화면에서 내릴 수
          있습니다.
        </p>
      </Section>

      <p className="mt-10 border-t pt-4 text-xs leading-relaxed text-slate-400">
        근거: 외국환거래규정 §1-2(7) · 보세판매장 운영에 관한 고시 제3조제4항 ·
        서울외국환중개 매매기준율 고시
      </p>
    </article>
  )
}

/**
 * 영어 설명. 한국어판의 번역이 아니라 관광객에게 필요한 네 가지만 추린 것이다.
 * 어떤 통화로 결제해야 유리한지는 근거를 확인하기 전까지 쓰지 않는다.
 */
export function RateGuideEn() {
  return (
    <article className="px-4 pb-16 pt-10 text-slate-700">
      <p className="text-sm">
        <a href="/en" className="text-slate-500 underline underline-offset-2">
          ← Back to today's rate
        </a>
      </p>

      <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900">
        Which exchange rate do Korean duty free shops use?
      </h1>
      <p className="mt-4 leading-relaxed">
        It is not the rate you see in a currency app or on the news. Korean duty free shops use one
        specific rate, and the rules for it are set by regulation.
      </p>

      <Section title="One rate, set by regulation">
        <p>
          Duty free shops must use the base rate published on the last publication day before the
          sale. Seoul Money Brokerage Services publishes that base rate once each business day at
          8:00 a.m. Korea time. It stays fixed for the whole day, so Lotte, Shilla, Shinsegae and
          Hyundai all apply the same rate.
        </p>
      </Section>

      <Section title="How a dollar price becomes won">
        <p>
          Duty free prices are set in US dollars. The won amount is the dollar price multiplied by
          this rate.
        </p>
        <pre className="mt-3 overflow-x-auto rounded bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
{`Example at a rate of 1,400.00
$100 × 1,400.00 = ₩140,000`}
        </pre>
      </Section>

      <Section title="Why tomorrow's rate is already known">
        <p>
          The rate published this morning becomes tomorrow's duty free rate. That is why this site
          can show tomorrow's number: it is not a forecast, but a rate that has already been
          published. The rate for the day after tomorrow is unknown until the next publication.
        </p>
      </Section>

      <Section title="Weekends and holidays">
        <p>
          No rate is published on weekends or public holidays, so the last published rate carries
          over. For example, the rate published on Friday morning applies on Saturday, Sunday and
          Monday.
        </p>
      </Section>

      <p className="mt-10 border-t pt-4 text-xs leading-relaxed text-slate-400">
        Sources: Foreign Exchange Transaction Regulations Art. 1-2(7) · Notice on the Operation of
        Bonded Stores Art. 3(4) · Seoul Money Brokerage Services base rate
      </p>
    </article>
  )
}

/**
 * 일본어 설명. 영어판의 네 가지에 결제 통화 안내를 더했다. 공통 섹션을 고치면
 * 영어판도 맞춘다.
 */
export function RateGuideJa() {
  return (
    <article className="px-4 pb-16 pt-10 text-slate-700">
      <p className="text-sm">
        <a href="/ja" className="text-slate-500 underline underline-offset-2">
          ← 今日のレートに戻る
        </a>
      </p>

      <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900">
        韓国の免税店では、どの為替レートが使われる?
      </h1>
      <p className="mt-4 leading-relaxed">
        為替アプリやニュースで見るレートとは違います。韓国の免税店が使うレートは一つだけで、規定で決められています。
      </p>

      <Section title="規定で決まった一つのレート">
        <p>
          免税店は、販売日の直前の公表日に公表された基準レートを使わなければなりません。この基準レートは、ソウル外国為替仲介(Seoul
          Money Brokerage Services)が営業日ごとに韓国時間午前8時に1回公表します。その日のうちは変わらないため、ロッテ・新羅・新世界・現代のどの免税店でも同じレートが適用されます。
        </p>
      </Section>

      <Section title="ドル価格がウォンになるまで">
        <p>韓国の免税店の価格は米ドルで決められています。ウォンでの金額は、ドル価格にこのレートを掛けたものです。</p>
        <pre className="mt-3 overflow-x-auto rounded bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
{`レート 1,400.00 の場合
$100 × 1,400.00 = ₩140,000`}
        </pre>
      </Section>

      {/* 일본 카드사 안내(MUFG カード 등)의 일반론이다. 면세점 결제에 한정한 1차
          근거는 아직 없으므로 "~とされています" 이상으로 단정하지 않는다. */}
      <Section title="カード払いは「ウォン」を選ぶ">
        <p>
          カードで支払うとき、端末やスタッフから日本円で支払うかどうか聞かれることがあります。日本円を選ぶと現地で決められたレートで円に換算され、ウォンで支払ってカード会社に換算してもらうより割高になることが多いとされています。迷ったらウォンを選びましょう。
        </p>
        <p className="mt-3">
          ウォンで支払った場合も、カード会社の換算レートと海外事務手数料(カードによっておおむね1.6〜3.85%)が加わります。
        </p>
      </Section>

      <Section title="明日のレートがもう分かる理由">
        <p>
          今朝公表されたレートが、明日の免税店レートになります。このサイトが明日の数字を表示できるのはそのためで、予測ではなく、すでに公表されたレートです。明後日のレートは次の公表まで分かりません。
        </p>
      </Section>

      <Section title="週末・祝日">
        <p>
          週末と祝日はレートが公表されないため、直前に公表されたレートが引き続き適用されます。たとえば金曜日の朝に公表されたレートは、土・日・月曜日に適用されます。
        </p>
      </Section>

      <p className="mt-10 border-t pt-4 text-xs leading-relaxed text-slate-400">
        根拠: 外国為替取引規定 第1-2条(7) · 保税販売場の運営に関する告示 第3条第4項 · ソウル外国為替仲介 基準レート
      </p>
    </article>
  )
}

/** 중국어 안내도 일본어판처럼 관광객에게 필요한 다섯 주제로 구성한다. */
export function RateGuideZh({ lang }: { lang: "zh-Hans" | "zh-Hant" }) {
  const t = (simplified: string, traditional: string) => lang === "zh-Hans" ? simplified : traditional
  return (
    <article className="px-4 pb-16 pt-10 text-slate-700">
      <p className="text-sm">
        <a href={`/${lang}`} className="text-slate-500 underline underline-offset-2">
          {t("← 返回今日汇率", "← 返回今日匯率")}
        </a>
      </p>

      <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900">
        {t("韩国免税店使用哪种汇率？", "韓國免稅店使用哪種匯率？")}
      </h1>
      <p className="mt-4 leading-relaxed">
        {t(
          "韩国免税店使用的汇率与汇率应用或新闻中的实时汇率不同。免税店采用的汇率由相关规定统一确定。",
          "韓國免稅店使用的匯率與匯率 App 或新聞中的即時匯率不同。免稅店採用的匯率由相關規定統一決定。",
        )}
      </p>

      <Section title={t("依规定统一适用的汇率", "依規定統一適用的匯率")}>
        <p>
          {t(
            "免税店必须使用销售日之前最近一个公布日的基准汇率。首尔外汇经纪（Seoul Money Brokerage Services，SMBS）在韩国每个营业日上午8点公布一次基准汇率。免税店的适用汇率全天固定，乐天、新罗、新世界、现代免税店均使用相同汇率。",
            "免稅店必須使用銷售日之前最近一個公布日的基準匯率。首爾外匯經紀（Seoul Money Brokerage Services，SMBS）在韓國每個營業日上午8點公布一次基準匯率。免稅店的適用匯率全天固定，樂天、新羅、新世界、現代免稅店均使用相同匯率。",
          )}
        </p>
      </Section>

      <Section title={t("美元标价如何换算为韩元", "美元標價如何換算為韓元")}>
        <p>
          {t(
            "韩国免税店以美元定价。美元价格乘以适用汇率，就是韩元金额。本网站显示的是每1美元对应的韩元数。",
            "韓國免稅店以美元定價。美元價格乘以適用匯率，就是韓元金額。本網站顯示的是每1美元對應的韓元數。",
          )}
        </p>
        <pre className="mt-3 overflow-x-auto rounded bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
          {`${t("以汇率 1,400.00 为例", "以匯率 1,400.00 為例")}\n$100 × 1,400.00 = ₩140,000`}
        </pre>
      </Section>

      <Section title={t("刷卡时留意结算币种", "刷卡時留意結帳幣別")}>
        <p>
          {t(
            "如果刷卡终端或店员询问是否将韩元金额转换为您本国的货币，这可能是动态货币转换（DCC）服务。该服务由商户端进行换算，通常会增加费用。根据 Visa 的出境旅行建议，可拒绝这项转换，选择以当地货币韩元（KRW）支付。",
            "如果刷卡機或店員詢問是否將韓元金額轉換為您本國的貨幣，這可能是動態貨幣轉換（DCC）服務。該服務由商家端進行換算，通常會增加費用。根據 Visa 的海外旅遊建議，可拒絕這項轉換，選擇以當地貨幣韓元（KRW）支付。",
          )}
        </p>
        <p className="mt-3">
          {t(
            "以韩元支付时，最终入账金额仍取决于银行卡组织、发卡银行的换算汇率及相关手续费，请查看所持卡片的条款。此处说明的是银行卡的 DCC 服务；电子钱包等支付方式请以结算页面显示的汇率和费用为准。",
            "以韓元支付時，最終入帳金額仍取決於卡組織、發卡銀行的換算匯率及相關手續費，請查看所持卡片的條款。此處說明的是銀行卡的 DCC 服務；電子錢包等付款方式請以結帳頁面顯示的匯率和費用為準。",
          )}
        </p>
      </Section>

      <Section title={t("为什么已经知道明天的汇率", "為什麼已經知道明天的匯率")}>
        <p>
          {t(
            "今天早上公布的基准汇率，将成为明天免税店的适用汇率。因此，本站显示的明天汇率是已经公布并确定的数值，而非预测。后天的汇率则要等到下一次公布后才能确定。",
            "今天早上公布的基準匯率，將成為明天免稅店的適用匯率。因此，本站顯示的明天匯率是已經公布並確定的數值，而非預測。後天的匯率則要等到下一次公布後才能確定。",
          )}
        </p>
      </Section>

      <Section title={t("周末及韩国节假日", "週末及韓國國定假日")}>
        <p>
          {t(
            "韩国周末及法定节假日不公布新汇率，因此沿用最近一次公布的汇率。例如，在没有其他节假日的情况下，周五早上公布的汇率适用于周六、周日和周一。本站日期及时间均以韩国时间为准。",
            "韓國週末及國定假日不公布新匯率，因此沿用最近一次公布的匯率。例如，在沒有其他假日的情況下，週五早上公布的匯率適用於週六、週日和週一。本站日期及時間均以韓國時間為準。",
          )}
        </p>
      </Section>

      <p className="mt-10 border-t pt-4 text-xs leading-relaxed text-slate-400">
        {t(
          "依据：韩国《外汇交易规定》第1-2条(7) · 《保税销售场所运营告示》第3条第4款 · 首尔外汇经纪基准汇率。刷卡说明参考：",
          "依據：韓國《外匯交易規定》第1-2條(7) · 《保稅銷售場所營運告示》第3條第4項 · 首爾外匯經紀基準匯率。刷卡說明參考：",
        )}
        <a
          href={t("https://www.visa.cn/support/consumer/travel-support.html", "https://www.visa.com.tw/support/consumer/travel-support.html")}
          className="underline underline-offset-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Visa 旅行支持", "Visa 旅遊協助")}
        </a>
      </p>
    </article>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <div className="mt-3 leading-relaxed">{children}</div>
    </section>
  )
}

function Terms({ items }: { items: [string, string][] }) {
  return (
    <dl className="mt-4 space-y-4">
      {items.map(([term, description]) => (
        <div key={term} className="border-l-2 border-slate-200 pl-4">
          <dt className="font-semibold text-slate-900">{term}</dt>
          <dd className="mt-1">{description}</dd>
        </div>
      ))}
    </dl>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 rounded bg-slate-50 p-4 text-sm text-slate-600">{children}</p>
  )
}
