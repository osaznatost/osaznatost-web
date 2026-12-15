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
  investCashFlow?: number; finCashFlow?: number; capexPpe?: number; capexIntang?: number;
};
export type BseFin = { source: string; updated: string; consolidated: boolean; years: Record<string, FinYear>; files?: { url: string; kind: string; years: string[] }[] };
export const bseFin = (eik: string) => data<BseFin>(`bse/fin/${eik}.json`);

const div = (a?: number, b?: number) => (a == null || b == null || b === 0 ? null : a / b);
/** Съотношенията за стойностно инвестиране от последната цена и последния годишен отчет. Липсващо = null. */
export function ratios(price: number | null, shares: number | null, fin: BseFin | null) {
  const ys = fin ? Object.keys(fin.years).sort() : [];
  const y = ys.length ? fin!.years[ys.at(-1)!] : null, p = ys.length > 1 ? fin!.years[ys.at(-2)!] : null;
  const n = y?.sharesOut ?? shares ?? undefined;
  const cap = price != null && n ? price * n : null;
  const eps = div(y?.netIncome, n), bvps = div(y?.equity, n);
  const ev = cap != null ? cap + (y?.debt ?? 0) - (y?.cash ?? 0) : null;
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
    pe: div(cap ?? undefined, y?.netIncome), pb: div(cap ?? undefined, y?.equity), ps: div(cap ?? undefined, y?.revenue),
    evEbit: div(ev ?? undefined, y?.ebit), roe: div(y?.netIncome, y?.equity), roa: div(y?.netIncome, y?.assets),
    margin: div(y?.netIncome, y?.revenue), de: div(y?.debt, y?.equity), current: div(y?.currentAssets, y?.currentLiabilities),
    fcfYield: div(y?.opCashFlow != null ? y.opCashFlow - Math.abs(y.capex ?? 0) : undefined, cap ?? undefined),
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
