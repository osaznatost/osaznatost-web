// Доклади от финансови инспекции на АДФИ (data/adfi.json, scripts/import-adfi.mjs).
import { data } from "@/lib/data";

export type AdfiReport = { url: string; no: string; object: string; updated: boolean; basis: string; date: string | null; muni: string | null; self: boolean };
export const adfiFile = () => data<{ updated: string; source: string; items: AdfiReport[] }>("adfi.json");
export async function adfiOfMuni(code: string) {
  return ((await adfiFile())?.items ?? []).filter((x) => x.muni === code);
}

export type AdfiFinding = { pages: number; ocr: boolean; unps: string[]; auan: number; violations: number; damages: { v: number; cur: "EUR" | "BGN" }[]; prosecutor: boolean; clean: boolean };
export const adfiFindings = async () => (await data<{ updated?: string; items: Record<string, AdfiFinding> }>("adfi-findings.json").catch(() => null))?.items ?? {};
/** Има ли установено нарушение: акт (АУАН), изрично нарушение, вреди или сезирана прокуратура. */
export const adfiBad = (f?: AdfiFinding) => !!f && (f.auan > 0 || f.violations > 0 || f.damages.length > 0 || f.prosecutor);
let byUnp: Promise<Map<string, { r: AdfiReport; f: AdfiFinding }[]>> | null = null;
/** Докладите на АДФИ, в които е проверена дадената поръчка (по УНП). */
export async function adfiByUnp(unp: string | null | undefined) {
  if (!unp) return [];
  byUnp ??= Promise.all([adfiFile(), adfiFindings()]).then(([a, F]) => { const m = new Map<string, { r: AdfiReport; f: AdfiFinding }[]>(); for (const r of a?.items ?? []) { const f = F[r.url]; for (const u of f?.unps ?? []) (m.get(u) ?? m.set(u, []).get(u)!).push({ r, f }); } return m; }).catch(() => { byUnp = null; return new Map(); });
  return (await byUnp).get(unp) ?? [];
}
