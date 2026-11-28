// Обжалвания по ЗОП пред КЗК (data/kzk.json, scripts/import-kzk.mjs).
import { data } from "@/lib/data";

export type KzkCase = { id: number; no: string | null; desc: string | null; filed: string | null; closed: string | null; by: string[]; against: string[]; munis: string[]; unp: string | null; outcome: "отменено" | "без уважение" | "прекратено" | "приключено" | "висящо"; decisions: { no: string; date: string | null; says: string[] }[] };
export const kzkFile = () => data<{ updated: string; source: string; coveredFrom: string | null; items: KzkCase[] }>("kzk.json");
export const kzkUrl = (c: KzkCase) => `https://reg.cpc.bg/Dossier.aspx?DossID=${c.id}`;
export async function kzkOfMuni(code: string) {
  const f = await kzkFile();
  return { from: f?.coveredFrom ?? null, items: (f?.items ?? []).filter((c) => c.munis.includes(code)) };
}
const norm = (s: string) => s.toUpperCase().replace(/[„“"']/g, "").replace(/\s+/g, " ").trim();
/** По име на възложителя (както е в регистъра на КЗК). */
export async function kzkOfBuyer(name: string) {
  const n = norm(name);
  return ((await kzkFile())?.items ?? []).filter((c) => c.against.some((a) => norm(a) === n));
}
