// Земеделски субсидии по общини + възможни връзки с местната власт.
// Вход: data/dfz/subsidies-<година>.json (scripts/fetch-dfz.mjs; само юридически лица над прага, в лева),
//       data/places.json, data/tr-links/<код>.json (фирми на кмета, зам.-кметовете и съветниците от Търговския регистър).
// ДФЗ не публикува ЕИК и реже имената до 35 знака, затова връзката е само по име + община: „възможно съвпадение по име“.
// Изход: data/dfz/munis.json — { years, updated, munis: { код: { [година]: { n, total, top: [[име, общо €, ЕФГЗ €, ЕЗФРСР+НБ €]] } } },
//        links: [{ code, year, name, eur, eik, firm, person, slug, role }] }
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const BGN = 1.95583;
const norm = (s) => String(s ?? "").toUpperCase().replace(/Ѝ/g, "И").replace(/[„“"'`.,()\-–_/\\]/g, " ")
  .replace(/\b(ЕООД|ООД|ЕАД|АД|ЕТ|КД|КДА|СД|ДЗЗД|ЗК|ЗПК|КООПЕРАЦИЯ|OOD|EOOD|LTD)\b/g, " ").replace(/\s+/g, " ").trim();
const places = JSON.parse(readFileSync("data/places.json", "utf8"));
const OBL = (o) => (o === "София (столица)" ? "София (столица)" : o === "София (област)" ? "София" : o);
const codeOf = new Map();
for (const o of places.oblasts) for (const m of o.municipalities) codeOf.set(`${o.name}|${m.name}`.toUpperCase(), m.code);

const files = existsSync("data/dfz") ? readdirSync("data/dfz").filter((f) => /^subsidies-\d{4}\.json$/.test(f)) : [];
const years = files.map((f) => Number(f.match(/\d{4}/)[0])).sort();
const munis = {}, unmatched = new Set();
const byMuni = new Map(); // код → [[година, име, общо €]]
for (const y of years) {
  const d = JSON.parse(readFileSync(`data/dfz/subsidies-${y}.json`, "utf8"));
  for (const [name, obl, mun, efgz, ezf, nb, total] of d.rows) {
    const code = codeOf.get(`${OBL(obl)}|${mun}`.toUpperCase()) ?? codeOf.get(`${OBL(obl)}|${mun.replace(/-/g, " ")}`.toUpperCase());
    if (!code) { unmatched.add(`${obl}|${mun}`); continue; }
    const e = (x) => Math.round(x / BGN);
    const m = (munis[code] ??= {}), Y = (m[y] ??= { n: 0, total: 0, top: [] });
    Y.n++; Y.total += e(total); Y.top.push([name, e(total), e(efgz), e(ezf + nb)]);
    byMuni.set(code, [...(byMuni.get(code) ?? []), [y, name, e(total)]]);
  }
}
for (const m of Object.values(munis)) for (const Y of Object.values(m)) { Y.top.sort((a, b) => b[1] - a[1]); Y.top = Y.top.slice(0, 40); }

// Фирми на местната власт в същата община, със същото име (без правната форма)
const links = [];
for (const [code, rows] of byMuni) {
  const f = `data/tr-links/${code}.json`;
  if (!existsSync(f)) continue;
  const off = JSON.parse(readFileSync(f, "utf8"));
  const firms = new Map();
  for (const [slug, p] of Object.entries(off)) for (const fm of p.firms ?? []) {
    const k = norm(fm.name);
    if (k.length < 4) continue;
    firms.set(k, [...(firms.get(k) ?? []), { eik: fm.eik, firm: fm.name, person: p.name, slug, role: p.role }]);
  }
  for (const [y, name, eur] of rows) {
    const k = norm(name);
    // името в ДФЗ е отрязано до 35 знака: съвпадение при еднакво име или при отрязано начало на дълго име
    const hits = firms.get(k) ?? (name.length >= 34 ? [...firms].filter(([fk]) => fk.startsWith(k) && k.length >= 20).flatMap(([, v]) => v) : []);
    for (const h of hits) links.push({ code, year: y, name, eur, ...h });
  }
}
writeFileSync("data/dfz/munis.json", JSON.stringify({ years, updated: new Date().toISOString().slice(0, 10), munis, links, unmatched: [...unmatched] }));
console.log(`ДФЗ: ${years.join(", ")}; общини: ${Object.keys(munis).length}; връзки с местната власт: ${links.length}; несъвпаднали общини: ${unmatched.size}`);
