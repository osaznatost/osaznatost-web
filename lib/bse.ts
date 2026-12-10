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
