// Сигнали за фирмите БЕЗ обществени поръчки (свързани с длъжностни лица и др.): само от файловете с данни,
// без базата — същият код lib/firmSignals.ts, но с празен списък договори. Бързо (хиляди за минути).
// Фирмите с поръчки се смятат през сайта (build-firm-signals.mjs). Пуска се: npx tsx scripts/firm-signals-offline.mts
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { firmSignals } from "@/lib/firmSignals";
import { linkStrength } from "@/lib/redFlags";

const today = new Date().toISOString().slice(0, 10);
const J = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const sup = new Set<string>();
for (const f of readdirSync("data/proc/supplier-totals")) for (const k of Object.keys(J(`data/proc/supplier-totals/${f}`))) sup.add(k.replace(/\D/g, "").slice(0, 9));
const eiks = new Set<string>();
for (const f of readdirSync("data/tr-links/by-firm")) for (const e of Object.keys(J(`data/tr-links/by-firm/${f}`))) if (!sup.has(e.slice(0, 9))) eiks.add(e);
const S = J("data/proc/sanctions.json")?.firms ?? {};
for (const e of Object.keys(S)) if (!sup.has(e.slice(0, 9))) eiks.add(e);
console.log(`фирми без поръчки: ${eiks.size}`);
const fresh: Record<string, [number, number, string[], string]> = {};
let n = 0;
for (const e of eiks) {
  const r = await firmSignals(e, { contracts: [], annexes: [], political: await linkStrength([e]), scored: [] });
  fresh[e] = [r.sigs.length, r.sigs.filter((s) => s.level === "high").length, r.sigs.map((s) => `${s.kind}:${s.n}:${s.level}`), today];
  if (++n % 2000 === 0) console.log(`… ${n}`);
}
writeFileSync(process.env.NEW_FILE ?? "/tmp/firm-signals-new.json", JSON.stringify(fresh));
console.log(`Готово: ${n}; със сигнал: ${Object.values(fresh).filter((x) => x[0]).length}`);
process.exit(0);
