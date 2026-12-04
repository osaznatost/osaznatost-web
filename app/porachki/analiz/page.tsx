import Link from "next/link";
import { ChoroMap } from "@/components/ChoroMap";
import { MultiLine } from "@/components/Charts";
import { Page, SectionTitle, Title } from "@/components/ui";
import { CPV_DIV, analytics } from "@/lib/analytics";
import { placeHref } from "@/lib/regions";
import { buyerUrl, firmUrl, fmtEur } from "@/lib/procurement";

export const metadata = { title: "Анализ на поръчките" };

const pc = (x: number | null | undefined, d = 0) => (x == null ? "–" : `${(x * 100).toLocaleString("bg-BG", { maximumFractionDigits: d })}%`);
const th = "text-right px-2";

export default async function Analiz() {
  const A = await analytics();
  if (!A) return <Page><Title back={{ href: "/porachki", label: "Поръчки" }}>Анализ на поръчките</Title><p className="text-[15px]">Анализът се изчислява при следващото сутрешно обновяване.</p></Page>;
  const Q = A.quality;
  const single = Object.fromEntries(Object.entries(A.munis).filter(([, m]) => m.single != null && m.n >= 20).map(([k, m]) => [k, { name: m.name, value: Math.round((m.single ?? 0) * 100), note: `${m.n.toLocaleString("bg-BG")} договора` }]));
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead={`Всички ${A.contracts.toLocaleString("bg-BG")} договора в ЦАИС ЕОП: почистени суми, концентрация при възложителите и сравнение по места. Обновено на ${A.updated.split("-").reverse().join(".")}.`}>
        Анализ на поръчките
      </Title>

      <section id="stoinosti" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
        <SectionTitle>Почистени стойности</SectionTitle>
        <p className="text-[15px] max-w-3xl mb-3">Сбор на договорите след почистване: <b>{fmtEur(A.national.value)}</b> в {A.national.n.toLocaleString("bg-BG")} договора. Една оферта има при <b>{pc(A.national.single)}</b> от договорите, без открит конкурс са <b>{pc(A.national.direct)}</b>. Извадихме от сумите:</p>
        <div className="overflow-x-auto"><table className="w-full text-[15px] num max-w-3xl">
          <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-3">Какво</th><th className={th}>Договори</th><th className={th}>Стойност в данните</th></tr></thead>
          <tbody>
            <tr className="border-b border-rule"><td className="py-1.5 pr-3">Рамкови споразумения (таван, не покупка)</td><td className={th}>{Q.framework.n.toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(Q.framework.value)}</td></tr>
            <tr className="border-b border-rule"><td className="py-1.5 pr-3">Вероятно грешни стойности</td><td className={th}>{Q.bad.n.toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(Q.bad.value)}</td></tr>
            <tr className="border-b border-rule"><td className="py-1.5 pr-3">Публикувани повече от веднъж</td><td className={th}>{Q.dup.n.toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(Q.dup.value)}</td></tr>
          </tbody>
        </table></div>
        <p className="text-sm text-muted mt-2 max-w-3xl">Вероятно грешна е стойност над 2 млрд. €, над 20 пъти над прогнозата (и над 1 млн. €) или под 1/500 от прогнозата (вероятно единична цена). Договорът остава видим с бележка; само не влиза в сборовете.</p>
      </section>

      {A.years && A.years.length > 0 && (
        <section id="trend" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
          <SectionTitle>Във времето</SectionTitle>
          <p className="text-[15px] max-w-3xl mb-3">Стойност на сключените договори по месеци (последните 3 години), без рамковите и вероятно грешните. Една оферта има при <b>{pc(A.singleValueShare)}</b> от стойността на договорите с известен брой оферти.</p>
          {A.months && <MultiLine data={A.months.map((m) => ({ series: "Договори, млн. €", x: m.k, value: Math.round(m.value / 1e5) / 10 }))} height={260} zero />}
          <div className="overflow-x-auto mt-4"><table className="w-full text-[15px] num max-w-3xl">
            <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-3">Година</th><th className={th}>Договори</th><th className={th}>Стойност</th><th className={th}>Една оферта (по стойност)</th></tr></thead>
            <tbody>{A.years.map((y) => (
              <tr key={y.k} className="border-b border-rule"><td className="py-1.5 pr-3">{y.k}{y.k === A.updated.slice(0, 4) && <span className="text-muted text-sm"> (до {A.updated.split("-").reverse().slice(0, 2).join(".")})</span>}</td><td className={th}>{y.n.toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(y.value)}</td><td className={th}>{pc(y.singleV)}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
      )}

      <section id="karta" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
        <SectionTitle right={<a href="/porachki/analiz/csv?t=oblasti" className="text-sm">CSV</a>}>По области</SectionTitle>
        <p className="text-[15px] max-w-3xl mb-3">Картата показва какъв дял от договорите на възложителите в общината са с една оферта (общини с поне 20 договора). Средно за страната: {pc(A.national.single)}.</p>
        <ChoroMap values={single} color="#c0392b" legend="Договори с една оферта" unit="%" />
        <div className="overflow-x-auto mt-4"><table className="w-full text-[15px] num">
          <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-3">Област</th><th className={th}>Договори</th><th className={th}>Стойност</th><th className={th}>Една оферта</th><th className={th}>Без конкурс</th><th className={th}>Възложители</th></tr></thead>
          <tbody>{A.oblasts.map((o) => (
            <tr key={o.oblast} className="border-b border-rule">
              <td className="py-1.5 pr-3"><Link href={placeHref.oblast(o.oblast, "porachki")}>{o.oblast}</Link></td>
              <td className={th}>{o.n.toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(o.value)}</td>
              <td className={`${th} ${(o.single ?? 0) > (A.national.single ?? 0) * 1.2 ? "text-red font-semibold" : ""}`}>{pc(o.single)}</td>
              <td className={th}>{pc(o.direct)}</td><td className={th}>{o.buyers}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>

      <section id="koncentraciya" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
        <SectionTitle right={<a href="/porachki/analiz/csv?t=hhi" className="text-sm">CSV</a>}>Висока концентрация при възложителя</SectionTitle>
        <p className="text-[15px] max-w-3xl mb-3">Индекс на Херфиндал–Хиршман (HHI) за последните 3 години: сборът от квадратите на дяловете на изпълнителите. От 0 (много фирми) до 1 (една фирма взема всичко). Над 0,25 е висока концентрация. Такава има при <b>{A.hhiHighCount}</b> от {A.hhiCounted.toLocaleString("bg-BG")} възложители с поне 10 договора. Подредени по стойност. Висока концентрация е повод за въпрос, не доказателство: понякога пазарът просто е малък.</p>
        <div className="overflow-x-auto"><table className="w-full text-[15px] num">
          <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-3">Възложител</th><th className={th}>HHI</th><th className="px-2">Най-голям изпълнител</th><th className={th}>Дял</th><th className={th}>Договори</th><th className={th}>Стойност</th></tr></thead>
          <tbody>{A.hhiHigh.slice(0, 80).map((r) => (
            <tr key={r.eik} className="border-b border-rule align-top">
              <td className="py-1.5 pr-3"><Link href={`${buyerUrl(r.eik)}#koncentraciya`}>{r.name}</Link>{r.muni && <span className="block text-xs text-muted">{r.muni}, {r.oblast}</span>}</td>
              <td className={`${th} font-semibold`}>{r.hhi.toLocaleString("bg-BG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td className="px-2">{/^\d{9,13}$/.test(r.top.eik) ? <Link href={firmUrl(r.top.eik)}>{r.top.name}</Link> : r.top.name}</td>
              <td className={th}>{pc(r.top.share)}</td><td className={th}>{r.n}</td><td className={th}>{fmtEur(r.value)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>

      {A.flows && A.flows.length > 0 && (
        <section id="potoci" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
          <SectionTitle right={<a href="/porachki/analiz/csv?t=potoci" className="text-sm">CSV</a>}>Най-големите потоци</SectionTitle>
          <p className="text-[15px] max-w-3xl mb-3">Накъде отиват парите: от кой възложител, за какво (сектор по CPV) и към кой изпълнител. Сбор на всички договори между тях от 2020 г.</p>
          <ul className="divide-y divide-rule border-y border-rule max-w-4xl">{A.flows.slice(0, 50).map((f) => (
            <li key={`${f.b}|${f.d}|${f.s}`} className="py-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[15px]">
              <span><Link href={buyerUrl(f.b)}>{f.bn}</Link> → <span className="text-muted">{CPV_DIV[f.d] ?? (f.d ? `CPV ${f.d}` : "–")}</span> → {/^\d{9,13}$/.test(f.s) ? <Link href={firmUrl(f.s)}>{f.sn}</Link> : f.sn}</span>
              <span className="num"><b>{fmtEur(f.v)}</b> <span className="text-muted text-sm">· {f.n} {f.n === 1 ? "договор" : "договора"}</span></span>
            </li>
          ))}</ul>
        </section>
      )}

      <section className="max-w-3xl text-[15px]">
        <SectionTitle>Сравнение със сектора</SectionTitle>
        <p>На страницата на всеки договор пише колко е голям спрямо другите договори в същия сектор (раздел по CPV): например „по-голям от 97% от договорите за строителство“. Така се вижда кое е необичайно голямо за своя вид.</p>
      </section>
    </Page>
  );
}
