// Прекратени процедури по възложители (data/proc/buyer-cancel.json, scripts/build-buyer-cancel.mjs).
import { data } from "@/lib/data";

type Row = [number, number, number, [number, string, string | null, string | null, 0 | 1][]];
type File = { updated: string; from: string; to: string; median: number | null; buyers: Record<string, Row>; munis?: Record<string, string> };
export type BuyerCancel = { n: number; full: number; part: number; rate: number; median: number | null; from: string; to: string; recent: { id: number; published: string; title: string | null; cancelled: string | null; full: boolean }[] };

/** Колко процедури е обявил възложителят и колко са прекратени (по ЕИК; null, ако няма обявени в обхвата). */
export async function buyerCancel(eik: string | null | undefined): Promise<BuyerCancel | null> {
  if (!eik) return null;
  const f = await data<File>("proc/buyer-cancel.json");
  if (!f) return null;
  const e = eik.replace(/\D/g, "");
  const r = f.buyers[e] ?? f.buyers[e.padStart(13, "0")] ?? f.buyers[e.replace(/^0+/, "")];
  if (!r || !r[0]) return null;
  const [n, full, part, list] = r;
  return { n, full, part, rate: full / n, median: f.median, from: f.from, to: f.to, recent: list.map(([id, published, title, cancelled, fl]) => ({ id, published, title, cancelled, full: fl === 1 })) };
}

/** ЕИК на общината като възложител (по името в обявленията), ако е разпознат. */
export async function muniBuyerEik(code: string): Promise<string | null> {
  return (await data<File>("proc/buyer-cancel.json"))?.munis?.[code] ?? null;
}
