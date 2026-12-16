// Фирми по Търговския регистър, които не се виждат в последната декларация на депутата (КПК / Сметна палата).
// Само повод за въпрос, не доказателство: декларацията може да е по-стара от ролята, името на фирмата да е изписано
// иначе или ролята да не подлежи на деклариране. Затова: сравняваме само роли, започнали ПРЕДИ датата на декларацията,
// и имена след нормализиране (без кавички и правна форма, латиница → кирилица).
// Пише data/declarations/undeclared.json: { "mp-<id>": { decl: {date, file, year} | null (няма декларация), firms: [{eik, name, roles}] } }
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
const J = (f) => JSON.parse(readFileSync(f, "utf8"));
const LAT = { A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
const FORMS = new Set(["ЕООД", "ООД", "ЕАД", "АД", "ЕТ", "КД", "КДА", "СД", "ДЗЗД", "АДСИЦ", "ЛТД", "ГМБХ", "LTD", "EOOD", "OOD"]);
const TR2 = [["SHT", "Щ"], ["SH", "Ш"], ["CH", "Ч"], ["ZH", "Ж"], ["TS", "Ц"], ["YU", "Ю"], ["YA", "Я"]];
const TR1 = { A: "А", B: "Б", C: "К", D: "Д", E: "Е", F: "Ф", G: "Г", H: "Х", I: "И", J: "Й", K: "К", L: "Л", M: "М", N: "Н", O: "О", P: "П", Q: "К", R: "Р", S: "С", T: "Т", U: "У", V: "В", W: "В", X: "КС", Y: "И", Z: "З" };
const tr = (s) => { let t = String(s ?? "").toUpperCase(); for (const [a, b] of TR2) t = t.replaceAll(a, b); return t.replace(/[A-Z]/g, (c) => TR1[c]); };
const norm = (s) => tr(String(s ?? "").toUpperCase().replace(/[ABCEHKMOPTXY]/g, (c) => LAT[c])).replace(/[^0-9А-ЯЁ]+/g, " ").trim().split(" ").filter((w) => w && !FORMS.has(w)).join(" ");
const pname = (s) => String(s ?? "").toUpperCase().replace(/\s+/g, " ").trim();
const iso = (d) => { const m = String(d ?? "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : ""; };

// Последната декларация на всяко лице (по дата), сред всички години
// Ако няма декларация като депутат, ползваме последната декларация на същото лице на друга длъжност (министър, съветник…).
const decl = new Map(), declAny = new Map();
for (const f of readdirSync("data/declarations").filter((f) => /^\d{4}[a-z0-9_]*\.json$/.test(f))) {
  let d; try { d = J(`data/declarations/${f}`); } catch { continue; }
  for (const p of d.people ?? []) {
    const k = pname(p.name), dt = iso(p.date);
    const rec = { date: dt, file: p.file, year: d.year ?? f.replace(".json", ""), pos: p.pos ?? null, cos: new Set((p.items ?? []).map((i) => norm(i.co)).filter(Boolean)) };
    const M = /народ/i.test(`${p.pos} ${p.cat}`) ? decl : declAny;
    const cur = M.get(k);
    if (!cur || dt > cur.date) M.set(k, rec);
  }
}
const MP = existsSync("data/tr-links/MP.json") ? J("data/tr-links/MP.json") : {};
const out = {};
let n = 0, nodecl = 0;
for (const [slug, p] of Object.entries(MP)) {
  const d = decl.get(pname(p.name)) ?? declAny.get(pname(p.name));
  // Търсенето в регистъра е по три имена: при много фирми най-вероятно има съименници — тогава не сигнализираме.
  const current = (p.firms ?? []).filter((f) => f.status !== 0 && (f.mine ?? []).some((m) => !m.to));
  if (current.length > 3) continue;
  // Няма нито една декларация на името в публичния регистър: отбелязваме текущите фирми отделно („без декларация“).
  if (!d) {
    if (/народен представител/i.test(p.role ?? "") && current.length) {
      out[slug] = { decl: null, firms: current.map((f) => { const r = (f.mine ?? []).filter((m) => !m.to); return { eik: f.eik, name: f.name, roles: [...new Set(r.map((x) => x.role))], from: r.map((x) => x.from).filter(Boolean).sort()[0] ?? null }; }) };
      n += current.length; nodecl++;
    }
    continue;
  }
  const miss = [];
  for (const f of p.firms ?? []) {
    const roles = (f.mine ?? []).filter((m) => !m.to && (!m.from || m.from <= d.date));
    if (!roles.length || f.status === 0) continue;
    const k = norm(f.name);
    if (!k || d.cos.has(k) || [...d.cos].some((c) => c && (c.includes(k) || k.includes(c)))) continue;
    miss.push({ eik: f.eik, name: f.name, roles: [...new Set(roles.map((r) => r.role))], from: roles.map((r) => r.from).filter(Boolean).sort()[0] ?? null });
  }
  if (miss.length) { out[slug] = { decl: { date: d.date, file: d.file, year: d.year, pos: decl.has(pname(p.name)) ? null : d.pos }, firms: miss }; n += miss.length; }
}
writeFileSync("data/declarations/undeclared.json", JSON.stringify({ note: "Фирми по Търговския регистър (роля преди датата на декларацията, без край), които не намираме в последната декларация. Повод за въпрос, не доказателство.", updated: new Date().toISOString().slice(0, 10), items: out }));
console.log(`Депутати с несъвпадения: ${Object.keys(out).length} (от тях без открита декларация: ${nodecl}), фирми: ${n}; декларации: ${decl.size}`);
