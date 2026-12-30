// Длъжниците към НАП по общини: публичният списък по чл. 182, ал. 3, т. 2 от ДОПК (data/proc/nap-debtors)
// + седалището на всяка фирма от Търговския регистър (data/tr). Изход: data/proc/nap-debtors/by-muni.json
// { asOf, total, located, munis: { CODE: { n, sum, max, over100k, top5, top: [[ЕИК, име, форма, сума, включен]] } } }.
// Длъжниците без прочетено седалище още не се броят никъде — затова пазим и колко са открити (located).
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const DIR = "data/proc/nap-debtors";
if (!existsSync(`${DIR}/index.json`)) process.exit(0);
const idx = JSON.parse(readFileSync(`${DIR}/index.json`, "utf8"));
const places = JSON.parse(readFileSync("data/places.json", "utf8")).oblasts;
const code = new Map();
for (const o of places) for (const m of o.municipalities) code.set(`${o.name}|${m.name}`, m.code);
const tr = new Map();
for (const f of readdirSync("data/tr").filter((x) => /^\d+\.json$/.test(x))) {
  for (const [e, v] of Object.entries(JSON.parse(readFileSync(`data/tr/${f}`, "utf8")))) {
    const m = (v.address ?? "").match(/Област:\s*([^,]+?),\s*Община:\s*(.+?)\s+Населено/);
    if (m) tr.set(e, code.get(`${m[1].trim()}|${m[2].trim()}`) ?? null);
  }
}
const munis = {};
let total = 0, located = 0;
for (const f of readdirSync(DIR).filter((x) => /^\d+\.json$/.test(x))) {
  for (const [eik, [name, form, sum, since]] of Object.entries(JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")))) {
    total++;
    const c = tr.get(eik.slice(0, 9));
    if (!c) continue;
    located++;
    const M = (munis[c] ??= { n: 0, sum: 0, max: 0, over100k: 0, rows: [] });
    M.n++; M.sum += sum; M.max = Math.max(M.max, sum); if (sum >= 100000) M.over100k++;
    M.rows.push([eik, name, form, Math.round(sum), since]);
  }
}
for (const M of Object.values(munis)) {
  M.rows.sort((a, b) => b[3] - a[3]);
  M.sum = Math.round(M.sum); M.max = Math.round(M.max);
  M.top5 = M.rows.slice(0, 5).reduce((s, r) => s + r[3], 0);
  M.top = M.rows.slice(0, 100);
  delete M.rows;
}
writeFileSync(`${DIR}/by-muni.json`, JSON.stringify({ asOf: idx.asOf, total, located, munis }));
console.log(`Длъжници по общини: ${located} от ${total} с известно седалище, в ${Object.keys(munis).length} общини`);
