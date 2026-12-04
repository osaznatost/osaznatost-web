// Текущи процедури, отворени за оферти (data/proc/open-tenders.json, scripts/import-open-tenders.mjs).
import { data } from "@/lib/data";
import { GEO } from "@/lib/stats";

export type OpenLot = { id: string; title: string | null; value: number | null; deadline: string };
export type OpenTender = {
  unp: string; tid: number | null; title: string | null; proc: string | null; kind: string | null; cpv: string | null; cpvD: string | null;
  value: number | null; deadline: string; published: string; buyer: string | null; buyerEik: string | null; buyerType: string | null;
  nuts: string | null; eu: boolean; fw: boolean; changes: number; lots?: OpenLot[];
};
type File = { updated: string; back: number; tenders: OpenTender[] };
export type OpenFilter = { q?: string; obl?: string; vid?: string; proc?: string; min?: string; red?: string; es?: string };

export const eopUrl = (t: OpenTender) => (t.tid ? `https://app.eop.bg/today/${t.tid}` : null);
export const placeName = (nuts: string | null) => (!nuts ? "–" : nuts.length >= 5 ? GEO[nuts.slice(0, 5)] ?? nuts : nuts === "BG" ? "Цялата страна" : GEO[nuts] ?? nuts);
export const OBL_CODES = Object.keys(GEO).filter((k) => k.length === 5);

export async function openTenders(f: OpenFilter) {
  const file = await data<File>("proc/open-tenders.json");
  const all = file?.tenders ?? [];
  const q = (f.q ?? "").trim().toLowerCase();
  const min = Number(f.min) || 0;
  let rows = all.filter((t) =>
    (!q || `${t.title} ${t.buyer} ${t.buyerEik} ${t.cpv} ${t.cpvD} ${t.unp} ${(t.lots ?? []).map((l) => l.title).join(" ")}`.toLowerCase().includes(q)) &&
    (!f.obl || (f.obl === "BG" ? t.nuts === "BG" : (t.nuts ?? "").startsWith(f.obl))) &&
    (!f.vid || t.kind === f.vid) &&
    (!f.proc || t.proc === f.proc) &&
    (!min || (t.value ?? 0) >= min) &&
    (f.es !== "1" || t.eu));
  if (f.red === "stoinost") rows = [...rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  else if (f.red === "novi") rows = [...rows].sort((a, b) => b.published.localeCompare(a.published));
  const count = <K extends keyof OpenTender>(k: K) => Object.entries(all.reduce<Record<string, number>>((m, t) => { const v = t[k]; if (v) m[String(v)] = (m[String(v)] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  return { updated: file?.updated ?? null, back: file?.back ?? 0, total: all.length, totalValue: all.reduce((s, t) => s + (t.value ?? 0), 0), rows, kinds: count("kind"), procs: count("proc") };
}

const cell = (v: unknown) => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV (UTF-8 с BOM, за да се отваря правилно в Excel). */
export function toCsv(header: string[], rows: unknown[][]) {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
