import Link from "next/link";
import { notFound } from "next/navigation";
import { MultiLine } from "@/components/Charts";
import { Page, SectionTitle, Title } from "@/components/ui";
import { bseBook, bseFin, bseLinks, bseList, bseMarket, bsePrices, bseToday, fullStats, okEmployees, perf, ratios, type FinYear } from "@/lib/bse";
import { fmt } from "@/lib/stats";
import { trFor } from "@/lib/tr";
import { data } from "@/lib/data";
import { Suspense } from "react";
import { MpMentions } from "@/components/MpMentions";

export async function generateMetadata({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const c = (await bseList())?.companies.find((x) => x.ticker === decodeURIComponent(ticker).toUpperCase());
  return { title: c ? `${c.name} (${c.ticker}) — цена, отчети, съотношения` : "Борса" };
}

const eur = (v: number | null | undefined) => (v == null ? "–" : Math.abs(v) >= 1e9 ? `${fmt(v / 1e9, 2)} млрд. €` : Math.abs(v) >= 1e6 ? `${fmt(v / 1e6, 1)} млн. €` : Math.abs(v) >= 1e4 ? `${fmt(v / 1e3, 0)} хил. €` : `${fmt(v, 0)} €`);
const mln = (v: number | null | undefined) => (v == null ? "–" : fmt(v / 1e6, Math.abs(v) >= 1e8 ? 0 : 1));
// В част от записите в Търговския регистър дейността е с латински букви, които приличат на кирилица (Tьpгobия). Връщаме ги на кирилица.
const LAT: Record<string, string> = { a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у", A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
const cyr = (s: string) => (/[а-яА-Я]/.test(s) ? s.replace(/[abcehkmoptxyABCEHKMOPTXY]/g, (ch) => LAT[ch]) : s);
const bgd = (d: string) => d.split("-").reverse().join(".");
const x = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : `${fmt(v, d)}`);
const pct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : `${v > 0 ? "+" : ""}${fmt(v * 100, d)}%`);
const pctPlain = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "–" : `${fmt(v * 100, 1)}%`);
const div = (a?: number | null, b?: number | null) => (a == null || b == null || b === 0 ? null : a / b);
const tone = (v: number | null | undefined) => (v == null ? "" : v >= 0 ? "text-[#2f7d57]" : "text-red");

function Stat({ l, v, s }: { l: string; v: string; s?: string }) {
  return <div className="bg-surface rounded-sm p-3"><p className="text-xs text-muted">{l}</p><p className="num text-xl font-semibold leading-tight mt-0.5">{v}</p>{s && <p className="text-xs text-muted mt-0.5">{s}</p>}</div>;
}
function Pending({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] bg-surface rounded-sm p-4 max-w-3xl">{children}</p>;
}

type Row = { label: string; get: (y: FinYear, p?: FinYear) => number | null | undefined; kind?: "money" | "pct" | "ratio" | "eps"; strong?: boolean; sub?: boolean };
const g = (k: keyof FinYear) => (y: FinYear) => y[k];
const growth = (k: keyof FinYear) => (y: FinYear, p?: FinYear) => (p && p[k] && y[k] != null ? (y[k] as number) / Math.abs(p[k] as number) - (p[k]! < 0 ? -1 : 1) : null);
const INCOME: Row[] = [
  { label: "Приходи", get: g("revenue"), strong: true },
  { label: "ръст", get: growth("revenue"), kind: "pct", sub: true },
  { label: "  в т.ч. лихвени приходи", get: g("interestIncome"), sub: true },
  { label: "  в т.ч. такси и комисиони", get: g("feeIncome"), sub: true },
  { label: "Себестойност на продажбите", get: (y: FinYear) => (y.costOfSales != null && y.revenue != null && Math.abs(y.costOfSales) < Math.abs(y.revenue) * 0.01 ? null : y.costOfSales ?? null) },
  { label: "Брутна печалба", get: g("grossProfit") },
  { label: "Оперативна печалба (EBIT)", get: g("ebit"), strong: true },
  { label: "Амортизации", get: g("depreciation") },
  { label: "EBITDA", get: (y) => (y.ebit != null && y.depreciation != null ? y.ebit + Math.abs(y.depreciation) : null) },
  { label: "Финансови разходи", get: g("financeCosts") },
  { label: "Печалба преди данъци", get: g("pretax") },
  { label: "Данък върху печалбата", get: g("tax") },
  { label: "Нетна печалба", get: g("netIncome"), strong: true },
  { label: "ръст", get: growth("netIncome"), kind: "pct", sub: true },
  { label: "  за акционерите на дружеството-майка", get: g("netIncomeParent"), sub: true },
  { label: "Печалба на акция (€)", get: g("eps"), kind: "eps" },
];
const BALANCE: Row[] = [
  { label: "Пари и парични еквиваленти", get: g("cash") },
  { label: "Вземания от клиенти", get: g("receivables") },
  { label: "Материални запаси", get: g("inventories") },
  { label: "Кредити на клиенти", get: g("loansToCustomers") },
  { label: "Текущи активи", get: (y: FinYear) => (y.currentAssets != null && y.assets && y.currentAssets < 0.05 * y.assets ? null : y.currentAssets ?? null) },
  { label: "Имоти, машини и съоръжения", get: g("ppe") },
  { label: "Инвестиционни имоти", get: g("investmentProperty") },
  { label: "Нематериални активи", get: g("intangibles") },
  { label: "Репутация", get: g("goodwill") },
  { label: "Нетекущи активи", get: g("noncurrentAssets") },
  { label: "Общо активи", get: g("assets"), strong: true },
  { label: "Задължения към доставчици", get: g("payables") },
  { label: "Депозити от клиенти", get: g("deposits") },
  { label: "Текущи задължения", get: (y: FinYear) => (y.currentLiabilities != null && y.liabilities && y.currentLiabilities < 0.02 * y.liabilities ? null : y.currentLiabilities ?? null) },
  { label: "Финансов дълг (заеми)", get: g("debt") },
  { label: "Задължения по лизинг", get: g("leases") },
  { label: "Нетекущи задължения", get: g("noncurrentLiabilities") },
  { label: "Общо задължения", get: g("liabilities"), strong: true },
  { label: "Основен капитал", get: g("issuedCapital") },
  { label: "Неразпределена печалба", get: g("retained") },
  { label: "Собствен капитал", get: g("equity"), strong: true },
  { label: "  на акционерите на дружеството-майка", get: g("equityParent"), sub: true },
  { label: "Нетни пари (пари − дълг)", get: (y) => (y.cash != null && y.debt != null ? y.cash - y.debt : null) },
];
const CASH: Row[] = [
  { label: "Паричен поток от дейността", get: g("opCashFlow"), strong: true },
  { label: "Капиталови разходи", get: g("capex") },
  { label: "Свободен паричен поток", get: (y) => (y.opCashFlow != null && y.capex != null ? y.opCashFlow - Math.abs(y.capex) : null), strong: true },
  { label: "Паричен поток от инвестиции", get: g("investCashFlow") },
  { label: "Паричен поток от финансиране", get: g("finCashFlow") },
  { label: "Платени дивиденти", get: g("dividends") },
];
const MARGINS: Row[] = [
  { label: "Брутен марж", get: (y) => div(y.grossProfit, y.revenue), kind: "pct" },
  { label: "Оперативен марж", get: (y) => div(y.ebit, y.revenue), kind: "pct" },
  { label: "Нетен марж", get: (y) => div(y.netIncome, y.revenue), kind: "pct" },
  { label: "Марж на свободния паричен поток", get: (y) => (y.opCashFlow != null && y.capex != null ? div(y.opCashFlow - Math.abs(y.capex), y.revenue) : null), kind: "pct" },
  { label: "Възвръщаемост на капитала (ROE)", get: (y) => div(y.netIncome, y.equity), kind: "pct" },
  { label: "Възвръщаемост на активите (ROA)", get: (y) => div(y.netIncome, y.assets), kind: "pct" },
  { label: "Дълг / собствен капитал", get: (y) => div(y.debt, y.equity), kind: "ratio" },
  { label: "Задължения / активи", get: (y) => div(y.liabilities, y.assets), kind: "pct" },
  { label: "Текуща ликвидност", get: (y) => (y.currentAssets != null && y.assets && y.currentAssets < 0.05 * y.assets ? null : div(y.currentAssets, y.currentLiabilities)), kind: "ratio" },
  { label: "Кредити / депозити", get: (y) => div(y.loansToCustomers, y.deposits), kind: "pct" },
];

function FinTable({ title, rows, F, years }: { title: string; rows: Row[]; F: Record<string, FinYear>; years: string[] }) {
  const shown = rows.filter((r) => years.some((y, i) => { const v = r.get(F[y], F[years[i - 1]] ?? F[String(Number(y) - 1)]); return v != null && Number.isFinite(v); }));
  if (!shown.length) return null;
  const money = rows.some((r) => !r.kind || r.kind === "money");
  return (
    <div className="mb-6">
      <h3 className="font-semibold mb-1">{title}{money && <span className="text-xs text-muted font-normal"> · млн. €</span>}</h3>
      <div className="overflow-x-auto">
        <table data-nostack className="w-full text-[14px] border-collapse num min-w-[480px]">
          <thead><tr className="border-b border-rule text-left"><th className="py-1 pr-3 font-normal text-muted">Година</th>{[...years].reverse().map((y) => <th key={y} className="py-1 px-2 text-right">{y}</th>)}</tr></thead>
          <tbody>{shown.map((r, i) => (
            <tr key={i} className={`border-b border-rule ${r.strong ? "font-semibold" : ""} ${r.sub ? "text-muted text-[13px]" : ""}`}>
              <td className="py-1 pr-3 whitespace-pre">{r.label}</td>
              {[...years].reverse().map((y) => { const v = r.get(F[y], F[String(Number(y) - 1)]); return <td key={y} className={`py-1 px-2 text-right ${r.kind === "pct" && r.sub ? tone(v) : ""}`}>{r.kind === "pct" ? (r.sub ? pct(v) : pctPlain(v)) : r.kind === "ratio" ? x(v, 2) : r.kind === "eps" ? x(v, 3) : mln(v)}</td>; })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

export default async function Stock({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const L = await bseList();
  const c = L?.companies.find((x) => x.ticker === decodeURIComponent(ticker).toUpperCase());
  if (!c) notFound();
  const sites = await data<Record<string, string[]>>("bse/ir-sites.json");
  const news = await data<{ items: Record<string, { title: string; url: string; date: string; outlet: string }[]> }>("bse/news.json");
  const [P, F, links, tr, T, B, M] = await Promise.all([bsePrices(c.ticker), c.eik ? bseFin(c.eik) : null, bseLinks(), c.eik ? trFor(c.eik).catch(() => null) : null, bseToday(), bseBook(), bseMarket()]);
  const book = B?.book[c.isin];
  const l = c.eik ? links[c.eik] : undefined;
  const pts = P?.points ?? [];
  const last = pts.at(-1) ?? null;
  const pf = perf(pts);
  const r = ratios(last?.close ?? null, c.shares, F);
  // Годините само с основни данни (без тези, за които имаме само сравнителни цифри за 1–2 реда)
  const years = F ? Object.keys(F.years).sort().filter((y) => F.years[y].assets != null || F.years[y].revenue != null || F.years[y].netIncome != null).slice(-6) : [];
  // Печалба на акция: отчетената, ако е правдоподобна; иначе нетна печалба / брой акции
  if (F && c.shares) for (const y of years) {
    const v = F.years[y], calc = (v.netIncomeParent ?? v.netIncome) != null ? (v.netIncomeParent ?? v.netIncome)! / c.shares : null;
    if (calc != null && (v.eps == null || Math.abs(v.eps - calc) > Math.max(0.5 * Math.abs(calc), 0.01))) v.eps = Math.round(calc * 10000) / 10000;
  }
  const ly = years.length ? F!.years[years.at(-1)!] : null;
  const siblings = L!.companies.filter((x) => x.eik && x.eik === c.eik && x.isin !== c.isin);
  // При банките парите са на вложителите: EV и свободният паричен поток нямат смисъл.
  // Финансови групи (холдинг с банка/застраховател): баланс без смислено деление на текущи/нетекущи — същото третиране.
  const isBank = ly?.deposits != null || /\bбанка\b/i.test(c.name) || (ly?.assets != null && ly.liabilities != null && ly.liabilities / ly.assets > 0.75 && (ly.currentAssets ?? 0) < 0.1 * ly.assets);
  const ev = !isBank && r.cap != null && ly && ly.debt != null ? r.cap + ly.debt - (ly.cash ?? 0) : null;
  const dayChg = pf?.prev && last ? last.close / pf.prev.close - 1 : null;
  // SOFIX за същия период (седмични стойности): от най-близката седмица до първата сделка до последната
  const sofix = (() => {
    const s = M?.indices?.SOFIX; if (!s?.length || !pts.length) return null;
    const at = (d: string) => { let v: number | null = null; for (const [x, y] of s) if (x <= d) v = y; return v ?? s[0][1]; };
    const a0 = at(pts[0].d), a1 = at(pts.at(-1)!.d);
    return a0 && a1 ? a1 / a0 - 1 : null;
  })();
  // Място на пазара по капитализация сред акциите с цена
  const rank = T?.rows ? (() => {
    const caps = T.rows.map((row) => { const cc = L!.companies.find((z) => z.ticker === row.ticker); return cc?.shares ? row.close * cc.shares : null; }).filter((v): v is number => v != null).sort((a, b) => b - a);
    return r.cap != null ? { n: caps.filter((v) => v > r.cap!).length + 1, of: caps.length } : null;
  })() : null;
  const okName = (p: { name: string }) => p.name.length < 70 && !/заличен|начин|мандат|:/i.test(p.name);
  const people = tr ? [...tr.managers.map((p) => ({ ...p, role: "управител / изп. директор" })), ...tr.board.map((p) => ({ ...p, role: "съвет" })), ...tr.procurator.map((p) => ({ ...p, role: "прокурист" }))].filter(okName) : [];
  const owners = tr ? [...tr.owner, ...tr.partners, ...tr.ubo].filter(okName).filter((p, i, a) => a.findIndex((q) => q.name === p.name) === i) : [];

  const shortName = c.name.replace(/[„“"”]/g, "").replace(/\s+(ЕАД|АДСИЦ|АД|ЕООД|ООД|Холдинг АД)\s*$/i, "").trim();
  const st = fullStats(pts, c.shares, F, isBank);
  const nav = [["obzor", "Обзор"], ["finansi", "Финанси"], ["saotnosheniya", "Съотношения"], ["statistika", "Статистика"], ["novini", "Новини"], ["profil", "Профил"], ["vrazki", "Връзки с държавата"]];

  return (
    <Page>
      <Title small back={{ href: "/borsa", label: "Борса" }} kicker={`${c.ticker} · ${c.isin} · ${c.segment}`}
        lead={(() => { const a = (tr?.activity ?? l?.tr?.activity) as string | undefined; if (!a) return undefined; const t = cyr(a.charAt(0) + a.slice(1).toLowerCase()); if (t.length <= 220) return t; const cut = t.slice(0, 220); return cut.slice(0, Math.max(cut.lastIndexOf(" "), 120)).replace(/[,;:\s]+$/, "") + "…"; })()}>
        {c.name}
      </Title>

      <nav className="flex gap-1 overflow-x-auto mb-6 -mx-1 text-[15px]">
        {nav.map(([id, t]) => <a key={id} href={`#${id}`} className="px-3 py-1.5 rounded-sm bg-surface whitespace-nowrap no-underline">{t}</a>)}
      </nav>

      {/* Цена и графика */}
      <section id="obzor" className="mb-10 scroll-mt-32">
        {last ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-3">
              <span className="display num text-[2.6rem] leading-none">{fmt(last.close, 3)} {c.currency === "EUR" ? "€" : c.currency}</span>
              {dayChg != null && <span className={`num font-semibold ${tone(dayChg)}`}>{pct(dayChg, 2)} за деня</span>}
              <span className="text-sm text-muted">последна сделка на {bgd(last.d)}{P!.delayMin ? `, ${P!.delayMin} мин. закъснение` : ""}</span>
            </div>
            <div className="ring-1 ring-rule rounded-sm p-3 bg-white"><MultiLine data={pts.map((p) => ({ series: c.ticker, x: p.d, value: p.close }))} unit=" €" /></div>
            <div className="grid gap-2 grid-cols-4 mt-3 text-center">
              {([["1 седмица", pf?.w1], ["1 месец", pf?.m1], [`от ${bgd(pts[0].d)}`, pf?.all], ["SOFIX за същото време", sofix]] as [string, number | null][]).map(([t, v]) => (
                <div key={t} className="bg-surface rounded-sm py-2"><p className="text-xs text-muted">{t}</p><p className={`num font-semibold ${tone(v)}`}>{pct(v)}</p></div>
              ))}
            </div>
          </>
        ) : (
          <Pending>От 30.10.2026 г. насам няма сделки с тази акция на борсата, затова няма цена. Ще се появи след първата сделка.</Pending>
        )}

        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mt-4">
          <Stat l="Пазарна капитализация" v={eur(r.cap)} s={rank ? `${rank.n}-а по размер от ${rank.of} акции със сделки днес` : r.cap == null ? "нужна е цена" : undefined} />
          {isBank ? <Stat l="Кредити / депозити" v={pctPlain(div(ly?.loansToCustomers, ly?.deposits))} s={ly?.deposits != null ? `депозити ${eur(ly.deposits)}` : undefined} /> : <Stat l="Стойност на предприятието (EV)" v={eur(ev)} s="капитализация + дълг − пари" />}
          <Stat l={`Приходи${r.year ? ` ${r.year}` : ""}`} v={eur(ly?.revenue)} />
          <Stat l={`Нетна печалба${r.year ? ` ${r.year}` : ""}`} v={eur(ly?.netIncome)} />
          <Stat l="Печалба на акция" v={ly?.eps != null ? `${fmt(ly.eps, 3)} €` : r.cap != null && ly?.netIncome != null && c.shares ? `${fmt(ly.netIncome / c.shares, 3)} €` : "–"} />
          <Stat l="Цена / печалба (P/E)" v={x(r.pe)} />
          <Stat l="Цена / балансова стойност (P/B)" v={x(r.pb, 2)} />
          <Stat l="Дивидентна доходност" v={pctPlain(r.divYield)} s={ly?.dividends != null && Math.abs(ly.dividends) >= 1e4 ? `изплатени ${eur(Math.abs(ly.dividends))}` : undefined} />
          <Stat l="Мин. – макс. за периода" v={pf ? `${fmt(pf.lo, 3)} – ${fmt(pf.hi, 3)}` : "–"} s={pts.length ? `от ${bgd(pts[0].d)}` : undefined} />
          <Stat l="Среден дневен оборот" v={pf ? eur(pf.avgTurnover) : "–"} s={pf ? `последните ${Math.min(20, pf.days)} дни със сделки, ${fmt(pf.avgTrades, 1)} сделки/ден` : undefined} />
          <Stat l="Волатилност (годишна)" v={pf?.vol != null ? pctPlain(pf.vol) : "–"} s="от дневните промени в цената" />
          <Stat l="Брой акции" v={c.shares ? fmt(c.shares, 0) : "–"} s={c.nominal ? `номинал ${fmt(c.nominal, 2)} ${c.nominalCurrency ?? ""}` : undefined} />
        </div>
        {pts.length > 1 && (
          <details className="mt-4 max-w-3xl">
            <summary className="cursor-pointer font-semibold">История на цената по дни ({pts.length} дни със сделки)</summary>
            <div className="overflow-x-auto mt-2">
              <table data-nostack className="w-full text-[14px] border-collapse num min-w-[560px]">
                <thead><tr className="border-b border-rule text-xs text-muted text-right"><th className="py-1 text-left font-normal">Дата</th><th className="py-1 px-2 font-normal">Отваряне</th><th className="py-1 px-2 font-normal">Макс.</th><th className="py-1 px-2 font-normal">Мин.</th><th className="py-1 px-2 font-normal">Затваряне</th><th className="py-1 px-2 font-normal">Промяна</th><th className="py-1 px-2 font-normal">Акции</th><th className="py-1 px-2 font-normal">Оборот</th></tr></thead>
                <tbody>{[...pts].reverse().map((p, i, a) => { const pr = a[i + 1]; const ch = pr ? p.close / pr.close - 1 : null; return (
                  <tr key={p.d} className="border-b border-rule text-right"><td className="py-1 text-left">{bgd(p.d)}</td><td className="py-1 px-2">{fmt(p.open ?? p.close, 3)}</td><td className="py-1 px-2">{fmt(p.high ?? p.close, 3)}</td><td className="py-1 px-2">{fmt(p.low ?? p.close, 3)}</td><td className="py-1 px-2 font-semibold">{fmt(p.close, 3)}</td><td className={`py-1 px-2 ${tone(ch)}`}>{pct(ch)}</td><td className="py-1 px-2">{p.vol != null ? fmt(p.vol, 0) : "–"}</td><td className="py-1 px-2">{eur(p.turnover)}</td></tr>
                ); })}</tbody>
              </table>
            </div>
          </details>
        )}
        {book && book.lv.length > 0 && (
          <div className="mt-4 max-w-xl">
            <h3 className="font-semibold mb-1">Книга на поръчките към {new Date(B!.updated).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} ч. <span className="text-xs text-muted font-normal">(15 мин. закъснение)</span></h3>
            <table data-nostack className="w-full text-[13px] sm:text-[14px] border-collapse num">
              <thead><tr className="border-b border-rule text-xs text-muted"><th className="py-1 text-right font-normal">Бр.</th><th className="py-1 text-right font-normal">Кол.</th><th className="py-1 px-2 text-right font-normal text-[#2f7d57]">Купува, €</th><th className="py-1 px-2 text-left font-normal text-red">Продава, €</th><th className="py-1 text-left font-normal">Кол.</th><th className="py-1 text-left font-normal">Бр.</th></tr></thead>
              <tbody>{book.lv.map((v, i) => (
                <tr key={i} className="border-b border-rule"><td className="py-1 text-right">{v[0] ?? ""}</td><td className="py-1 text-right">{v[1] != null ? fmt(v[1], 0) : ""}</td><td className="py-1 px-1 sm:px-2 text-right font-semibold text-[#2f7d57]">{v[2] != null ? fmt(v[2], 3) : "–"}</td><td className="py-1 px-1 sm:px-2 text-left font-semibold text-red">{v[3] != null ? fmt(v[3], 3) : "–"}</td><td className="py-1 text-left">{v[4] != null ? fmt(v[4], 0) : ""}</td><td className="py-1 text-left">{v[5] ?? ""}</td></tr>
              ))}</tbody>
            </table>
            {book.lv[0][2] != null && book.lv[0][3] != null && <p className="text-xs text-muted mt-1">Разлика между купува и продава (спред): {fmt(((book.lv[0][3]! - book.lv[0][2]!) / ((book.lv[0][3]! + book.lv[0][2]!) / 2)) * 100, 2)}%. Колкото е по-малка, толкова по-лесно се купува и продава акцията. „Бр.“ — брой поръчки, „Кол.“ — брой акции.</p>}
          </div>
        )}
        {last && <p className="text-xs text-muted mt-1">Цена: {P!.source}. Последна сделка за деня; дни без сделки липсват. Отваряне / мин. / макс. на {bgd(last.d)}: {fmt(last.open ?? last.close, 3)} / {fmt(last.low ?? last.close, 3)} / {fmt(last.high ?? last.close, 3)} €; оборот {eur(last.turnover)} в {last.trades ?? "–"} сделки.</p>}
      </section>

      {/* Отчети */}
      {years.length > 1 && ly && (() => {
        const y0 = F!.years[years.at(-2)!], yr = years.at(-1)!, ch = (a?: number, b?: number) => (a != null && b != null && b > 0 ? a / b - 1 : null);
        const rc = ch(ly.revenue, y0.revenue), nc = ch(ly.netIncome, y0.netIncome);
        return <p className="text-[15px] max-w-3xl mb-8"><b>Финансово представяне.</b> През {yr} г. {ly.revenue != null ? <>приходите{F!.consolidated ? " на групата" : ""} са <b className="num">{eur(ly.revenue)}</b>{rc != null ? <> ({rc >= 0 ? "ръст" : "спад"} <span className="num">{pctPlain(Math.abs(rc))}</span> спрямо {years.at(-2)} г.)</> : ""}, а </> : ""}нетната печалба е <b className="num">{eur(ly.netIncome)}</b>{nc != null ? <> ({nc >= 0 ? "ръст" : "спад"} <span className="num">{pctPlain(Math.abs(nc))}</span>)</> : ""}.</p>;
      })()}
      <section id="finansi" className="mb-12 scroll-mt-32">
        <SectionTitle>Финанси</SectionTitle>
        {F && years.length ? (
          <>
            <p className="text-[15px] text-muted mb-3">{F.consolidated ? "Консолидирани отчети (групата)" : "Самостоятелни отчети на дружеството"}, годишни, одитирани. Суми в милиони евро; до 2025 г. превърнати от лева по 1,95583.</p>
            <FinTable title="Отчет за доходите" rows={INCOME} F={F.years} years={years} />
            <FinTable title="Баланс" rows={BALANCE} F={F.years} years={years} />
            <FinTable title="Паричен поток" rows={isBank ? CASH.filter((r) => !/Свободен/.test(r.label)) : CASH} F={F.years} years={years} />
            <FinTable title="Маржове, възвръщаемост и задлъжнялост" rows={isBank ? MARGINS.filter((r) => !/паричния поток|ликвидност/.test(r.label)) : MARGINS} F={F.years} years={years} />
            <p className="text-xs text-muted">Източник: {F.source}.{F.files?.length ? <> Файлове: {F.files.map((f, i) => <span key={f.url}>{i > 0 && ", "}<a href={f.url} target="_blank" rel="noreferrer">{f.kind === "con" ? "конс." : "самост."} {f.years.at(-1)}</a></span>)}.</> : null}</p>
          </>
        ) : (
          <Pending><b>Отчет за доходите, баланс и паричен поток</b> по години ще са тук. Вземаме ги от годишните отчети на дружествата в машинночетим формат (ESEF), когато дружеството ги публикува на сайта си. За това дружество още не сме ги намерили. Чакаме и отговор от Комисията за финансов надзор (около 24.12.2026 г.) за всички дружества наведнъж.</Pending>
        )}
      </section>

      {/* Съотношения */}
      <section id="saotnosheniya" className="mb-12 scroll-mt-32">
        <SectionTitle>Оценка при сегашната цена{r.year ? ` и отчета за ${r.year} г.` : ""}</SectionTitle>
        {F && last ? (
          <>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              <Stat l="Цена / печалба (P/E)" v={x(r.pe)} />
              <Stat l="Цена / балансова стойност (P/B)" v={x(r.pb, 2)} />
              <Stat l="Цена / приходи (P/S)" v={x(r.ps, 2)} />
              <Stat l="EV / EBIT" v={x(r.evEbit)} />
              <Stat l="EV / EBITDA" v={x(ev != null && ly?.ebit != null && ly.depreciation != null && ly.ebit + Math.abs(ly.depreciation) > 0 ? ev / (ly.ebit + Math.abs(ly.depreciation)) : null)} />
              <Stat l="Доходност от свободен паричен поток" v={isBank ? "–" : pctPlain(r.fcfYield)} s={isBank ? "не се смята за банки" : undefined} />
              <Stat l="Дивидентна доходност" v={pctPlain(r.divYield)} />
              <Stat l="Изплащане на печалбата" v={pctPlain(ly?.dividends != null && ly.netIncome ? Math.abs(ly.dividends) / ly.netIncome : null)} s="дивидент / нетна печалба" />
              <Stat l="Възвръщаемост на капитала (ROE)" v={pctPlain(r.roe)} />
              <Stat l="Нетен марж" v={pctPlain(r.margin)} />
              <Stat l="Дълг / капитал" v={x(r.de, 2)} />
              <Stat l="Пиотроски F-score" v={r.fscore == null ? "–" : `${r.fscore} / 9`} s="9 = най-здрав баланс" />
            </div>
            {r.graham != null && <p className="text-[15px] mt-3">Числото на Греъм (√22,5 × печалба на акция × балансова стойност на акция) е <b className="num">{fmt(r.graham, 3)} €</b> при цена <b className="num">{fmt(last.close, 3)} €</b>. Това е груба мярка за горна граница на „разумна“ цена при стойностно инвестиране, не препоръка.</p>}
          </>
        ) : (
          <Pending>P/E, P/B, P/S, EV/EBIT, EV/EBITDA, доходност от паричен поток и дивидент, F-score на Пиотроски и числото на Греъм се смятат автоматично, щом има цена и годишен отчет.</Pending>
        )}
      </section>

      {/* Статистика (като Statistics при посредниците) */}
      <section id="statistika" className="mb-12 scroll-mt-32">
        <SectionTitle>Статистика{st.year ? ` (отчет за ${st.year} г., цена от ${last ? bgd(last.d) : "–"})` : ""}</SectionTitle>
        <div className="grid gap-x-8 gap-y-6 md:grid-cols-2 max-w-5xl">
          {st.groups.map((gr) => {
            const rows = gr.rows.filter((row) => row[1] != null || row[2] === "s");
            if (!rows.length) return null;
            return (
              <div key={gr.t}>
                <h3 className="font-semibold mb-1">{gr.t}</h3>
                {gr.note && <p className="text-xs text-muted mb-1">{gr.note}</p>}
                <table data-nostack className="w-full text-[14px] border-collapse num">
                  <tbody>{rows.map(([lab, v, kind, hint]) => (
                    <tr key={lab} className="border-b border-rule align-top">
                      <td className="py-1.5 pr-3">{lab}{hint && kind !== "s" && <span className="block text-xs text-muted">{hint}</span>}</td>
                      <td className="py-1.5 text-right whitespace-nowrap font-semibold">{kind === "s" ? hint ?? "–" : kind === "x" ? x(v, 2) : kind === "p" ? pctPlain(v) : kind === "e" ? (Math.abs(v!) < 1000 ? `${fmt(v!, Math.abs(v!) < 10 ? 3 : 2)} €` : eur(v)) : fmt(v!, v! < 10 ? 2 : 0)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted mt-3">Смятаме от последния годишен отчет и цената на БФБ. Липсващ ред = няма данни в отчета{isBank ? "; при банките EV, ликвидност и маржове не се смятат по този начин" : ""}. Историята на цените е от 30.10.2026 насам — по-дългите показатели (200-дневна средна, бета) ще се появят с натрупването.</p>
      </section>

      {/* Новини */}
      <section id="novini" className="mb-12 scroll-mt-32">
        <SectionTitle>Новини</SectionTitle>
        <p className="text-sm text-muted mb-2 max-w-3xl">Последните статии с точното име „{shortName}“ в БТА, БНР, БНТ, „Капитал“, „Дневник“, Mediapool и др. и други икономически медии (през Google News, обновява се всеки ден). Споменаването не е оценка на дружеството.</p>
        {(() => {
          const items = c.eik ? news?.items[c.eik] : undefined;
          if (!items?.length) return <Suspense fallback={<p className="text-sm text-muted">Зареждаме…</p>}><MpMentions name={shortName} /></Suspense>;
          return <ul className="divide-y divide-rule border-y border-rule text-[15px] max-w-4xl">{items.map((n) => (
            <li key={n.url} className="py-2 grid sm:grid-cols-[6.5rem_1fr] gap-x-3"><span className="text-sm text-muted num">{bgd(n.date)}</span><span><a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>{n.outlet && <span className="text-sm text-muted"> · {n.outlet}</span>}</span></li>
          ))}</ul>;
        })()}
      </section>

      {/* Профил */}
      <section id="profil" className="mb-12 scroll-mt-32">
        <SectionTitle>Профил</SectionTitle>
        {tr?.activity && (() => {
          // Предметът на дейност е вписан с главни букви и понякога с латински букви, които приличат на кирилски.
          const L: Record<string, string> = { A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
          let t = String(tr.activity); for (let k = 0; k < 20; k++) { const n2 = t.replace(/[ABCEHKMOPTXY](?=[А-ЯЁ])|(?<=[А-ЯЁ])[ABCEHKMOPTXY]/g, (ch) => L[ch] ?? ch); if (n2 === t) break; t = n2; }
          if ((t.match(/[А-ЯЁ]/g) ?? []).length > (t.match(/[A-Z]/g) ?? []).length * 3) t = t.replace(/(?<![A-Z])[ABCEHKMOPTXY]+(?![A-Z])/g, (w) => w.split("").map((ch) => L[ch] ?? ch).join(""));
          t = t.toLowerCase().replace(/\s+/g, " ").trim();
          return <p className="text-[15px] max-w-3xl mb-4"><b>Предмет на дейност</b> (Търговски регистър): {t.charAt(0).toUpperCase() + t.slice(1)}{/[.]$/.test(t) ? "" : "."}</p>;
        })()}
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 text-[15px] max-w-4xl">
          <div><dt className="text-xs text-muted">ЕИК</dt><dd className="num">{c.eik ? <Link href={`/porachki/firma/${c.eik}`}>{c.eik}</Link> : "–"}</dd></div>
          <div><dt className="text-xs text-muted">LEI</dt><dd className="num">{c.lei ?? "–"}</dd></div>
          <div><dt className="text-xs text-muted">Седалище</dt><dd>{(() => { const a = tr?.address ?? tr?.town ?? l?.tr?.town; if (!a) return "–"; return String(a).replace(/Държава:\s*БЪЛГАРИЯ\s*/i, "").replace(/Област:\s*/i, "обл. ").replace(/,?\s*Община:\s*/i, ", общ. ").replace(/Населено място:\s*/i, ", ").replace(/п\.к\.\s*(\d+)/i, "$1").replace(/бул\.\/ул\.\s*/i, "").replace(/\s+/g, " ").replace(/\s+,/g, ",").trim(); })()}</dd></div>
          <div><dt className="text-xs text-muted">Основано</dt><dd className="num">{tr?.founded ? bgd(tr.founded) : tr?.firstEntry ? `в регистъра от ${bgd(tr.firstEntry)}` : "–"}</dd></div>
          <div><dt className="text-xs text-muted">Капитал по регистрация</dt><dd className="num">{(() => { const cp = tr?.capital ?? l?.tr?.capital; const n = cp ? Number(cp.replace(/[^\d.]/g, "")) : NaN; return cp ? (Number.isFinite(n) && n > 0 ? `${fmt(n, 0)} ${/€|EUR|евро/i.test(cp) ? "€" : "лв."}` : cp) : "–"; })()}</dd></div>
          <div><dt className="text-xs text-muted">На борсата от</dt><dd className="num">{c.since ? bgd(c.since) : "–"} · {c.segment}</dd></div>
          {okEmployees(ly) != null && <div><dt className="text-xs text-muted">Служители</dt><dd className="num">{fmt(okEmployees(ly)!, 0)} (средносписъчен брой, {years.at(-1)} г.)</dd></div>}
          {c.eik && sites?.[c.eik]?.[0] && <div><dt className="text-xs text-muted">Сайт</dt><dd><a href={sites[c.eik][0]} target="_blank" rel="noreferrer">{new URL(sites[c.eik][0]).host.replace(/^www\./, "")}</a></dd></div>}
          {c.nameEn && <div><dt className="text-xs text-muted">Име на латиница</dt><dd>{c.nameEn}</dd></div>}
          {siblings.length > 0 && <div><dt className="text-xs text-muted">Други емисии</dt><dd>{siblings.map((s, i) => <span key={s.isin}>{i > 0 && ", "}<Link href={`/borsa/${s.ticker}`}>{s.ticker}</Link></span>)}</dd></div>}
        </dl>
        {people.length > 0 && (
          <div className="mt-4 max-w-4xl">
            <h3 className="font-semibold mb-1">Управление (Търговски регистър)</h3>
            <ul className="grid sm:grid-cols-2 gap-x-6 text-[15px]">{people.slice(0, 16).map((p, i) => <li key={i}>{p.name}{p.country && p.country !== "БЪЛГАРИЯ" ? ` (${p.country})` : ""} <span className="text-muted text-sm">— {p.role}</span></li>)}</ul>
          </div>
        )}
        {owners.length > 0 && (
          <div className="mt-4 max-w-4xl">
            <h3 className="font-semibold mb-1">Собственици, вписани в регистъра</h3>
            <ul className="text-[15px]">{owners.slice(0, 12).map((p, i) => <li key={i}>{p.name}{p.share ? ` — ${p.share}` : ""}</li>)}</ul>
            <p className="text-xs text-muted">При акционерните дружества регистърът показва само едноличен собственик и действителните собственици; разпределението между акционерите е в годишния отчет.</p>
          </div>
        )}
      </section>

      {/* Какво знаем ние */}
      <section id="vrazki" className="mb-12 scroll-mt-32">
        <SectionTitle>Връзки с държавата</SectionTitle>
        <ul className="space-y-2 text-[15px] max-w-3xl">
          <li>{l?.proc ? <>Изпълнител по <b className="num">{l.proc.contracts}</b> договора за обществени поръчки на стойност <b className="num">{eur(l.proc.value)}</b> (при рамковите — горната граница). {c.eik && <Link href={`/porachki/firma/${c.eik}`}>Договорите →</Link>}</> : "Няма спечелени обществени поръчки в нашата база."}</li>
          <li>{l?.state ? <>Има държавно или общинско участие ({l.state.kind}{l.state.principal ? `, принципал: ${l.state.principal}` : ""}). <a href={l.state.url} target="_blank" rel="noreferrer">АППК →</a></> : "Не е в регистъра на публичните предприятия (АППК)."}</li>
          <li>{l?.tr ? <>В Търговския регистър: {l.tr.managers} души в управлението{l.tr.capital ? `, капитал ${eur(Number(String(l.tr.capital).replace(/[^\d.]/g, "")) || null)}` : ""}. {c.eik && <Link href={`/porachki/firma/${c.eik}#registar`}>Собственици, управители и свързани фирми →</Link>}</> : "Данните от Търговския регистър се изтеглят."}</li>
        </ul>
      </section>

      <p className="text-xs text-muted">Информацията не е инвестиционен съвет. Източници: {L!.source}; ЕИК и LEI — {L!.eikSource}; отчети — сайтовете на дружествата (ESEF); поръчки — ЦАИС ЕОП; участие на държавата — АППК; Търговски регистър — Агенция по вписванията.</p>
    </Page>
  );
}
