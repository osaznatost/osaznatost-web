// План ↔ реалност: за всяка обявена процедура (data/proc/recent-procs.json) търсим поръчка от плана на същия
// възложител (data/proc/plan-<година>): същият ЕИК и същата група по CPV (първите 3 цифри) или близък предмет.
// Сравняваме и стойността. Пише data/proc/plan-match.json. Съвпадението е приблизително — повод за въпрос.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const YEAR = 2027;
const dir = `data/proc/plan-${YEAR}`;
if (!existsSync(`${dir}/meta.json`) || !existsSync("data/proc/recent-procs.json")) { console.log("Няма план или процедури."); process.exit(0); }
const meta = JSON.parse(readFileSync(`${dir}/meta.json`, "utf8"));
const byEik = new Map();
for (const f of readdirSync(dir)) {
  if (f === "meta.json") continue;
  for (const r of JSON.parse(readFileSync(`${dir}/${f}`, "utf8"))) {
    const eik = meta.buyers[r[0]][1];
    (byEik.get(eik) ?? byEik.set(eik, []).get(eik)).push({ no: r[1], title: r[2] ?? "", kind: r[3], cpv: r[4] ?? "", value: r[5], open: r[9] });
  }
}
const words = (s) => new Set(String(s).toLowerCase().replace(/[^а-яa-z0-9 ]/gi, " ").split(/\s+/).filter((w) => w.length > 3).map((w) => w.slice(0, 6)));
const sim = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };

const { rows, from } = JSON.parse(readFileSync("data/proc/recent-procs.json", "utf8"));
const out = [];
let inPlan = 0, notInPlan = 0, buyersWithPlan = 0, noPlanBuyer = 0, over = 0;
for (const [unp, tid, eik, buyer, title, cpv, value, pub, proc, kind] of rows) {
  const plan = byEik.get(eik);
  if (!plan) { noPlanBuyer++; out.push({ unp, tid, eik, buyer, title, value, pub, proc, st: "noplan" }); continue; }
  buyersWithPlan++;
  let best = null, bs = 0;
  for (const it of plan) {
    let s = sim(title, it.title);
    if (cpv && it.cpv && cpv.slice(0, 3) === it.cpv.slice(0, 3)) s += 0.5;
    if (cpv && it.cpv && cpv.slice(0, 5) === it.cpv.slice(0, 5)) s += 0.25;
    if (s > bs) { bs = s; best = it; }
  }
  if (best && bs >= 0.6) {
    inPlan++;
    const ratio = value && best.value ? value / best.value : null;
    if (ratio && ratio > 1.2) over++;
    out.push({ unp, tid, eik, buyer, title, value, pub, proc, st: ratio && ratio > 1.2 ? "over" : "match", plan: { no: best.no, title: best.title, value: best.value, open: best.open }, ratio: ratio ? Math.round(ratio * 100) / 100 : null });
  } else { notInPlan++; out.push({ unp, tid, eik, buyer, title, value, pub, proc, st: "missing" }); }
}
out.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
writeFileSync("data/proc/plan-match.json", JSON.stringify({ year: YEAR, from, updated: new Date().toISOString().slice(0, 10), counts: { total: rows.length, inPlan, over, notInPlan, noPlanBuyer }, rows: out.slice(0, 1500) }));
console.log(`процедури от ${from}: ${rows.length}; в плана ${inPlan} (над плана с >20%: ${over}); не намерени в плана ${notInPlan}; възложители без план ${noPlanBuyer}`);
