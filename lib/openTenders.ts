// Текущи процедури, отворени за оферти (data/proc/open-tenders.json, scripts/import-open-tenders.mjs).
import { data } from "@/lib/data";
import { GEO } from "@/lib/stats";

export type OpenLot = { id: string; title: string | null; value: number | null; deadline: string };
export type OpenTender = {
  unp: string; tid: number | null; title: string | null; proc: string | null; kind: string | null; cpv: string | null; cpvD: string | null;
  value: number | null; deadline: string | null; published: string; buyer: string | null; buyerEik: string | null; buyerType: string | null;
  nuts: string | null; eu: boolean; fw: boolean; changes: number; lots?: OpenLot[];
  st?: "open" | "suspended" | "closed" | "mixed"; kzk?: boolean; nLots?: number;
};
type Count = { open: number; suspended: number; closed: number; mixed: number };
type File = { updated: string; back: number; closedDays?: number; count?: Count; tenders: OpenTender[] };
export type OpenFilter = { q?: string; obl?: string; vid?: string; proc?: string; min?: string; max?: string; red?: string; es?: string; st?: string; cpv?: string; kzk?: string };
export const STATUS: Record<string, string> = { open: "Отворена", suspended: "Спряна (жалба в КЗК)", closed: "Затворена (оценка)", mixed: "Сложна (позициите са в различно състояние)" };

export const eopUrl = (t: OpenTender) => (t.tid ? `https://app.eop.bg/today/${t.tid}` : null);
export const placeName = (nuts: string | null) => (!nuts ? "–" : nuts.length >= 5 ? GEO[nuts.slice(0, 5)] ?? nuts : nuts === "BG" ? "Цялата страна" : GEO[nuts] ?? nuts);
export const OBL_CODES = Object.keys(GEO).filter((k) => k.length === 5);

export async function openTenders(f: OpenFilter) {
  const st = f.st ?? "open";
  const file = await data<File>("proc/open-tenders.json");
  const more = st === "closed" || st === "mixed" || st === "all" ? (await data<File>("proc/closed-tenders.json"))?.tenders ?? [] : [];
  const all = [...(file?.tenders ?? []), ...more].filter((t) => st === "all" || (t.st ?? "open") === st);
  const q = (f.q ?? "").trim().toLowerCase();
  const min = Number(f.min) || 0, max = Number(f.max) || 0;
  let rows = all.filter((t) =>
    (!q || `${t.title} ${t.buyer} ${t.buyerEik} ${t.cpv} ${t.cpvD} ${t.unp} ${(t.lots ?? []).map((l) => l.title).join(" ")}`.toLowerCase().includes(q)) &&
    (!f.obl || (f.obl === "BG" ? t.nuts === "BG" : (t.nuts ?? "").startsWith(f.obl))) &&
    (!f.vid || t.kind === f.vid) &&
    (!f.proc || t.proc === f.proc) &&
    (!min || (t.value ?? 0) >= min) &&
    (!max || (t.value ?? 0) <= max) &&
    (!f.cpv || (t.cpv ?? "").startsWith(f.cpv)) &&
    (f.kzk !== "1" || t.kzk) &&
    (f.es !== "1" || t.eu));
  if (f.red === "stoinost") rows = [...rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  else if (f.red === "novi") rows = [...rows].sort((a, b) => b.published.localeCompare(a.published));
  else if (st !== "open" && st !== "suspended") rows = [...rows].sort((a, b) => (b.deadline ?? "").localeCompare(a.deadline ?? ""));
  const count = <K extends keyof OpenTender>(k: K) => Object.entries(all.reduce<Record<string, number>>((m, t) => { const v = t[k]; if (v) m[String(v)] = (m[String(v)] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  return { updated: file?.updated ?? null, back: file?.back ?? 0, closedDays: file?.closedDays ?? 365, count: file?.count ?? null, total: all.length, totalValue: all.reduce((s, t) => s + (t.value ?? 0), 0), rows, kinds: count("kind"), procs: count("proc") };
}

const cell = (v: unknown) => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV (UTF-8 с BOM, за да се отваря правилно в Excel). */
export function toCsv(header: string[], rows: unknown[][]) {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
