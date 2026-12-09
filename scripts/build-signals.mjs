// Сигнали за по-дълбока проверка (повод за въпрос, не доказателство):
// 1) „Затворен кръг“: при един възложител група фирми, които се явяват заедно в обединения и печелят и поотделно;
// 2) „Обединение за една поръчка“: обединение (ДЗЗД), което има договори само при един възложител в кратък срок;
// 3) „Общински имоти към свързани лица“: решения на общинските съвети за продажба, наем или право на строеж в полза на
//    фирма, чийто управител/съдружник носи трите имена на общински съветник или длъжностно лице от същата община.
// Чете копието на договорите от scripts/build-risk.mjs (PROC_DUMP), data/tr, data/council и data/local/officials.
import { existsSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
const DUMP = process.env.PROC_DUMP || "/tmp/osz-proc.json";
const out = existsSync("data/proc/signals.json") ? JSON.parse(readFileSync("data/proc/signals.json", "utf8")) : {};
out.updated = new Date().toISOString().slice(0, 10);
const trShards = new Map();
const tr = (eik) => { const k = String(eik).slice(0, 2); if (!trShards.has(k)) { const f = `data/tr/${k}.json`; trShards.set(k, existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}); } return trShards.get(k)[String(eik).slice(0, 9)] ?? null; };
const v = (c) => c.contract_value_eur || 0;

if (existsSync(DUMP)) {
  const { C } = JSON.parse(readFileSync(DUMP, "utf8"));
  // Без грешни стойности и дубликати (data/proc/value-flags от build-analytics.mjs); рамковите са таван, не покупка.
  const VF = new Map();
  if (existsSync("data/proc/value-flags")) for (const f of readdirSync("data/proc/value-flags")) for (const [k, x] of Object.entries(JSON.parse(readFileSync(`data/proc/value-flags/${f}`, "utf8")))) VF.set(k, x);
  const rows = C.filter((c) => !/^(b:|d)/.test(VF.get(c.id) ?? "") && VF.get(c.id) !== "f").filter((c) => c.contract_date && c.contract_date >= "2020-01-01" && Array.isArray(c.supplier_eiks) && c.supplier_eiks.length);
  const nameOf = new Map();
  for (const c of rows) c.supplier_eiks.forEach((e, i) => { if (!nameOf.has(e)) nameOf.set(e, c.supplier_names?.[i] ?? e); });
  const CONS = /обединение|ДЗЗД|консорциум|дружество по закона/i, MEMBER = /участник|член на|клон\b/i;
  const isEntity = (e) => (CONS.test(nameOf.get(e) ?? "") && !MEMBER.test(nameOf.get(e) ?? "")) || (/^1[78]\d{7}$/.test(e) && !tr(e));

  // 1) Затворен кръг
  const byBuyer = new Map();
  for (const c of rows) { if (!byBuyer.has(c.buyer_eik)) byBuyer.set(c.buyer_eik, []); byBuyer.get(c.buyer_eik).push(c); }
  const clubs = [];
  for (const [b, cs] of byBuyer) {
    const multi = cs.filter((c) => c.supplier_eiks.length > 1);
    if (multi.length < 2) continue;
    const par = new Map(); const f = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    for (const c of multi) { const firms = c.supplier_eiks.filter((e) => !isEntity(e)); for (const e of firms) if (!par.has(e)) par.set(e, e); for (let i = 1; i < firms.length; i++) par.set(f(firms[i]), f(firms[0])); }
    const groups = new Map();
    for (const e of par.keys()) { const r = f(e); if (!groups.has(r)) groups.set(r, new Set()); groups.get(r).add(e); }
    const total = cs.reduce((s, c) => s + v(c), 0);
    for (const g of groups.values()) {
      if (g.size < 3) continue;
      const inv = cs.filter((c) => c.supplier_eiks.some((e) => g.has(e)));
      const val = inv.reduce((s, c) => s + v(c), 0);
      const consN = inv.filter((c) => c.supplier_eiks.length > 1).length;
      const soloWinners = new Set(inv.filter((c) => c.supplier_eiks.length === 1).map((c) => c.supplier_eiks[0]));
      if (val < 1e6 || !total || val / total < 0.25 || inv.length < 5 || consN < 2 || soloWinners.size < 2) continue;
      const members = [...g].map((e) => {
        const solo = inv.filter((c) => c.supplier_eiks.length === 1 && c.supplier_eiks[0] === e), cons = inv.filter((c) => c.supplier_eiks.length > 1 && c.supplier_eiks.includes(e));
        return { eik: e, name: nameOf.get(e), solo: solo.length, soloValue: Math.round(solo.reduce((s, c) => s + v(c), 0)), cons: cons.length, consValue: Math.round(cons.reduce((s, c) => s + v(c), 0)) };
      }).sort((a, z) => z.soloValue + z.consValue - a.soloValue - a.consValue);
      clubs.push({ buyer: b, buyerName: cs[0].buyer_name, total: Math.round(total), value: Math.round(val), share: +(val / total).toFixed(3), contracts: inv.length, consortia: consN, single: inv.filter((c) => c.offers_count === 1).length, from: inv.map((c) => c.contract_date).sort()[0], to: inv.map((c) => c.contract_date).sort().at(-1), members: members.slice(0, 12) });
    }
  }
  out.clubs = clubs.sort((a, z) => z.value - a.value).slice(0, 300);

  // 2) Обединение за една поръчка
  const ent = new Map();
  for (const c of rows) if (c.supplier_eiks.length > 1) for (const e of c.supplier_eiks) if (isEntity(e)) { if (!ent.has(e)) ent.set(e, []); ent.get(e).push(c); }
  // обединения, подписали договор сами (без членовете в записа)
  for (const c of rows) if (c.supplier_eiks.length === 1 && isEntity(c.supplier_eiks[0]) && CONS.test(nameOf.get(c.supplier_eiks[0]) ?? "")) { const e = c.supplier_eiks[0]; if (!ent.has(e)) ent.set(e, []); ent.get(e).push(c); }
  const spv = [];
  for (const [e, cs] of ent) {
    const ds = cs.map((c) => c.contract_date).sort(), buyers = new Set(cs.map((c) => c.buyer_eik));
    const span = (Date.parse(ds.at(-1)) - Date.parse(ds[0])) / 864e5;
    if (buyers.size !== 1 || span > 120) continue;
    const val = cs.reduce((s, c) => s + v(c), 0);
    if (val < 2e5) continue;
    const nm = nameOf.get(e) ?? "", yr = nm.match(/\b(20[12]\d)\b/)?.[1];
    const members = [...new Set(cs.flatMap((c) => c.supplier_eiks.filter((x) => x !== e && !isEntity(x))))].map((x) => ({ eik: x, name: nameOf.get(x) }));
    spv.push({ eik: e, name: nm, buyer: cs[0].buyer_eik, buyerName: cs[0].buyer_name, contracts: cs.length, value: Math.round(val), from: ds[0], to: ds.at(-1), single: cs.filter((c) => c.offers_count === 1).length, yearInName: yr && Math.abs(Number(ds[0].slice(0, 4)) - Number(yr)) <= 1 ? Number(yr) : null, members, ids: cs.slice(0, 5).map((c) => c.id) });
  }
  out.spv = spv.sort((a, z) => z.value - a.value).slice(0, 500);
  out.spvTotal = { n: spv.length, value: Math.round(spv.reduce((s, x) => s + x.value, 0)) };
}

// 3) Общински имоти към свързани лица
const norm = (s) => String(s ?? "").toUpperCase().replace(/[^А-ЯЁA-Z ]/g, " ").replace(/\s+/g, " ").trim();
const DISP = /продаж|продава|отда(?:ва|ване)\s+под\s+(?:наем|аренда)|право\s+на\s+(?:строеж|ползване|пристрояване|надстрояване)|суперфиц|замяна|безвъзмездно\s+(?:ползване|предоставяне)/i;
const NOBID = /без\s+(?:провеждане\s+на\s+)?(?:публичен\s+)?(?:търг|конкурс)|чл\.\s*14,?\s*ал\.\s*[67]/i;
const prop = [], propStats = {}, trWant = new Set();
for (const f of readdirSync("data/council").filter((x) => /^[A-Z]{3}\d\d\.json$/.test(x))) {
  const code = f.slice(0, 5);
  let C; try { C = JSON.parse(readFileSync(`data/council/${f}`, "utf8")); } catch { continue; }
  const people = new Map();
  const off = existsSync(`data/local/officials/${code}.json`) ? JSON.parse(readFileSync(`data/local/officials/${code}.json`, "utf8")).officials ?? [] : [];
  for (const o of off) if (o.name?.split(/\s+/).length >= 3) people.set(norm(o.name), { name: o.name, role: o.roleRaw ?? o.role });
  for (const d of C.decisions) for (const [n] of d.votes ?? []) if (n.split(/\s+/).length >= 3 && !people.has(norm(n))) people.set(norm(n), { name: n, role: "общински съветник" });
  let n = 0, nb = 0;
  for (const d of C.decisions) {
    const t = `${d.title ?? ""} ${d.text ?? ""}`;
    if (!DISP.test(t)) continue;
    n++; const noBid = NOBID.test(t); if (noBid) nb++;
    const eiks = [...new Set([...t.matchAll(/(?:ЕИК|БУЛСТАТ)[\s:№]*(\d{9})\b/gi)].map((m) => m[1]))];
    for (const e of eiks) {
      const r = tr(e); if (!r) { trWant.add(e); continue; }
      const ppl = [...(r.managers ?? []), ...(r.partners ?? []), ...(r.board ?? [])].map((x) => x.name).filter(Boolean);
      for (const p of ppl) { const m = people.get(norm(p)); if (m) prop.push({ code, muni: C.name, number: d.number, date: d.date, title: (d.title ?? "").slice(0, 220), url: d.url, noBid, firm: r.name, eik: e, person: m.name, role: m.role, tally: d.tally ?? null, voted: (d.votes ?? []).find(([vn]) => norm(vn) === norm(m.name))?.[1] ?? null }); }
    }
    // имот към физическо лице със същите три имена като съветник/длъжностно лице
    for (const m of t.matchAll(/(?:в полза на|купувач(?:а|ът)?|наемател(?:я|ят)?|приобретател(?:я|ят)?)\s*:?\s+([А-Я][а-я]+\s+[А-Я][а-я]+\s+[А-Я][а-я]+)/g)) { const p = people.get(norm(m[1])); if (p) prop.push({ code, muni: C.name, number: d.number, date: d.date, title: (d.title ?? "").slice(0, 220), url: d.url, noBid, firm: null, eik: null, person: p.name, role: p.role, tally: d.tally ?? null, voted: (d.votes ?? []).find(([vn]) => norm(vn) === norm(p.name))?.[1] ?? null }); }
  }
  if (n) propStats[code] = { name: C.name, disposals: n, noBid: nb };
}
const seen = new Set();
out.property = prop.filter((x) => { const k = `${x.code}|${x.number}|${x.date}|${x.person}`; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, z) => z.date.localeCompare(a.date));
out.propertyStats = propStats;
writeFileSync("data/proc/signals.json", JSON.stringify(out));
// Фирмите от решенията без данни от Търговския регистър: scripts/import-tr.py ги чете с предимство.
writeFileSync("data/tr/priority-council.json", JSON.stringify([...trWant].sort()));
console.log(`Сигнали: кръгове ${out.clubs?.length ?? "—"}, еднократни обединения ${out.spv?.length ?? "—"}, имоти към свързани лица ${out.property.length} (решения за разпореждане ${Object.values(propStats).reduce((s, x) => s + x.disposals, 0)})`);
