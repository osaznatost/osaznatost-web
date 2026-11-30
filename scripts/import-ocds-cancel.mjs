// Прекратени процедури по обявленията в ЦАИС ЕОП (OCDS): колко процедури е обявил всеки възложител
// и колко от тях (или от обособените им позиции) са прекратени без договор.
// Честото прекратяване е повод за въпрос (напр. прекратяване и ново обявяване, докато спечели „удобен“ участник),
// не доказателство: прекратяват се и процедури без оферти или с по-високи от бюджета оферти.
// Записва data/tender-cancel/{NN}.json: { tender_id: [възложител ЕИК, дата на обявяване, позиции, прекратени позиции, заглавие, дата на прекратяване] }
// и състояние в data/tender-cancel/state.json. Обхожда новите дни и назад до FROM на порции.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FROM = process.env.FROM ?? "2020-01-01";
const MAX_BACK = Number(process.env.MAX_BACK ?? 300);
const DIR = "data/tender-cancel", STATE = `${DIR}/state.json`;
const day = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => day(new Date(Date.parse(s) + n * 864e5));
const key = (d) => { const [y, m, dd] = d.split("-"); return `Автоматично генерирани данни за обявления, публикувани в ЦАИС ЕОП на ${dd}.${m}.${y} г., съгласно стандарт OCDS.json`; };
async function releases(d) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`https://storage.eop.bg/open-data-${d}/${encodeURIComponent(key(d))}`);
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return JSON.parse((await r.text()).replace(/^﻿/, "")).releases ?? [];
    } catch (e) { if (i === 3) { console.log(`${d}: ${e.message}`); return null; } await new Promise((s) => setTimeout(s, 1500 * (i + 1))); }
  }
}
mkdirSync(DIR, { recursive: true });
const S = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { first: null, last: null };
const shards = new Map();
const shard = (tid) => { const k = String(Number(tid) % 100).padStart(2, "0"); if (!shards.has(k)) { const f = `${DIR}/${k}.json`; shards.set(k, existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}); } return shards.get(k); };
// ЕИК на възложителя: идентификаторът на страната с роля buyer (9 или 13 цифри).
const NAMES = `${DIR}/names.json`;
const names = existsSync(NAMES) ? JSON.parse(readFileSync(NAMES, "utf8")) : {};
const buyerEik = (r) => {
  const p = (r.parties ?? []).find((x) => x.id === r.buyer?.id) ?? (r.parties ?? []).find((x) => x.roles?.includes("buyer"));
  const e = String(p?.identifier?.id ?? "").replace(/\D/g, "") || null;
  if (e && !names[e]) names[e] = p?.identifier?.legalName ?? p?.name ?? r.buyer?.name ?? null;
  return e;
};

const yesterday = addDays(day(new Date()), -1);
const days = [];
if (!S.last) { S.last = addDays(yesterday, -1); S.first = yesterday; }
for (let d = addDays(S.last, 1); d <= yesterday; d = addDays(d, 1)) days.push(d);
// RESCAN_FROM=ГГГГ-ММ-ДД: прочита отново вече прочетените дни (напр. за имената на възложителите); записите са идемпотентни.
if (process.env.RESCAN_FROM) for (let d = process.env.RESCAN_FROM; d <= S.last && days.length < MAX_BACK; d = addDays(d, 1)) days.push(d);
let back = 0;
for (let d = addDays(S.first, -1); d >= FROM && back < MAX_BACK; d = addDays(d, -1), back++) days.push(d);

let n = 0; const failed = [];
for (let i = 0; i < days.length; i += 6) {
  const part = days.slice(i, i + 6);
  const got = await Promise.all(part.map(releases));
  got.forEach((rel, k) => {
    if (rel === null) { failed.push(part[k]); return; }
    for (const r of rel) {
      const t = r.tender, tid = t?.id;
      if (!tid || !/^\d+$/.test(tid)) continue;
      const S2 = shard(tid), tags = r.tag ?? [];
      // [ЕИК, дата на обявяване, [позиции], [прекратени позиции], заглавие, дата на прекратяване]
      const cur = S2[tid] ?? [null, null, [], [], null, null];
      const be = buyerEik(r);
      cur[0] ??= be;
      cur[4] ??= (t.title ?? "").slice(0, 200) || null;
      for (const l of t.lots ?? []) if (l.id && !cur[2].includes(l.id)) cur[2].push(l.id);
      if (tags.includes("tender")) { const d = String(r.date ?? "").slice(0, 10); if (d && (!cur[1] || d < cur[1])) cur[1] = d; }
      let cancelled = false;
      for (const a of r.awards ?? []) {
        if (a.status !== "unsuccessful") continue;
        for (const l of a.relatedLots?.length ? a.relatedLots : ["*"]) if (!cur[3].includes(l)) { cur[3].push(l); cancelled = true; }
      }
      if (t.status === "cancelled" || t.status === "unsuccessful") { if (!cur[3].includes("*")) { cur[3].push("*"); cancelled = true; } }
      if (cancelled) { const d = String(r.date ?? "").slice(0, 10); if (d && (!cur[5] || d > cur[5])) cur[5] = d; }
      S2[tid] = cur; n++;
    }
  });
}
const ok = days.filter((d) => !failed.includes(d));
const fwd = ok.filter((d) => d > S.last).sort(), bwd = ok.filter((d) => d < S.first).sort();
for (const d of fwd) { if (d === addDays(S.last, 1)) S.last = d; }
for (const d of bwd.reverse()) { if (d === addDays(S.first, -1)) S.first = d; }
for (const [k, v] of shards) writeFileSync(`${DIR}/${k}.json`, JSON.stringify(v));
writeFileSync(STATE, JSON.stringify(S));
writeFileSync(NAMES, JSON.stringify(names));
console.log(`Дни: ${ok.length} (неуспешни ${failed.length}); обявления: ${n}; обхват ${S.first} – ${S.last}`);
