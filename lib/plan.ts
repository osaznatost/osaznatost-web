// Годишни планове за възлагане (индикативен план-график) от ЦАИС ЕОП — scripts/import-plans.py.
import { data, dataOnce } from "@/lib/data";

export const PLAN_YEAR = 2027;
type Row = [number, number | null, string | null, string, string | null, number | null, string, number, number, string | null, string | null, string | null, number, string | null];
export type PlanMeta = {
  year: number; updated: string; files: { file: string; rows: number }[]; buyers: [string, string][]; procs: string[];
  shards: Record<string, number>; kinds: Record<string, { n: number; value: number }>; total: { n: number; value: number };
  topBuyers: { i: number; value: number; n: number }[]; months: Record<string, number>; procCount: Record<string, number>;
  eu: { n: number; value: number }; unfunded: { n: number; value: number };
};
export type PlanItem = { buyer: string; eik: string; no: number | null; title: string | null; kind: string; cpv: string | null; value: number | null; src: string; funded: boolean; proc: string; open: string | null; sign: string | null; dur: string | null; ver: number; rel: string | null };
export type PlanFilter = { q?: string; eik?: string; vid?: string; cpv?: string; proc?: string; min?: string; max?: string; es?: string; nf?: string; red?: string; mes?: string };

export const KIND_NAME: Record<string, string> = { С: "Строителство", Д: "Доставки", У: "Услуги" };
export const SRC_NAME: Record<string, string> = { Е: "средства от ЕС", Н: "национални средства", Д: "други източници" };

export const planMeta = () => data<PlanMeta>(`proc/plan-${PLAN_YEAR}/meta.json`);

export async function planSearch(f: PlanFilter) {
  const meta = await planMeta();
  if (!meta) return null;
  const divs = f.cpv ? [f.cpv].filter((d) => meta.shards[d]) : Object.keys(meta.shards);
  const q = (f.q ?? "").trim().toLowerCase();
  const min = Number(f.min) || 0, max = Number(f.max) || 0;
  const procIdx = f.proc ? meta.procs.indexOf(f.proc) : -1;
  const out: PlanItem[] = [];
  for (const d of divs) {
    const rows = (await (f.cpv ? data<Row[]>(`proc/plan-${PLAN_YEAR}/${d}.json`) : dataOnce<Row[]>(`proc/plan-${PLAN_YEAR}/${d}.json`))) ?? [];
    for (const r of rows) {
      const [bi, no, title, kind, cpv, value, src, funded, pi, open, sign, dur, ver, rel] = r;
      const [buyer, eik] = meta.buyers[bi];
      if (f.eik && eik !== f.eik) continue;
      if (f.vid && kind !== f.vid) continue;
      if (procIdx >= 0 && pi !== procIdx) continue;
      if (min && (value ?? 0) < min) continue;
      if (max && (value ?? 0) > max) continue;
      if (f.es === "1" && src !== "Е") continue;
      if (f.nf === "1" && funded) continue;
      if (f.mes && !(open ?? "").startsWith(f.mes)) continue;
      if (q && !`${title} ${buyer} ${eik} ${cpv}`.toLowerCase().includes(q)) continue;
      out.push({ buyer, eik, no, title, kind, cpv, value, src, funded: !!funded, proc: meta.procs[pi], open, sign, dur, ver, rel });
    }
  }
  if (f.red === "data") out.sort((a, b) => (a.open ?? "9").localeCompare(b.open ?? "9"));
  else out.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return { meta, rows: out };
}
