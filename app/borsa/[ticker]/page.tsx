import Link from "next/link";
import { notFound } from "next/navigation";
import { MultiLine } from "@/components/Charts";
import { Page, SectionTitle, Title } from "@/components/ui";
import { bseFin, bseLinks, bseList, bsePrices, ratios, type FinYear } from "@/lib/bse";
import { fmt } from "@/lib/stats";

export async function generateMetadata({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const c = (await bseList())?.companies.find((x) => x.ticker === decodeURIComponent(ticker).toUpperCase());
  return { title: c ? `${c.name} (${c.ticker})` : "Борса" };
}

const eur = (v: number | null | undefined) => (v == null ? "–" : Math.abs(v) >= 1e9 ? `${fmt(v / 1e9, 2)} млрд. €` : Math.abs(v) >= 1e6 ? `${fmt(v / 1e6, 1)} млн. €` : Math.abs(v) >= 1e4 ? `${fmt(v / 1e3, 0)} хил. €` : `${fmt(v, 0)} €`);
// В част от записите в Търговския регистър дейността е с латински букви, които приличат на кирилица (Tьpгobия). Връщаме ги на кирилица.
const LAT: Record<string, string> = { a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у", A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
const cyr = (s: string) => (/[а-яА-Я]/.test(s) ? s.replace(/[abcehkmoptxyABCEHKMOPTXY]/g, (ch) => LAT[ch]) : s);
const bgd = (d: string) => d.split("-").reverse().join(".");
const x = (v: number | null, d = 1) => (v == null ? "–" : `${fmt(v, d)}`);
const pct = (v: number | null) => (v == null ? "–" : `${fmt(v * 100, 1)}%`);

function Stat({ l, v, s }: { l: string; v: string; s?: string }) {
  return <div className="bg-surface rounded-sm p-3"><p className="text-xs text-muted">{l}</p><p className="num text-xl font-semibold leading-tight mt-0.5">{v}</p>{s && <p className="text-xs text-muted mt-0.5">{s}</p>}</div>;
}
function Pending({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] bg-surface rounded-sm p-4 max-w-3xl">{children}</p>;
}

const ROWS: [keyof FinYear, string][] = [
  ["revenue", "Приходи"], ["ebit", "Оперативна печалба (EBIT)"], ["netIncome", "Нетна печалба"],
  ["assets", "Активи"], ["currentAssets", "Текущи активи"], ["cash", "Пари"], ["liabilities", "Пасиви (задължения)"], ["currentLiabilities", "Текущи задължения"],
  ["debt", "Финансов дълг"], ["equity", "Собствен капитал"], ["opCashFlow", "Паричен поток от дейността"], ["capex", "Капиталови разходи"], ["dividends", "Платени дивиденти"],
];

export default async function Stock({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const L = await bseList();
  const c = L?.companies.find((x) => x.ticker === decodeURIComponent(ticker).toUpperCase());
  if (!c) notFound();
  const [P, F, links] = await Promise.all([bsePrices(c.ticker), c.eik ? bseFin(c.eik) : null, bseLinks()]);
  const l = c.eik ? links[c.eik] : undefined;
  const last = P?.points.at(-1) ?? null;
  const first = P?.points[0] ?? null;
  const r = ratios(last?.close ?? null, c.shares, F);
  const years = F ? Object.keys(F.years).sort().slice(-5) : [];
  const siblings = L!.companies.filter((x) => x.eik && x.eik === c.eik && x.isin !== c.isin);

  return (
    <Page>
      <Title small back={{ href: "/borsa", label: "Борса" }} kicker={`${c.ticker} · ${c.isin} · ${c.segment}`}
        lead={l?.tr?.activity ? cyr(l.tr.activity.charAt(0) + l.tr.activity.slice(1).toLowerCase().slice(0, 220)) : undefined}>
        {c.name}
      </Title>

      {/* Цена и графика */}
      <section id="cena" className="mb-10 scroll-mt-32">
        {last ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 mb-3">
              <span className="display num text-[2.6rem] leading-none">{fmt(last.close, 3)} {c.currency === "EUR" ? "€" : c.currency}</span>
              {first && <span className={`num font-semibold ${last.close >= first.close ? "text-[#2f7d57]" : "text-red"}`}>{last.close >= first.close ? "+" : "−"}{fmt(Math.abs((last.close / first.close - 1) * 100), 1)}% за периода</span>}
              <span className="text-sm text-muted">към {bgd(last.d)}{P!.delayMin ? `, ${P!.delayMin} мин. закъснение` : ""}</span>
            </div>
            <div className="ring-1 ring-rule rounded-sm p-3 bg-white"><MultiLine data={P!.points.map((p) => ({ series: c.ticker, x: p.d, value: p.close }))} unit=" €" /></div>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mt-3">
              <Stat l={`Отваряне / мин. / макс. на ${last.d.split("-").reverse().join(".")}`} v={`${fmt(last.open ?? last.close, 3)}`} s={`${fmt(last.low ?? last.close, 3)} – ${fmt(last.high ?? last.close, 3)} €`} />
              <Stat l="Оборот за деня" v={eur(last.turnover)} s={`${fmt(last.vol ?? 0, 0)} акции в ${last.trades ?? "–"} сделки`} />
              <Stat l="Мин. – макс. за периода" v={`${fmt(Math.min(...P!.points.map((p) => p.low ?? p.close)), 3)} – ${fmt(Math.max(...P!.points.map((p) => p.high ?? p.close)), 3)}`} s={`от ${first!.d.split("-").reverse().join(".")}`} />
              <Stat l="Дни със сделки" v={fmt(P!.points.length, 0)} s={`оборот ${eur(P!.points.reduce((a, p) => a + (p.turnover ?? 0), 0))}`} />
            </div>
            <p className="text-xs text-muted mt-1">Източник: {P!.source}. Цена от последната сделка за деня. Дни без сделки липсват.</p>
          </>
        ) : (
          <Pending>От 30.10.2026 г. насам няма сделки с тази акция на борсата, затова няма цена. Ще се появи след първата сделка.</Pending>
        )}
      </section>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-10">
        <Stat l="Пазарна капитализация" v={eur(r.cap)} s={r.cap == null ? "нужна е цена" : undefined} />
        <Stat l="Брой акции" v={c.shares ? fmt(c.shares, 0) : "–"} s={c.nominal ? `номинал ${fmt(c.nominal, 2)} ${c.nominalCurrency ?? ""}` : undefined} />
        <Stat l="На борсата от" v={c.since ?? "–"} s={c.segment} />
        <Stat l="ЕИК" v={c.eik ?? "–"} s={l?.tr?.town ?? undefined} />
      </div>

      {/* Съотношения */}
      <section id="saotnosheniya" className="mb-12 scroll-mt-32">
        <SectionTitle>Финансови съотношения{r.year ? `, ${r.year} г.` : ""}</SectionTitle>
        {F || last ? (
          <>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              <Stat l="Цена / печалба (P/E)" v={x(r.pe)} />
              <Stat l="Цена / балансова стойност (P/B)" v={x(r.pb, 2)} />
              <Stat l="Цена / приходи (P/S)" v={x(r.ps, 2)} />
              <Stat l="EV / EBIT" v={x(r.evEbit)} />
              <Stat l="Възвръщаемост на капитала (ROE)" v={pct(r.roe)} />
              <Stat l="Възвръщаемост на активите (ROA)" v={pct(r.roa)} />
              <Stat l="Нетен марж" v={pct(r.margin)} />
              <Stat l="Дълг / капитал" v={x(r.de, 2)} />
              <Stat l="Текуща ликвидност" v={x(r.current, 2)} />
              <Stat l="Доходност от свободен паричен поток" v={pct(r.fcfYield)} />
              <Stat l="Дивидентна доходност" v={pct(r.divYield)} />
              <Stat l="Пиотроски F-score" v={r.fscore == null ? "–" : `${r.fscore} / 9`} s="9 = най-здрав баланс" />
            </div>
            {r.graham != null && last && <p className="text-[15px] mt-3">Числото на Греъм (√22,5 × печалба на акция × балансова стойност на акция) е <b className="num">{fmt(r.graham, 3)} €</b> при цена <b className="num">{fmt(last.close, 3)} €</b>. Това е груба мярка за горна граница на „разумна“ цена при стойностно инвестиране, не препоръка.</p>}
          </>
        ) : (
          <Pending>Тук ще са <b>P/E, P/B, P/S, EV/EBIT, ROE, ROA, марж, дълг/капитал, ликвидност, доходност от паричен поток и дивидент, F-score на Пиотроски и числото на Греъм</b>. Изчисленията са готови. Нужни са цената и годишният отчет на дружеството.</Pending>
        )}
      </section>

      {/* Отчети */}
      <section id="otcheti" className="mb-12 scroll-mt-32">
        <SectionTitle>Счетоводни отчети</SectionTitle>
        {F && years.length ? (
          <div className="overflow-x-auto">
            <table data-nostack className="w-full text-[15px] border-collapse num">
              <thead><tr className="border-b border-rule text-left"><th className="py-1 pr-3">{F.consolidated ? "Консолидиран" : "Индивидуален"}</th>{years.map((y) => <th key={y} className="py-1 px-2 text-right">{y}</th>)}</tr></thead>
              <tbody>{ROWS.filter(([k]) => years.some((y) => F.years[y][k] != null)).map(([k, label]) => (
                <tr key={k} className="border-b border-rule"><td className="py-1 pr-3">{label}</td>{years.map((y) => <td key={y} className="py-1 px-2 text-right">{eur(F.years[y][k])}</td>)}</tr>
              ))}</tbody>
            </table>
            <p className="text-xs text-muted mt-1">Източник: {F.source}.</p>
          </div>
        ) : (
          <Pending><b>Баланс, отчет за доходите и паричен поток</b> по години ще са тук. Публичните дружества подават годишните си отчети към Комисията за финансов надзор в машинночетим формат (ESEF). Търсим законен достъп до тях.</Pending>
        )}
      </section>

      {/* Какво знаем ние */}
      <section id="vrazki" className="mb-12 scroll-mt-32">
        <SectionTitle>Връзки с държавата</SectionTitle>
        <ul className="space-y-2 text-[15px] max-w-3xl">
          <li>{l?.proc ? <>Изпълнител по <b className="num">{l.proc.contracts}</b> договора за обществени поръчки на стойност <b className="num">{eur(l.proc.value)}</b> (при рамковите — горната граница). {c.eik && <Link href={`/porachki/firma/${c.eik}`}>Договорите →</Link>}</> : "Няма спечелени обществени поръчки в нашата база."}</li>
          <li>{l?.state ? <>Има държавно или общинско участие ({l.state.kind}{l.state.principal ? `, принципал: ${l.state.principal}` : ""}). <a href={l.state.url} target="_blank" rel="noreferrer">АППК →</a></> : "Не е в регистъра на публичните предприятия (АППК)."}</li>
          <li>{l?.tr ? <>В Търговския регистър: {l.tr.managers} души в управлението{l.tr.capital ? `, капитал ${l.tr.capital}` : ""}. {c.eik && <Link href={`/porachki/firma/${c.eik}#registar`}>Собственици и управители →</Link>}</> : "Данните от Търговския регистър се изтеглят."}</li>
          {siblings.length > 0 && <li>Други емисии на дружеството: {siblings.map((s, i) => <span key={s.isin}>{i > 0 && ", "}<Link href={`/borsa/${s.ticker}`}>{s.ticker}</Link></span>)}.</li>}
        </ul>
      </section>

      <p className="text-xs text-muted">Информацията не е инвестиционен съвет. Източници: {L!.source}; ЕИК — {L!.eikSource}; поръчки — ЦАИС ЕОП; участие на държавата — АППК; Търговски регистър — Агенция по вписванията.</p>
    </Page>
  );
}
