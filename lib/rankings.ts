import { data } from "@/lib/data";
// [ЕИК, име, договори, стойност (чиста), дял с една оферта, брой контрагенти, последен договор, община, област]
export type RankRow = [string, string, number, number, number | null, number, string, string | null, string | null];
export type Rankings = { updated: string; buyersTotal: number; suppliersTotal: number; buyers: RankRow[]; suppliers: RankRow[] };
export const rankings = () => data<Rankings>("proc/rankings.json");
export type RankFilter = { t?: string; q?: string; obl?: string; red?: string; s?: string };
export async function rankSearch(f: RankFilter) {
  const R = await rankings();
  if (!R) return null;
  const firms = f.t === "firmi";
  const q = (f.q ?? "").trim().toLowerCase();
  let rows = (firms ? R.suppliers : R.buyers).filter((r) => (!q || `${r[1]} ${r[0]}`.toLowerCase().includes(q)) && (!f.obl || r[8] === f.obl));
  if (f.red === "broi") rows = [...rows].sort((a, b) => b[2] - a[2]);
  else if (f.red === "edna") rows = rows.filter((r) => r[2] >= 20).sort((a, b) => (b[4] ?? 0) - (a[4] ?? 0));
  return { R, firms, rows };
}
