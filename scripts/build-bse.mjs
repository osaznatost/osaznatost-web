// Свързва дружествата от БФБ с нашите данни: обществени поръчки (като изпълнител), държавно/общинско участие (АППК),
// Търговски регистър. Пише data/bse/links.json и опашка data/tr/priority-bse.json за ЕИК без запис в ТР.
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
const J = (f) => JSON.parse(readFileSync(f, "utf8"));
const B = J("data/bse/companies.json");

const sup = new Map();
for (const f of readdirSync("data/proc/supplier-totals")) for (const [k, v] of Object.entries(J(`data/proc/supplier-totals/${f}`))) {
  const e = k.replace(/\D/g, "").slice(0, 9); if (e.length !== 9) continue;
  const x = sup.get(e) ?? [0, 0]; sup.set(e, [x[0] + (v[0] ?? 0), x[1] + (v[1] ?? 0)]);
}
const pub = new Map((J("data/public-companies.json").companies ?? []).filter((c) => c.eik).map((c) => [c.eik.slice(0, 9), c]));
const trCache = {};
const tr = (eik) => { const p = eik.slice(0, 2); trCache[p] ??= existsSync(`data/tr/${p}.json`) ? J(`data/tr/${p}.json`) : {}; return trCache[p][eik] ?? null; };

const links = {}; const missingTr = [];
for (const c of B.companies) {
  if (!c.eik) continue;
  const e = c.eik.slice(0, 9);
  const s = sup.get(e); const p = pub.get(e); const t = tr(e);
  if (!t) missingTr.push(e);
  links[e] = {
    proc: s ? { contracts: s[0], value: Math.round(s[1]) } : null,
    state: p ? { kind: p.kind, principal: p.principal !== "—" ? p.principal : null, url: p.url } : null,
    tr: t ? { managers: (t.managers ?? []).length + (t.board ?? []).length, capital: t.capital ?? null, town: t.town ?? null, activity: t.activity ?? null, status: t.status } : null,
  };
}
writeFileSync("data/bse/links.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), links }));
writeFileSync("data/tr/priority-bse.json", JSON.stringify([...new Set(missingTr)]));
const n = Object.values(links);
console.log(`БФБ връзки: ${n.length} дружества; с поръчки ${n.filter((x) => x.proc).length}; държавни/общински ${n.filter((x) => x.state).length}; в ТР ${n.filter((x) => x.tr).length} (липсват ${missingTr.length} → опашка за ТР)`);
