// Анализи върху всички договори: качество на стойностите, концентрация на изпълнителите (HHI),
// сравнение на стойността в рамките на сектора (CPV) и обобщения по области и общини.
// Чете копието, оставено от scripts/build-risk.mjs (PROC_DUMP), за да не чете базата втори път.
// Записва: data/proc/analytics.json, data/proc/buyer-hhi.json, data/proc/value-flags/NN.json
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const DUMP = process.env.PROC_DUMP || "/tmp/osz-proc.json";
if (!existsSync(DUMP)) { console.log("Няма копие на договорите — пропускам."); process.exit(0); }
const { C, B } = JSON.parse(readFileSync(DUMP, "utf8"));
const buyers = new Map(B.map((b) => [b.eik, b]));
const today = new Date().toISOString().slice(0, 10);
const from3 = `${Number(today.slice(0, 4)) - 3}${today.slice(4)}`;

// ---------- 1. Качество на стойностите ----------
// f — рамково споразумение (стойността е таван, не покупка): не влиза в сумите.
// b — вероятно грешна стойност: над 2 млрд. €, над 20 пъти прогнозата (и над 1 млн. €),
//     или под 1/500 от прогнозата при прогноза над 100 000 € (вероятно единична цена).
// d — същият договор е публикуван повече от веднъж: брои се само първият.
const flag = new Map();
const seen = new Map();
const sorted = [...C].sort((a, b) => String(a.id).localeCompare(String(b.id), "en", { numeric: true }));
for (const c of sorted) {
  const v = c.contract_value_eur ?? 0, e = c.estimated_value_eur ?? 0;
  if (c.is_framework) { flag.set(c.id, "f"); continue; }
  if (v >= 2e9) { flag.set(c.id, "b:huge"); continue; }
  if (e > 0 && v > e * 20 && v > 1e6) { flag.set(c.id, "b:over"); continue; }
  if (e > 1e5 && v > 0 && v < e / 500) { flag.set(c.id, "b:unit"); continue; }
  if (c.contract_number && v > 0) {
    const k = `${c.buyer_eik}|${String(c.contract_number).trim().toLowerCase()}|${(c.supplier_eiks ?? []).join(",")}|${Math.round(v)}`;
    if (seen.has(k)) { flag.set(c.id, "d"); continue; }
    seen.set(k, c.id);
  }
}
const clean = (c) => (flag.has(c.id) ? 0 : Math.max(0, c.contract_value_eur ?? 0));
const q = { f: [0, 0], b: [0, 0], d: [0, 0] };
for (const c of C) { const fl = flag.get(c.id); if (fl) { const k = fl[0]; q[k][0]++; q[k][1] += c.contract_value_eur ?? 0; } }

rmSync("data/proc/value-flags", { recursive: true, force: true });
mkdirSync("data/proc/value-flags", { recursive: true });
const shards = {};
for (const [id, fl] of flag) { const n = Number(String(id).split("|")[0]) || 0; const k = String(n % 20).padStart(2, "0"); (shards[k] ??= {})[id] = fl; }
for (let i = 0; i < 20; i++) { const k = String(i).padStart(2, "0"); writeFileSync(`data/proc/value-flags/${k}.json`, JSON.stringify(shards[k] ?? {})); }

// ---------- 2. Концентрация (HHI) по възложител, последните 3 години ----------
const byBuyer = new Map();
for (const c of C) {
  const v = clean(c);
  if (!v || !c.contract_date || c.contract_date < from3 || !c.buyer_eik) continue;
  const b = byBuyer.get(c.buyer_eik) ?? { name: c.buyer_name, n: 0, total: 0, sup: new Map() };
  b.n++; b.total += v;
  const ks = (c.supplier_eiks ?? []).length ? c.supplier_eiks : [c.supplier_names?.[0] ?? "?"];
  ks.forEach((k, i) => { const s = b.sup.get(k) ?? { v: 0, name: c.supplier_names?.[i] ?? k }; s.v += v / ks.length; b.sup.set(k, s); });
  byBuyer.set(c.buyer_eik, b);
}
const hhiMap = {};
const hhiRows = [];
for (const [eik, b] of byBuyer) {
  if (b.n < 10 || b.total <= 0) continue;
  let h = 0, top = null;
  for (const [k, s] of b.sup) { const sh = s.v / b.total; h += sh * sh; if (!top || s.v > top.v) top = { eik: k, ...s }; }
  hhiMap[eik] = [Math.round(h * 1000), b.n, Math.round((top.v / b.total) * 1000), top.eik, top.name, Math.round(b.total), b.sup.size];
  const geo = buyers.get(eik);
  hhiRows.push({ eik, name: b.name, n: b.n, value: Math.round(b.total), suppliers: b.sup.size, hhi: Math.round(h * 1000) / 1000, top: { eik: top.eik, name: top.name, share: Math.round((top.v / b.total) * 1000) / 1000 }, muni: geo?.municipality ?? null, oblast: geo?.oblast ?? null });
}
const hhiHigh = hhiRows.filter((r) => r.hhi >= 0.25).sort((a, b) => b.value - a.value);
writeFileSync("data/proc/buyer-hhi.json", JSON.stringify({ updated: today, from: from3, buyers: hhiMap }));

// ---------- 3. Стойност спрямо сектора (CPV раздел, 2 цифри) ----------
const sect = new Map();
for (const c of C) { const v = clean(c); const d = String(c.cpv ?? "").slice(0, 2); if (v > 0 && /^\d\d$/.test(d)) (sect.get(d) ?? sect.set(d, []).get(d)).push(v); }
const cpvPct = {};
for (const [d, arr] of sect) {
  if (arr.length < 30) continue;
  arr.sort((a, b) => a - b);
  cpvPct[d] = { n: arr.length, p: Array.from({ length: 99 }, (_, i) => Math.round(arr[Math.floor(((i + 1) / 100) * (arr.length - 1))])) };
}

// ---------- 4. По области и общини (чисти суми) ----------
const ob = new Map(), mu = new Map();
let nat = { n: 0, value: 0, single: 0, withOffers: 0, direct: 0 };
const NO_COMP = /договаряне без|пряко договаряне|без предварително обявление|без публикуване/i;
for (const c of C) {
  const v = clean(c);
  if (flag.has(c.id)) continue;
  const g = buyers.get(c.buyer_eik);
  const add = (m, k, extra) => { if (!k) return; const r = m.get(k) ?? { n: 0, value: 0, single: 0, withOffers: 0, direct: 0, buyers: new Set(), ...extra }; r.n++; r.value += v; if (c.offers_count != null) { r.withOffers++; if (c.offers_count === 1) r.single++; } if (NO_COMP.test(c.procedure_type ?? "")) r.direct++; r.buyers.add(c.buyer_eik); m.set(k, r); };
  add(ob, g?.oblast); add(mu, g?.municipality_code, { name: g?.municipality, oblast: g?.oblast });
  nat.n++; nat.value += v; if (c.offers_count != null) { nat.withOffers++; if (c.offers_count === 1) nat.single++; } if (NO_COMP.test(c.procedure_type ?? "")) nat.direct++;
}
const out = (r) => ({ n: r.n, value: Math.round(r.value), single: r.withOffers ? Math.round((r.single / r.withOffers) * 1000) / 1000 : null, direct: r.n ? Math.round((r.direct / r.n) * 1000) / 1000 : null, buyers: r.buyers?.size });
// ---------- 5. Във времето (по години и месеци) и дял на стойността с една оферта ----------
const yr = new Map(), mo = new Map();
let natSingleV = 0, natKnownV = 0;
for (const c of C) {
  if (flag.has(c.id) || !c.contract_date) continue;
  const v = clean(c), y = c.contract_date.slice(0, 4), m = c.contract_date.slice(0, 7);
  if (y < "2020") continue;
  for (const [map, k] of [[yr, y], [mo, m]]) { const r = map.get(k) ?? { n: 0, value: 0, sv: 0, kv: 0 }; r.n++; r.value += v; if (c.offers_count != null) { r.kv += v; if (c.offers_count === 1) r.sv += v; } map.set(k, r); }
  if (c.offers_count != null) { natKnownV += v; if (c.offers_count === 1) natSingleV += v; }
}
const series = (m) => [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, r]) => ({ k, n: r.n, value: Math.round(r.value), singleV: r.kv ? Math.round((r.sv / r.kv) * 1000) / 1000 : null }));

// ---------- 6. Потоци: възложител → сектор → изпълнител ----------
const fl = new Map();
for (const c of C) {
  const v = clean(c); if (!v || !c.buyer_eik) continue;
  const d = String(c.cpv ?? "").slice(0, 2);
  const ks = (c.supplier_eiks ?? []).length ? c.supplier_eiks : [""];
  ks.forEach((e, i) => { const k = `${c.buyer_eik}|${d}|${e}`; const r = fl.get(k) ?? { b: c.buyer_name, s: c.supplier_names?.[i] ?? e, n: 0, v: 0 }; r.n++; r.v += v / ks.length; fl.set(k, r); });
}
const flows = [...fl].sort((a, b) => b[1].v - a[1].v).slice(0, 150).map(([k, r]) => { const [b, d, s] = k.split("|"); return { b, bn: r.b, d, s, sn: r.s, n: r.n, v: Math.round(r.v) }; });

const oblasts = [...ob].map(([k, r]) => ({ oblast: k, ...out(r) })).sort((a, b) => b.value - a.value);
const munis = Object.fromEntries([...mu].map(([k, r]) => [k, { name: r.name, oblast: r.oblast, ...out(r) }]));

// ---------- 7. Класации на възложители и изпълнители (чисти стойности) ----------
const rb = new Map(), rs = new Map();
for (const c of C) {
  const v = clean(c);
  if (c.buyer_eik) { const r = rb.get(c.buyer_eik) ?? { name: c.buyer_name, n: 0, v: 0, s: 0, k: 0, sup: new Set(), last: "" }; r.n++; r.v += v; if (c.offers_count != null) { r.k++; if (c.offers_count === 1) r.s++; } (c.supplier_eiks ?? []).forEach((e) => r.sup.add(e)); if ((c.contract_date ?? "") > r.last) r.last = c.contract_date; rb.set(c.buyer_eik, r); }
  const ks = c.supplier_eiks ?? [];
  ks.forEach((e, i) => { if (!e) return; const r = rs.get(e) ?? { name: c.supplier_names?.[i] ?? e, n: 0, v: 0, s: 0, k: 0, sup: new Set(), last: "" }; r.n++; r.v += v / ks.length; if (c.offers_count != null) { r.k++; if (c.offers_count === 1) r.s++; } if (c.buyer_eik) r.sup.add(c.buyer_eik); if ((c.contract_date ?? "") > r.last) r.last = c.contract_date; rs.set(e, r); });
}
const rank = (m, geo) => [...m].sort((a, b) => b[1].v - a[1].v).slice(0, 3000).map(([eik, r]) => { const g = geo ? buyers.get(eik) : null; return [eik, r.name, r.n, Math.round(r.v), r.k ? Math.round((r.s / r.k) * 1000) / 1000 : null, r.sup.size, r.last, g?.municipality ?? null, g?.oblast ?? null]; });
writeFileSync("data/proc/rankings.json", JSON.stringify({ updated: today, buyersTotal: rb.size, suppliersTotal: rs.size, buyers: rank(rb, true), suppliers: rank(rs, false) }));

writeFileSync("data/proc/analytics.json", JSON.stringify({
  updated: today, from3, contracts: C.length,
  quality: { framework: { n: q.f[0], value: Math.round(q.f[1]) }, bad: { n: q.b[0], value: Math.round(q.b[1]) }, dup: { n: q.d[0], value: Math.round(q.d[1]) } },
  national: out(nat),
  hhiHigh: hhiHigh.slice(0, 300), hhiCounted: hhiRows.length, hhiHighCount: hhiHigh.length,
  cpvPct, oblasts, munis,
  singleValueShare: natKnownV ? Math.round((natSingleV / natKnownV) * 1000) / 1000 : null,
  years: series(yr), months: series(mo).slice(-36), flows,
}));
console.log(`договори ${C.length}; рамкови ${q.f[0]}, грешни ${q.b[0]}, двойни ${q.d[0]}; HHI≥0.25: ${hhiHigh.length}/${hhiRows.length}; CPV раздели ${Object.keys(cpvPct).length}; области ${oblasts.length}, общини ${Object.keys(munis).length}`);
