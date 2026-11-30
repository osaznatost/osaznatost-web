// Обобщение на прекратените процедури по възложители (от data/tender-cancel, scripts/import-ocds-cancel.mjs)
// → data/proc/buyer-cancel.json: { updated, from, to, median, buyers: { ЕИК: [обявени, прекратени изцяло, прекратени отчасти, [[номер, обявена, заглавие, прекратена]...последните 8]] } }.
// Броим само процедурите, обявени в обхвата (за тях знаем и обявяването, и прекратяването).
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const DIR = "data/tender-cancel";
const S = JSON.parse(readFileSync(`${DIR}/state.json`, "utf8"));
const B = new Map();
let minPub = null; // данните в ЦАИС ЕОП (OCDS) започват по-късно от FROM, затова „от“ е най-ранното обявяване

for (const f of readdirSync(DIR).filter((x) => /^\d\d\.json$/.test(x))) {
  for (const [tid, [eik, pub, lots, canc, title, cdate]] of Object.entries(JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")))) {
    if (!eik || !pub) continue;
    if (!minPub || pub < minPub) minPub = pub;
    const b = B.get(eik) ?? { n: 0, full: 0, part: 0, list: [] };
    b.n++;
    const all = canc.includes("*") || (lots.length > 0 && lots.every((l) => canc.includes(l)));
    if (all) b.full++; else if (canc.length) b.part++;
    if (all || canc.length) b.list.push([Number(tid), pub, title, cdate, all ? 1 : 0]);
    B.set(eik, b);
  }
}
const buyers = {};
const rates = [];
for (const [eik, b] of B) {
  b.list.sort((a, c) => String(c[3] ?? c[1]).localeCompare(String(a[3] ?? a[1])));
  buyers[eik] = [b.n, b.full, b.part, b.list.slice(0, 8)];
  if (b.n >= 10) rates.push(b.full / b.n);
}
rates.sort((a, b) => a - b);
const median = rates.length ? rates[Math.floor(rates.length / 2)] : null;
// Общината като възложител: „ОБЩИНА <име>“ от обявленията ↔ кода на общината.
const names = existsSync(`${DIR}/names.json`) ? JSON.parse(readFileSync(`${DIR}/names.json`, "utf8")) : {};
const norm = (x) => String(x ?? "").toUpperCase().replace(/[„“"'.]/g, "").replace(/\s*-\s*/g, " ").replace(/\s+/g, " ").trim();
const places = JSON.parse(readFileSync("data/places.json", "utf8"));
const byName = new Map();
for (const o of places.oblasts) for (const m of o.municipalities) byName.set(`ОБЩИНА ${norm(m.name)}`, [...(byName.get(`ОБЩИНА ${norm(m.name)}`) ?? []), m.code]);
const munis = {};
for (const [eik, nm] of Object.entries(names)) {
  const codes = byName.get(norm(nm));
  if (codes?.length !== 1 || !buyers[eik]) continue;
  const c = codes[0];
  if (!munis[c] || buyers[eik][0] > buyers[munis[c]][0]) munis[c] = eik; // при няколко ЕИК (клонове) — този с повече процедури
}
const out = { updated: new Date().toISOString().slice(0, 10), from: minPub ?? S.first, to: S.last, median, buyers, munis };
writeFileSync("data/proc/buyer-cancel.json", JSON.stringify(out));
console.log(`Общини: ${Object.keys(munis).length}; възложители: ${B.size}; медиана на прекратените (≥10 процедури): ${median == null ? "–" : (median * 100).toFixed(1) + "%"}; обхват ${minPub ?? S.first} – ${S.last}`);
