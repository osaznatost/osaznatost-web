// Национален списък: изпълнителите на поръчки с най-много сигнали (от data/proc/firm-signals), за /porachki/risk.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
const J = (p) => JSON.parse(readFileSync(p, "utf8"));
const sup = new Map();
for (const f of readdirSync("data/proc/supplier-totals")) for (const [k, v] of Object.entries(J(`data/proc/supplier-totals/${f}`))) { const e = k.replace(/\D/g, "").slice(0, 9); if (e.length === 9) { const x = sup.get(e) ?? [0, 0]; sup.set(e, [x[0] + (v[0] ?? 0), x[1] + (v[1] ?? 0)]); } }
const names = new Map();
for (const f of readdirSync("data/proc/place-suppliers")) for (const s of J(`data/proc/place-suppliers/${f}`)) if (s.eik && !names.has(s.eik.slice(0, 9))) names.set(s.eik.slice(0, 9), s.name);
const rows = [];
let n = 0;
for (const f of readdirSync("data/proc/firm-signals")) for (const [e, v] of Object.entries(J(`data/proc/firm-signals/${f}`))) {
  if (v[3] === "2000-01-01") continue;
  const s = sup.get(e.slice(0, 9)); if (!s) continue;
  n++;
  if (v[0] < 2) continue;
  rows.push({ eik: e, name: names.get(e.slice(0, 9)) ?? null, n: v[0], high: v[1], kinds: v[2], contracts: s[0], eur: Math.round(s[1]) });
}
rows.sort((a, b) => b.high - a.high || b.n - a.n || b.eur - a.eur);
writeFileSync("data/proc/firm-signals-top.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), counted: n, rows: rows.slice(0, 150) }));
console.log(`Изпълнители с изчислени сигнали: ${n}; с 2+ сигнала: ${rows.length}`);
