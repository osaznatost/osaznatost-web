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

// Обособените позиции идат като отделни записи; събираме ги под общата поръчка.
const groups = new Map();
for (const x of by.values()) {
  const g = groups.get(x.uniqueProcurementNumber) ?? { parent: null, lots: [] };
  if (x.lotIdentifier == null) { if (!g.parent || g.parent.publicationDate < x.publicationDate) g.parent = x; } else g.lots.push(x);
  groups.set(x.uniqueProcurementNumber, g);
}
const eur = (x) => { const v = num(x.estimatedValue); return v == null ? null : (clean(x.currency) || "EUR") === "BGN" ? Math.round((v / 1.95583) * 100) / 100 : v; };
const open = (x) => { const dl = x.submissionDeadline ? String(x.submissionDeadline).slice(0, 10) : null; return dl && dl >= todayIso && !yes(x.isCancelled); };
const out = [];
for (const [unp, g] of groups) {
  const base = g.parent ?? g.lots[0];
  const lots = g.lots.filter(open);
  if (g.lots.length ? !lots.length && !(g.parent && open(g.parent) && !g.lots.length) : !open(base)) continue;
  if (g.parent && yes(g.parent.isCancelled)) continue;
  const dls = (lots.length ? lots : [base]).map((x) => String(x.submissionDeadline).slice(0, 16)).sort();
  const lotSum = lots.reduce((s, x) => s + (eur(x) ?? 0), 0);
  out.push({
    unp,
    tid: base.tenderId ?? null,
    title: clean(base.subject),
    proc: clean(g.parent?.procedureType) || clean(base.procedureType),
    kind: clean(base.typeOfContract) || clean(g.lots.find((l) => l.typeOfContract)?.typeOfContract),
    cpv: clean(base.mainCpvCode),
    cpvD: clean(base.mainCpvDescription),
    value: (g.parent && eur(g.parent)) || (lotSum || null),
    deadline: dls[0],
    published: String(base.publicationDate ?? "").slice(0, 10),
    buyer: clean(base.buyerName),
    buyerEik: clean(base.buyerRegistryNumber),
    buyerType: clean(base.buyerType),
    nuts: clean(base.executionPlaceNuts),
    eu: yes(base.isEuFunded),
    fw: yes(base.isFrameworkAgreement),
    changes: Number(base.changeNoticeCount) || 0,
    lots: lots.length ? lots.map((l) => ({ id: l.lotIdentifier, title: clean(l.lotTenderName), value: eur(l), deadline: String(l.submissionDeadline).slice(0, 16) })) : undefined,
  });
}
out.sort((a, b) => a.deadline.localeCompare(b.deadline) || (b.value ?? 0) - (a.value ?? 0));
mkdirSync("data/proc", { recursive: true });
writeFileSync("data/proc/open-tenders.json", JSON.stringify({ updated: todayIso, back: BACK, files, rows, tenders: out }));
console.log(`дни с файл: ${files}, записи: ${rows}, поръчки: ${by.size}, отворени: ${out.length}, неуспешни дни: ${failed}`);
