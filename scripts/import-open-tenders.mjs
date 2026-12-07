// Текущи процедури от отворените данни на ЦАИС ЕОП (storage.eop.bg).
// Чете файловете „поръчки“ и „договори“ за последните BACK дни, решенията на КЗК (data/kzk.json)
// и прекратяванията (data/tender-cancel) и дава на всяка процедура състояние:
//   open      — отворена: срокът за оферти не е изтекъл;
//   suspended — спряна: има висяща жалба в КЗК;
//   closed    — затворена: срокът е изтекъл до CLOSED_DAYS дни назад, още няма договор и не е прекратена (оценка);
//   open включва и процедурите, в които поне една позиция още приема оферти.
//   mixed     — сложна: позиции в различно състояние (част с договор/прекратени), без отворена позиция.
// Изход: data/proc/open-tenders.json (отворени и спрени) и data/proc/closed-tenders.json (затворени и сложни).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const BACK = Number(process.env.BACK || 730);
const CLOSED_DAYS = Number(process.env.CLOSED_DAYS || 365);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const bg = (d) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
const url = (kind, d) => `https://storage.eop.bg/open-data-${iso(d)}/${encodeURIComponent(`Автоматично генерирани данни за ${kind}, публикувани в ЦАИС ЕОП на ${bg(d)}.json`)}`;

async function day(kind, d) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url(kind, d), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60000) });
      if (r.status === 404 || r.status === 403) return [];
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = JSON.parse((await r.text()).replace(/^﻿/, ""));
      return Array.isArray(j) ? j : [];
    } catch (e) {
      if (i === 2) { console.warn(kind, iso(d), e.message); return null; }
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
}

const num = (s) => { if (s == null || s === "") return null; const v = Number(String(s).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : null; };
const yes = (s) => /^да$/i.test(String(s ?? "").trim());
const clean = (s) => (s ? String(s).replace(/\s+/g, " ").trim() : null);
const eur = (x) => { const v = num(x.estimatedValue); return v == null ? null : (clean(x.currency) || "EUR") === "BGN" ? Math.round((v / 1.95583) * 100) / 100 : v; };

const today = new Date(); today.setUTCHours(0, 0, 0, 0);
const todayIso = iso(today);
const closedFrom = iso(new Date(today.getTime() - CLOSED_DAYS * 864e5));

// ---- поръчки и договори ----
const by = new Map();             // UNP|позиция → последното обявление
const withContract = new Set();   // UNP и UNP|позиция с договор
let files = 0, failed = 0;
const days = [];
for (let i = 0; i <= BACK; i++) days.push(new Date(today.getTime() - i * 864e5));
for (let i = 0; i < days.length; i += 8) {
  const chunk = days.slice(i, i + 8);
  const [P, C] = await Promise.all([Promise.all(chunk.map((d) => day("поръчки", d))), Promise.all(chunk.map((d) => day("договори", d)))]);
  for (const arr of P) {
    if (arr === null) { failed++; continue; }
    if (arr.length) files++;
    for (const x of arr) {
      const unp = clean(x.uniqueProcurementNumber);
      if (!unp) continue;
      const key = `${unp}|${x.lotIdentifier ?? ""}`;
      const prev = by.get(key);
      if (prev && prev.publicationDate >= x.publicationDate) { if (yes(x.isCancelled)) prev.isCancelled = "Да"; continue; }
      if (prev && yes(prev.isCancelled)) x.isCancelled = "Да";
      by.set(key, x);
    }
  }
  for (const arr of C) for (const c of arr ?? []) {
    const unp = clean(c.uniqueProcurementNumber);
    if (!unp) continue;
    withContract.add(unp);
    if (c.lotIdentifier) withContract.add(`${unp}|${c.lotIdentifier}`);
  }
}
if (failed > BACK / 3) { console.error(`Твърде много неуспешни дни: ${failed}`); process.exit(1); }

// ---- КЗК: висящи жалби и всички обжалвани УНП ----
const kzkPending = new Set(), kzkAny = new Set();
if (existsSync("data/kzk.json")) for (const k of JSON.parse(readFileSync("data/kzk.json", "utf8")).items ?? []) {
  if (!k.unp) continue;
  kzkAny.add(k.unp);
  if (k.outcome === "висящо") kzkPending.add(k.unp);
}

// ---- прекратени (OCDS): по tender_id → [ЕИК, дата, позиции, прекратени позиции, …] ----
const cancelShards = new Map();
const cancelled = (tid) => {
  if (!tid) return null;
  const k = String(Number(tid) % 100).padStart(2, "0");
  if (!cancelShards.has(k)) { const f = `data/tender-cancel/${k}.json`; cancelShards.set(k, existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}); }
  const r = cancelShards.get(k)[tid];
  return r ? { lots: r[2], gone: r[3] } : null;
};

// ---- събиране по процедура ----
const groups = new Map();
for (const x of by.values()) {
  const g = groups.get(x.uniqueProcurementNumber) ?? { parent: null, lots: [] };
  if (x.lotIdentifier == null) { if (!g.parent || g.parent.publicationDate < x.publicationDate) g.parent = x; } else g.lots.push(x);
  groups.set(x.uniqueProcurementNumber, g);
}
const dl = (x) => (x.submissionDeadline ? String(x.submissionDeadline).slice(0, 16) : null);

const open = [], closed = [];
const count = { open: 0, suspended: 0, closed: 0, mixed: 0 };
for (const [unp, g] of groups) {
  const base = g.parent ?? g.lots[0];
  if (g.parent && yes(g.parent.isCancelled)) continue;
  if (!g.lots.length && withContract.has(unp)) continue;      // има договор
  const c = cancelled(base.tenderId);
  if (c && c.lots && c.gone >= c.lots) continue;              // изцяло прекратена
  const units = g.lots.length ? g.lots : [base];
  const st = units.map((u) => {
    if (yes(u.isCancelled)) return "gone";
    if (g.lots.length && withContract.has(`${unp}|${u.lotIdentifier}`)) return "done";
    const d = dl(u);
    if (!d) return "unknown";
    return d.slice(0, 10) >= todayIso ? "open" : d.slice(0, 10) >= closedFrom ? "closed" : "old";
  });
  const live = st.filter((s) => s === "open" || s === "closed");
  if (!live.length) continue;                                  // приключено, прекратено или старо
  const finished = st.some((s) => s === "done" || s === "gone") || (c && c.gone > 0);
  // Отворена е, щом поне една позиция приема оферти (както в регистъра на ЦАИС ЕОП); сложна — позиции в различно състояние без отворена.
  let status = live.includes("open") ? "open" : finished ? "mixed" : "closed";
  if (kzkPending.has(unp)) status = "suspended";
  count[status]++;
  const liveUnits = units.filter((_, i) => st[i] === "open" || st[i] === "closed");
  const deadlines = liveUnits.map(dl).filter(Boolean).sort();
  const lotSum = liveUnits.reduce((s, x) => s + (eur(x) ?? 0), 0);
  const row = {
    unp, tid: base.tenderId ?? null, st: status,
    title: clean(base.subject),
    proc: clean(g.parent?.procedureType) || clean(base.procedureType),
    kind: clean(base.typeOfContract) || clean(g.lots.find((l) => l.typeOfContract)?.typeOfContract),
    cpv: clean(base.mainCpvCode), cpvD: clean(base.mainCpvDescription),
    value: g.lots.length ? (lotSum || (g.parent && eur(g.parent)) || null) : eur(base),
    deadline: deadlines.find((d) => d.slice(0, 10) >= todayIso) ?? deadlines.at(-1) ?? null,
    published: String(base.publicationDate ?? "").slice(0, 10),
    buyer: clean(base.buyerName), buyerEik: clean(base.buyerRegistryNumber),
    nuts: clean(base.executionPlaceNuts),
    eu: yes(base.isEuFunded), fw: yes(base.isFrameworkAgreement),
    changes: Number(base.changeNoticeCount) || 0,
    kzk: kzkAny.has(unp) || undefined,
    nLots: g.lots.length || undefined,
    lots: g.lots.length && status !== "closed" ? liveUnits.slice(0, 60).map((l) => ({ id: l.lotIdentifier, title: clean(l.lotTenderName), value: eur(l), deadline: dl(l) })) : undefined,
  };
  (status === "open" || status === "suspended" ? open : closed).push(row);
}
const byDeadline = (a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? "") || (b.value ?? 0) - (a.value ?? 0);
open.sort(byDeadline); closed.sort((a, b) => (b.deadline ?? "").localeCompare(a.deadline ?? ""));
mkdirSync("data/proc", { recursive: true });
// Всички процедури, обявени от 01.11.2026 (за сравнението „план ↔ реалност“, scripts/build-plan-match.mjs).
const RECENT = process.env.RECENT_FROM || "2026-11-01";
const recent = [];
for (const [unp, g] of groups) {
  const base = g.parent ?? g.lots[0];
  const pub = String(base.publicationDate ?? "").slice(0, 10);
  if (pub < RECENT) continue;
  const v = g.lots.length ? g.lots.reduce((a, x) => a + (eur(x) ?? 0), 0) || eur(base) : eur(base);
  recent.push([unp, base.tenderId ?? null, clean(base.buyerRegistryNumber), clean(base.buyerName), clean(base.subject), clean(base.mainCpvCode), v == null ? null : Math.round(v), pub, clean(g.parent?.procedureType) || clean(base.procedureType), clean(base.typeOfContract)]);
}
writeFileSync("data/proc/recent-procs.json", JSON.stringify({ from: RECENT, updated: todayIso, rows: recent }));
const meta = { updated: todayIso, back: BACK, closedDays: CLOSED_DAYS, files, count };
writeFileSync("data/proc/open-tenders.json", JSON.stringify({ ...meta, tenders: open }));
writeFileSync("data/proc/closed-tenders.json", JSON.stringify({ ...meta, tenders: closed }));
console.log(`дни с файл: ${files}, неуспешни: ${failed}, процедури: ${groups.size}, с договор (УНП): ${withContract.size}; ${JSON.stringify(count)}`);
