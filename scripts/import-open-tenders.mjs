// Текущи (отворени) процедури от отворените данни на ЦАИС ЕОП (storage.eop.bg, файл „поръчки“ за всеки ден).
// Чете последните BACK дни, пази последното обявление за всяка поръчка/обособена позиция
// и оставя само тези със срок за оферти от днес нататък, които не са прекратени.
// Изход: data/proc/open-tenders.json
import { mkdirSync, writeFileSync } from "node:fs";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const BACK = Number(process.env.BACK || 200);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const bg = (d) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
const url = (d) => `https://storage.eop.bg/open-data-${iso(d)}/${encodeURIComponent(`Автоматично генерирани данни за поръчки, публикувани в ЦАИС ЕОП на ${bg(d)}.json`)}`;

async function day(d) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url(d), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60000) });
      if (r.status === 404 || r.status === 403) return [];
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return Array.isArray(j) ? j : [];
    } catch (e) {
      if (i === 2) { console.warn(iso(d), e.message); return null; }
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
}

const num = (s) => { if (s == null || s === "") return null; const v = Number(String(s).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : null; };
const yes = (s) => /^да$/i.test(String(s ?? "").trim());
const clean = (s) => (s ? String(s).replace(/\s+/g, " ").trim() : null);

const today = new Date(); today.setUTCHours(0, 0, 0, 0);
const todayIso = iso(today);
const by = new Map();
let files = 0, rows = 0, failed = 0;
const days = [];
for (let i = 0; i <= BACK; i++) days.push(new Date(today.getTime() - i * 864e5));
// по 6 дни наведнъж
for (let i = 0; i < days.length; i += 6) {
  const res = await Promise.all(days.slice(i, i + 6).map(day));
  for (const arr of res) {
    if (arr === null) { failed++; continue; }
    if (arr.length) files++;
    for (const x of arr) {
      rows++;
      const unp = clean(x.uniqueProcurementNumber);
      if (!unp) continue;
      const key = `${unp}|${x.lotIdentifier ?? ""}`;
      const prev = by.get(key);
      if (prev && prev.publicationDate >= x.publicationDate) {
        // по-старо обявление; запомни само прекратяване
        if (yes(x.isCancelled)) prev.isCancelled = "Да";
        continue;
      }
      if (prev && yes(prev.isCancelled)) x.isCancelled = "Да";
      by.set(key, x);
    }
  }
}
if (failed > BACK / 3) { console.error(`Твърде много неуспешни дни: ${failed}`); process.exit(1); }

const out = [];
for (const x of by.values()) {
  const dl = x.submissionDeadline ? String(x.submissionDeadline).slice(0, 10) : null;
  if (!dl || dl < todayIso) continue;
  if (yes(x.isCancelled)) continue;
  const value = num(x.estimatedValue);
  const cur = clean(x.currency) || "EUR";
  out.push({
    unp: x.uniqueProcurementNumber,
    tid: x.tenderId ?? null,
    lot: x.lotIdentifier ?? null,
    title: clean(x.subject),
    lotTitle: clean(x.lotTenderName),
    proc: clean(x.procedureType),
    kind: clean(x.typeOfContract),
    cpv: clean(x.mainCpvCode),
    cpvD: clean(x.mainCpvDescription),
    value: value == null ? null : cur === "BGN" ? Math.round((value / 1.95583) * 100) / 100 : value,
    deadline: String(x.submissionDeadline).slice(0, 16),
    published: String(x.publicationDate ?? "").slice(0, 10),
    buyer: clean(x.buyerName),
    buyerEik: clean(x.buyerRegistryNumber),
    buyerType: clean(x.buyerType),
    nuts: clean(x.executionPlaceNuts),
    eu: yes(x.isEuFunded),
    fw: yes(x.isFrameworkAgreement),
    changes: Number(x.changeNoticeCount) || 0,
    noFunds: yes(x.hasUnsecuredFunding),
  });
}
out.sort((a, b) => a.deadline.localeCompare(b.deadline) || (b.value ?? 0) - (a.value ?? 0));
mkdirSync("data/proc", { recursive: true });
writeFileSync("data/proc/open-tenders.json", JSON.stringify({ updated: todayIso, back: BACK, files, rows, tenders: out }));
console.log(`дни с файл: ${files}, записи: ${rows}, поръчки: ${by.size}, отворени: ${out.length}, неуспешни дни: ${failed}`);
