// Дружествата, търгувани на Българска фондова борса (scripts/import-bse.mjs, scripts/build-bse.mjs).
import { data } from "@/lib/data";

export type BseCompany = {
  ticker: string; isin: string; lei: string | null; eik: string | null; name: string; nameEn: string | null;
  segment: string; segmentShort: string; market: string; shares: number | null; nominal: number | null; nominalCurrency: string | null;
  currency: string | null; since: string | null; liquidation: boolean;
};
export type BseList = { source: string; sourceUrl: string; eikSource: string; updated: string; issues: number; withEik: number; issuers: number; companies: BseCompany[] };
export type BseLink = {
  proc: { contracts: number; value: number } | null;
  state: { kind: string; principal: string | null; url: string } | null;
  tr: { managers: number; capital: string | null; town: string | null; activity: string | null; status: number } | null;
};
export const bseList = () => data<BseList>("bse/companies.json");
export const bseLinks = async () => (await data<{ updated: string; links: Record<string, BseLink> }>("bse/links.json"))?.links ?? {};
export async function bseByEik(eik: string) {
  const L = await bseList();
  return L?.companies.filter((c) => c.eik === eik.slice(0, 9)) ?? [];
}

// Цени (дневни или седмични затваряния) — data/bse/prices/<ТИКЕР>.json. Пълнят се, когато имаме законен източник.
export type BsePrices = { source: string; updated: string; delayMin: number | null; points: { d: string; open?: number; high?: number; low?: number; close: number; vol?: number; turnover?: number; trades?: number }[] };
export type BseToday = { source: string; updated: string; day: string | null; from: string | null; delayMin: number; rows: { ticker: string; name: string; close: number; turnover: number; trades: number; vol: number; prev: number | null; prevDay: string | null; chg: number | null }[] };
export const bseToday = () => data<BseToday>("bse/today.json");
export const bsePrices = (ticker: string) => data<BsePrices>(`bse/prices/${ticker}.json`);

// Годишни отчети — data/bse/fin/<ЕИК>.json (от ESEF отчетите към КФН). Суми в евро.
export type FinYear = {
  revenue?: number; ebit?: number; netIncome?: number; assets?: number; currentAssets?: number; cash?: number;
  liabilities?: number; currentLiabilities?: number; debt?: number; equity?: number; opCashFlow?: number; capex?: number; dividends?: number; sharesOut?: number;
  costOfSales?: number; grossProfit?: number; financeCosts?: number; pretax?: number; tax?: number; netIncomeParent?: number; depreciation?: number; eps?: number;
  interestIncome?: number; feeIncome?: number; noncurrentAssets?: number; inventories?: number; receivables?: number; ppe?: number; investmentProperty?: number;
  intangibles?: number; goodwill?: number; loansToCustomers?: number; deposits?: number; noncurrentLiabilities?: number; payables?: number; borrowings?: number;
  currentBorrowings?: number; noncurrentBorrowings?: number; leases?: number; equityParent?: number; issuedCapital?: number; retained?: number;
  investCashFlow?: number; finCashFlow?: number; capexPpe?: number; capexIntang?: number; employees?: number;
};
export type BseFin = { source: string; updated: string; consolidated: boolean; years: Record<string, FinYear>; files?: { url: string; kind: string; years: string[] }[] };
export const bseFin = (eik: string) => data<BseFin>(`bse/fin/${eik}.json`);

const div = (a?: number, b?: number) => (a == null || b == null || b === 0 ? null : a / b);
/** Множител върху печалба/поток: при загуба или отрицателен поток не е смислен — „—“. */
const mult = (a?: number, b?: number) => (b == null || b <= 0 ? null : div(a, b));
/** Съотношенията за стойностно инвестиране от последната цена и последния годишен отчет. Липсващо = null. */
export function ratios(price: number | null, shares: number | null, fin: BseFin | null) {
  const ys = fin ? Object.keys(fin.years).sort() : [];
  const y = ys.length ? fin!.years[ys.at(-1)!] : null, p = ys.length > 1 ? fin!.years[ys.at(-2)!] : null;
  const n = y?.sharesOut ?? shares ?? undefined;
  const cap = price != null && n ? price * n : null;
  const eps = div(y?.netIncome, n), bvps = div(y?.equity, n);
  // EV само при известен дълг: без ред за заеми в отчета не приемаме, че дългът е нула.
  const ev = cap != null && y?.debt != null ? cap + y.debt - (y.cash ?? 0) : null;
  // Пиотроски F-score (0–9): печалба, паричен поток, ръст на ROA, качество на печалбата, дълг, ликвидност, без разводняване, марж, обръщаемост.
  let f: number | null = null;
  if (y && p) {
    const roa = div(y.netIncome, y.assets), roa0 = div(p.netIncome, p.assets);
    const lev = div(y.debt, y.assets), lev0 = div(p.debt, p.assets);
    const cr = div(y.currentAssets, y.currentLiabilities), cr0 = div(p.currentAssets, p.currentLiabilities);
    const gm = div(y.ebit, y.revenue), gm0 = div(p.ebit, p.revenue);
    const at = div(y.revenue, y.assets), at0 = div(p.revenue, p.assets);
    const t = [roa != null && roa > 0, (y.opCashFlow ?? 0) > 0, roa != null && roa0 != null && roa > roa0, (y.opCashFlow ?? 0) > (y.netIncome ?? Infinity),
      lev != null && lev0 != null && lev <= lev0, cr != null && cr0 != null && cr > cr0, y.sharesOut != null && p.sharesOut != null && y.sharesOut <= p.sharesOut,
      gm != null && gm0 != null && gm > gm0, at != null && at0 != null && at > at0];
    f = t.filter(Boolean).length;
  }
  return {
    year: ys.at(-1) ?? null, cap,
    pe: mult(cap ?? undefined, y?.netIncome), pb: mult(cap ?? undefined, y?.equity), ps: div(cap ?? undefined, y?.revenue),
    evEbit: mult(ev ?? undefined, y?.ebit), roe: div(y?.netIncome, y?.equity), roa: div(y?.netIncome, y?.assets),
    margin: div(y?.netIncome, y?.revenue), de: div(y?.debt, y?.equity), current: div(y?.currentAssets, y?.currentLiabilities),
    fcfYield: div(y?.opCashFlow != null && y.capex != null ? y.opCashFlow - Math.abs(y.capex) : undefined, cap ?? undefined),
    divYield: div(y?.dividends != null && Math.abs(y.dividends) >= 1e4 ? Math.abs(y.dividends) : undefined, cap ?? undefined),
    graham: eps != null && bvps != null && eps > 0 && bvps > 0 ? Math.sqrt(22.5 * eps * bvps) : null,
    fscore: f,
  };
}

// Пазарът като цяло: индекси, капитализация, оборот (scripts/import-bse-weekly.py, седмична статистика на БФБ).
export type BseMarket = {
  source: string; updated: string;
  indices: Record<string, [string, number][]>;
  last: Record<string, { v: number | null; ytd: number | null }>;
  world: { name: string; country: string; v: number; ytd: number | null }[];
  cap: [string, number][]; capBySegment: Record<string, number>;
  turnover: [string, number, number][]; turnoverBySegment: Record<string, { eur: number; trades: number | null }>;
};
export const bseMarket = () => data<BseMarket>("bse/market.json");

/** Представяне на цената от дневните сделки: доходност за периоди, среден оборот, волатилност. */
export function perf(points: BsePrices["points"]) {
  if (!points.length) return null;
  const last = points.at(-1)!, d0 = new Date(last.d).getTime();
  const back = (days: number) => { const t = d0 - days * 864e5; let p = null; for (const x of points) if (new Date(x.d).getTime() <= t) p = x; return p; };
  const ret = (p: { close: number } | null) => (p ? last.close / p.close - 1 : null);
  const recent = points.slice(-20);
  const lr: number[] = [];
  for (let i = 1; i < points.length; i++) lr.push(Math.log(points[i].close / points[i - 1].close));
  const mean = lr.reduce((a, b) => a + b, 0) / (lr.length || 1);
  const sd = lr.length > 4 ? Math.sqrt(lr.reduce((a, b) => a + (b - mean) ** 2, 0) / (lr.length - 1)) : null;
  return {
    prev: points.length > 1 ? points.at(-2)! : null,
    w1: ret(back(7)), m1: ret(back(30)), m3: ret(back(91)), all: ret(points[0]),
    avgTurnover: recent.reduce((a, p) => a + (p.turnover ?? 0), 0) / recent.length,
    avgTrades: recent.reduce((a, p) => a + (p.trades ?? 0), 0) / recent.length,
    vol: sd != null ? sd * Math.sqrt(250) : null,
    hi: Math.max(...points.map((p) => p.high ?? p.close)), lo: Math.min(...points.map((p) => p.low ?? p.close)),
    days: points.length,
  };
}

export type FinIndex = Record<string, { year: string; consolidated: boolean; revenue?: number; netIncome?: number; equity?: number; assets?: number; debt?: number; cash?: number; dividends?: number; eps?: number }>;
export const bseFinIndex = async () => (await data<FinIndex>("bse/fin-index.json")) ?? {};
/** Последна цена на всяка емисия по ISIN от дневните сделки (data/bse/daily.json). */
export async function bseLastPrices() {
  const d = await data<{ days: Record<string, Record<string, (number | string)[]>> }>("bse/daily.json");
  const out = new Map<string, { close: number; d: string; prev: number | null }>();
  for (const day of Object.keys(d?.days ?? {}).sort()) for (const [isin, v] of Object.entries(d!.days[day])) {
    const p = out.get(isin); out.set(isin, { close: v[3] as number, d: day, prev: p?.close ?? null });
  }
  return out;
}

export type BseBook = { source: string; day: string; updated: string; book: Record<string, { t: string; lv: (number | null)[][] }> };
export const bseBook = () => data<BseBook>("bse/book.json");

/** Подробна статистика като при инвестиционен посредник: групи от редове [етикет, стойност, вид].
 *  Вид: "x" множител, "p" процент, "e" евро, "n" число. null = няма данни или не се смята (напр. при банки). */
/** Броят служители от текста на отчета понякога хваща бележка или номер — приемаме го само ако приходите на човек са правдоподобни. */
export const okEmployees = (y?: FinYear | null) => (y?.employees != null && y.employees >= 3 && (y.revenue == null || y.revenue / y.employees < 3e6) ? y.employees : null);
export type StatRow = [string, number | null, "x" | "p" | "e" | "n" | "s", string?];
export function fullStats(points: BsePrices["points"], shares: number | null, fin: BseFin | null, isBank: boolean) {
  const ys = fin ? Object.keys(fin.years).sort().filter((k) => fin.years[k].assets != null || fin.years[k].revenue != null || fin.years[k].netIncome != null) : [];
  const y = ys.length ? fin!.years[ys.at(-1)!] : null, p = ys.length > 1 ? fin!.years[ys.at(-2)!] : null, p3 = ys.length > 3 ? fin!.years[ys.at(-4)!] : null;
  const last = points.at(-1)?.close ?? null;
  const n = y?.sharesOut ?? shares ?? null;
  const cap = last != null && n ? last * n : null;
  const ab = (v?: number) => (v == null ? undefined : Math.abs(v));
  const ebitda = y?.ebit != null && y.depreciation != null ? y.ebit + Math.abs(y.depreciation) : undefined;
  // Свободен паричен поток само при известни капиталови разходи
  const fcf = y?.opCashFlow != null && y.capex != null ? y.opCashFlow - Math.abs(y.capex) : undefined;
  const ev = cap != null && !isBank && y?.debt != null ? cap + y.debt - (y.cash ?? 0) : null;
  const evu = ev ?? undefined, capu = cap ?? undefined;
  const taxRate = y?.tax != null && y.pretax ? Math.abs(y.tax) / y.pretax : null;
  const invested = (y?.debt ?? 0) + (y?.equity ?? 0);
  const roic = !isBank && y?.ebit != null && y.debt != null && invested > 0 ? (y.ebit * (1 - (taxRate != null && taxRate >= 0 && taxRate < 0.5 ? taxRate : 0.1))) / invested : null;
  const nb = (v: number | null) => (isBank ? null : v);
  const g = (a?: number, b?: number) => (a == null || b == null || b <= 0 ? null : a / b - 1);
  const cagr = (a?: number, b?: number, k = 3) => (a == null || b == null || a <= 0 || b <= 0 ? null : (a / b) ** (1 / k) - 1);
  const dps = y?.dividends != null && Math.abs(y.dividends) >= 1e4 && n ? Math.abs(y.dividends) / n : null;
  // Алтман Z (за нефинансови дружества)
  const z = !isBank && y?.assets && y.liabilities && cap != null && y.currentAssets != null && y.currentLiabilities != null && y.ebit != null && y.revenue != null
    ? 1.2 * ((y.currentAssets - y.currentLiabilities) / y.assets) + 1.4 * ((y.retained ?? 0) / y.assets) + 3.3 * (y.ebit / y.assets) + 0.6 * (cap / y.liabilities) + 1.0 * (y.revenue / y.assets) : null;
  // Цената: пълзящи средни, RSI(14), промяна от началото на данните
  const cl = points.map((q) => q.close);
  const ma = (k: number) => (cl.length >= k ? cl.slice(-k).reduce((a, b) => a + b, 0) / k : null);
  let rsi: number | null = null;
  if (cl.length > 14) { let up = 0, dn = 0; for (let i = cl.length - 14; i < cl.length; i++) { const d = cl[i] - cl[i - 1]; if (d > 0) up += d; else dn -= d; } rsi = dn === 0 ? 100 : 100 - 100 / (1 + up / dn); }
  const t20 = points.slice(-20);
  const groups: { t: string; note?: string; rows: StatRow[] }[] = [
    { t: "Цена и търговия", note: points.length ? `от ${points[0].d.split("-").reverse().join(".")} (${points.length} дни с данни)` : undefined, rows: [
      ["Последна цена", last, "e"], ["Промяна за периода", last != null && cl.length > 1 ? last / cl[0] - 1 : null, "p"],
      ["Средна за 20 дни", ma(20), "e"], ["Средна за 50 дни", ma(50), "e", "още няма 50 дни"], ["RSI (14 дни)", rsi, "n", "над 70 — прекупена, под 30 — препродадена"],
      ["Среден дневен оборот (20 дни)", t20.length ? t20.reduce((a, q) => a + (q.turnover ?? 0), 0) / t20.length : null, "e"],
      ["Среден брой сделки на ден", t20.length ? t20.reduce((a, q) => a + (q.trades ?? 0), 0) / t20.length : null, "n"],
      ["Най-висока / най-ниска", null, "s", points.length ? `${String(Math.max(...points.map((q) => q.high ?? q.close))).replace(".", ",")} / ${String(Math.min(...points.map((q) => q.low ?? q.close))).replace(".", ",")} €` : undefined],
    ] },
    { t: "Оценка", rows: [
      ["Пазарна капитализация", cap, "e"], ["Стойност на предприятието (EV)", nb(ev), "e"],
      ["P/E", mult(capu, y?.netIncome), "x", y?.netIncome != null && y.netIncome < 0 ? "загуба за годината" : undefined], ["P/S", div(capu, y?.revenue), "x"], ["P/B", mult(capu, y?.equity), "x"],
      ["P/FCF", nb(mult(capu, fcf)), "x"], ["P/OCF", nb(mult(capu, y?.opCashFlow)), "x"],
      ["EV/Приходи", div(evu, y?.revenue), "x"], ["EV/EBITDA", mult(evu, ebitda), "x"], ["EV/EBIT", mult(evu, y?.ebit), "x"], ["EV/FCF", mult(evu, fcf), "x"],
    ] },
    { t: "Финансово състояние", rows: [
      ["Текуща ликвидност", nb(div(y?.currentAssets, y?.currentLiabilities)), "x"],
      ["Бърза ликвидност", nb(y?.currentAssets != null ? div(y.currentAssets - (y.inventories ?? 0), y.currentLiabilities) : null), "x"],
      ["Дълг / капитал", nb(div(y?.debt, y?.equity)), "x"], ["Дълг / EBITDA", nb(div(y?.debt, ebitda)), "x"], ["Дълг / свободен паричен поток", nb(div(y?.debt, fcf)), "x"],
      ["Покритие на лихвите (EBIT / разходи за лихви)", nb(div(y?.ebit, ab(y?.financeCosts))), "x"],
      ["Нетни пари (пари − дълг)", nb(y?.cash != null && y.debt != null ? y.cash - y.debt : null), "e"],
      ["Балансова стойност на акция", div(y?.equity, n ?? undefined), "e"], ["Оборотен капитал", nb(y?.currentAssets != null && y.currentLiabilities != null ? y.currentAssets - y.currentLiabilities : null), "e"],
    ] },
    { t: "Ефективност", rows: [
      ["Възвръщаемост на капитала (ROE)", div(y?.netIncome, y?.equity), "p"], ["Възвръщаемост на активите (ROA)", div(y?.netIncome, y?.assets), "p"],
      ["Възвръщаемост на вложения капитал (ROIC)", roic, "p"], ["Обръщаемост на активите", nb(div(y?.revenue, y?.assets)), "x"],
      ["Обръщаемост на материалните запаси", nb(div(ab(y?.costOfSales), y?.inventories)), "x"],
    ] },
    { t: "Служители", rows: [["Средносписъчен брой", okEmployees(y), "n"], ["Приходи на служител", div(y?.revenue, okEmployees(y) ?? undefined), "e"], ["Нетна печалба на служител", div(y?.netIncome, okEmployees(y) ?? undefined), "e"]] },
    { t: "Данъци", rows: [["Данък върху печалбата", y?.tax != null ? Math.abs(y.tax) : null, "e"], ["Ефективна данъчна ставка", taxRate, "p"]] },
    { t: "Маржове", rows: [
      ["Брутен марж", nb(div(y?.grossProfit, y?.revenue)), "p"], ["Оперативен марж (EBIT)", nb(div(y?.ebit, y?.revenue)), "p"], ["Марж преди данъци", div(y?.pretax, y?.revenue), "p"],
      ["Нетен марж", div(y?.netIncome, y?.revenue), "p"], ["EBITDA марж", nb(div(ebitda, y?.revenue)), "p"], ["Марж на свободния паричен поток", nb(div(fcf, y?.revenue)), "p"],
    ] },
    { t: "Растеж", rows: [
      ["Приходи спрямо предходната година", g(y?.revenue, p?.revenue), "p"], ["Нетна печалба спрямо предходната година", g(y?.netIncome, p?.netIncome), "p"],
      ["Печалба на акция спрямо предходната година", g(y?.eps, p?.eps), "p"], ["Приходи — среден ръст за 3 години", cagr(y?.revenue, p3?.revenue), "p"],
      ["Собствен капитал спрямо предходната година", g(y?.equity, p?.equity), "p"],
    ] },
    { t: "Дивиденти", rows: [
      ["Изплатени дивиденти за годината", y?.dividends != null && Math.abs(y.dividends) >= 1e4 ? Math.abs(y.dividends) : null, "e"], ["Дивидент на акция (приблизително)", dps, "e"],
      ["Дивидентна доходност", dps != null && last ? dps / last : null, "p"], ["Изплащане (дивидент / печалба)", dps != null && (y?.netIncomeParent ?? y?.netIncome) ? (dps * n!) / (y!.netIncomeParent ?? y!.netIncome)! : null, "p", "дивидентите по паричния поток могат да включват и тези към малцинствени акционери"],
    ] },
    { t: "Оценки за здраве", rows: [
      ["Алтман Z", z, "n", "над 3 — стабилно, под 1,8 — риск от затруднения (не за банки)"],
      ["Пиотроски F-score", ratios(last, shares, fin).fscore, "n", "от 0 до 9; 7–9 — здраво"],
    ] },
  ];
  return { year: ys.at(-1) ?? null, groups };
}
