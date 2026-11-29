// Големи дарители (над 10 000 €) ↔ хора във фирми с обществени поръчки — ВЪЗМОЖНИ съвпадения само по име.
// ЕРИК дава две имена (без бащино и без ЕГН), затова: съвпадение по собствено и фамилно име с управител, съдружник,
// едноличен собственик или действителен собственик на фирма-изпълнител. Пропускаме имена с повече от 3 такива души
// в страната (твърде често име). Резултатът е повод за проверка, не доказателство. Изход: data/erik/donor-firms.json
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const MIN = Number(process.env.MIN ?? 10000);
const J = (p) => JSON.parse(readFileSync(p, "utf8"));
const E = J("data/erik/donations.json");
const key2 = (n) => { const w = String(n ?? "").toUpperCase().replace(/[^А-ЯЁA-Z\s-]/g, " ").split(/\s+/).filter(Boolean); return w.length >= 2 ? `${w[0]} ${w.at(-1)}` : null; };

const donors = new Map();
for (const e of E.elections) for (const p of e.participants) for (const b of p.big) if ((b[1] ?? 0) >= MIN) {
  const k = key2(b[0]); if (!k) continue;
  const d = donors.get(k) ?? { name: b[0], total: 0, gifts: [] };
  d.total += b[1]; d.gifts.push({ to: p.name, eur: b[1], date: b[2], election: e.name });
  donors.set(k, d);
}
const sup = new Map();
for (const f of readdirSync("data/proc/supplier-totals")) for (const [k, v] of Object.entries(J(`data/proc/supplier-totals/${f}`))) { const e = k.replace(/\D/g, "").slice(0, 9); if (e.length === 9) sup.set(e, (sup.get(e) ?? 0) + (v[1] ?? 0)); }

const people = new Map(); // key2 → Map(пълно име → [{eik, firm, role}])
const ROLE = { managers: "управител", board: "в управата", partners: "съдружник", owner: "собственик", ubo: "действителен собственик", procurator: "прокурист" };
for (const f of readdirSync("data/tr").filter((f) => f.endsWith(".json"))) for (const [eik, t] of Object.entries(J(`data/tr/${f}`))) {
  if (!sup.has(eik.slice(0, 9))) continue;
  for (const [r, lbl] of Object.entries(ROLE)) for (const x of t[r] ?? []) {
    if (x.eik) continue;
    const k = key2(x.name); if (!k || !donors.has(k)) continue;
    const full = x.name.toUpperCase().replace(/\s+/g, " ").trim();
    const m = people.get(k) ?? new Map(); const arr = m.get(full) ?? []; if (!arr.some((a) => a.eik === eik && a.role === lbl)) arr.push({ eik, firm: t.name, role: lbl, total: Math.round(sup.get(eik.slice(0, 9))) }); m.set(full, arr); people.set(k, m);
  }
}
const out = {};
for (const [k, d] of donors) {
  const m = people.get(k); if (!m || m.size > 3) continue;
  out[d.name] = { total: d.total, gifts: d.gifts, people: [...m.entries()].map(([full, firms]) => ({ full, firms })) };
}
writeFileSync("data/erik/donor-firms.json", JSON.stringify({ min: MIN, note: "Съвпадение само по собствено и фамилно име (ЕРИК не публикува бащино име). Не е доказано, че е същият човек.", items: out }));
console.log(`Дарители над ${MIN} €: ${donors.size}; с възможно съвпадение: ${Object.keys(out).length}`);
for (const [n, x] of Object.entries(out)) console.log(n, x.total, "→", x.people.map((p) => `${p.full} (${p.firms.map((f) => f.firm + " " + f.role).join("; ")})`).join(" | "));
