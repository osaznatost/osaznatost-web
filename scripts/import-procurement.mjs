// Импорт на договори и анекси от отворените данни на ЦАИС ЕОП (storage.eop.bg) в Supabase.
// Пуска се от GitHub Actions. Нужни тайни: SUPABASE_URL, SUPABASE_SECRET_KEY.
//
// По подразбиране продължава от последния внесен ден (таблица proc_import_state)
// и внася най-много MAX_DAYS дни на едно пускане, за да не изтече времето на задачата.
// Ръчно: node scripts/import-procurement.mjs 2025-01-01 2025-03-31

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;
if (!URL_ || !KEY) throw new Error("Липсват SUPABASE_URL или SUPABASE_SECRET_KEY");

const START = "2025-01-01";               // откъдето започва историята при първото пускане
const MAX_DAYS = Number(process.env.MAX_DAYS ?? 500);
const EOP = "https://storage.eop.bg";

const HEAD = { apikey: KEY, "Content-Type": "application/json" };

const fileKey = (kind, day) => {
  const [y, m, d] = day.split("-");
  return `Автоматично генерирани данни за ${kind}, публикувани в ЦАИС ЕОП на ${d}.${m}.${y}.json`;
};

const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const date = (v) => {
  const m = String(v ?? "").match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const list = (v) => (v ? String(v).split(";").map((s) => s.trim()).filter(Boolean) : []);
const yes = (v) => (v === "Да" ? true : v === "Не" ? false : null);
const BGN = 1.95583;
const toEur = (v, cur) => (v == null ? null : cur === "EUR" ? v : cur === "BGN" ? Math.round((v / BGN) * 100) / 100 : null);
const int = (v) => (v === null || v === undefined || v === "" ? null : Number.parseInt(v, 10));

function contractRow(r) {
  return {
    id: `${r.noticeId}|${r.lotIdentifier ?? ""}|${r.contractNumber ?? ""}`,
    notice_id: r.noticeId,
    published_at: r.publicationDate,
    unp: r.uniqueProcurementNumber,
    tender_id: r.tenderId,
    tender_name: r.tenderName,
    procedure_type: r.procedureType || null,
    legal_basis: r.legalBasis || null,
    award_method: r.awardMethod || null,
    cpv: r.tenderMainCpv,
    cpv_desc: r.tenderMainCpvDescription,
    contract_type: r.typeOfContract,
    estimated_value: num(r.estimatedValue),
    currency: r.currency,
    buyer_eik: r.buyerRegistryNumber,
    buyer_name: r.buyerName,
    buyer_type: r.buyerType,
    lot: r.lotIdentifier,
    contract_number: r.contractNumber,
    contract_date: date(r.contractDate),
    contract_value: num(r.contractValue),
    contract_currency: r.contractCurrency,
    supplier_eiks: list(r.supplierRegisterNumber),
    supplier_names: list(r.supplierName),
    supplier_nuts: list(r.supplierNutsCode),
    awarded_to_group: yes(r.awardedToGroup),
    has_subcontractors: yes(r.hasSubcontractors),
    subcontractor_names: r.subcontractorName,
    subcontractor_eiks: r.subcontractorRegistryNumber,
    subcontracting_percent: r.subcontractingPercent == null ? null : String(r.subcontractingPercent),
    subcontracting_amount: r.subcontractingAmount == null ? null : String(r.subcontractingAmount),
    is_eu_funded: yes(r.isEuFunded),
    eu_program: r.europeanProgram || null,
    is_framework: yes(r.isFrameworkAgreement),
    direct_award_justification: r.directAwardJustification || null,
    offers_count: int(r.offersCount),
    sme_offers_count: int(r.smeOffersCount),
    disqualified_offers_count: int(r.disqualifiedOffersCount),
    contract_period_days: int(r.contractPeriod),
    ted_link: r.linkToOjEu || null,
    contract_value_eur: toEur(num(r.contractValue), r.contractCurrency),
    estimated_value_eur: toEur(num(r.estimatedValue), r.currency),
  };
}

function annexRow(r) {
  return {
    id: `${r.noticeId}|${r.lotIdentifier ?? ""}|${r.contractNumber ?? ""}`,
    notice_id: r.noticeId,
    published_at: r.publicationDate,
    unp: r.uniqueProcurementNumber,
    tender_id: r.tenderId,
    tender_name: r.tenderName,
    contract_type: r.typeOfContract,
    buyer_eik: r.buyerRegistryNumber,
    buyer_name: r.buyerName,
    buyer_type: r.buyerType,
    lot: r.lotIdentifier,
    contract_number: r.contractNumber,
    contract_date: date(r.contractDate),
    last_value: num(r.lastContractValue),
    current_value: num(r.currentContractValue),
    value_difference: num(r.contractValueDifference),
    currency: r.contractCurrency,
    supplier_eiks: list(r.supplierRegisterNumber),
    supplier_names: list(r.supplierName),
    is_eu_funded: yes(r.isEuFunded),
    eu_program: r.europeanProgram || null,
    change_description: r.changeDescription || null,
    last_value_eur: toEur(num(r.lastContractValue), r.contractCurrency),
    current_value_eur: toEur(num(r.currentContractValue), r.contractCurrency),
    value_difference_eur: toEur(num(r.contractValueDifference), r.contractCurrency),
  };
}

async function fetchDay(kind, day) {
  const url = `${EOP}/open-data-${day}/${encodeURIComponent(fileKey(kind, day))}`;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url);
      // Файлът за деня се качва на следващата сутрин (~06:00 UTC). Липсващ файл: хранилището връща 403, а от 12.2026 — 404.
      // За последната седмица това значи „още не е публикуван“: спираме и опитваме при следващото пускане, без да местим състоянието.
      // (До 14.12.2026 404 се броеше за празен ден и дните 09–13.12 бяха прескочени.)
      if ((res.status === 404 || res.status === 403) && day >= addDays(yesterday, -7)) return null;
      if (res.status === 404) return [];
      // По-стар ден без файл (403): записваме го в data/proc/missing.json и продължаваме, вместо да спираме всичко.
      if (res.status === 403) return "missing";
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const js = JSON.parse((await res.text()).replace(/^﻿/, ""));
      return Array.isArray(js) ? js : [];
    } catch (e) {
      if (i === 3) throw new Error(`${kind} ${day}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

async function upsert(table, rows) {
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  for (let i = 0; i < unique.length; i += 500) {
    const res = await fetch(`${URL_}/rest/v1/${table}?on_conflict=id`, {
      method: "POST",
      headers: { ...HEAD, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(unique.slice(i, i + 500)),
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
  }
  return unique.length;
}

// HISTORY=1: внася по-старите години назад във времето, по MAX_DAYS дни на пускане,
// до HISTORY_FROM (по подразбиране 2020-01-01, началото на ЦАИС ЕОП). Пази отделно състояние „eop_history“.
const HISTORY = process.env.HISTORY === "1";
const HISTORY_FROM = process.env.HISTORY_FROM ?? "2020-01-01";
const FEED = HISTORY ? "eop_history" : "eop";
async function getState() {
  const res = await fetch(`${URL_}/rest/v1/proc_import_state?feed=eq.${FEED}&select=last_day`, { headers: HEAD });
  if (!res.ok) throw new Error(`state: HTTP ${res.status} ${await res.text()}`);
  return (await res.json())[0]?.last_day ?? null;
}
async function setState(day) {
  const res = await fetch(`${URL_}/rest/v1/proc_import_state?on_conflict=feed`, {
    method: "POST",
    headers: { ...HEAD, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([{ feed: FEED, last_day: day, updated_at: new Date().toISOString() }]),
  });
  if (!res.ok) throw new Error(`state: HTTP ${res.status} ${await res.text()}`);
}

const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const yesterday = addDays(new Date().toISOString().slice(0, 10), -1);

let [from, to] = process.argv.slice(2);
const manual = Boolean(from);
if (HISTORY && !manual) {
  // Назад: от деня преди най-ранния внесен до HISTORY_FROM, най-много MAX_DAYS дни.
  const earliest = (await getState()) ?? START;
  let d = addDays(earliest, -1), n = 0, c0 = 0, a0 = 0;
  while (d >= HISTORY_FROM && n < MAX_DAYS) {
    const [c, a] = await Promise.all([fetchDay("договори", d), fetchDay("анекси", d)]);
    c0 += await upsert("proc_contracts", c.map(contractRow));
    a0 += await upsert("proc_annexes", a.map(annexRow));
    await setState(d);
    if (n % 20 === 0) console.log(`${d}: ${c.length} договора, ${a.length} анекса`);
    d = addDays(d, -1); n++;
  }
  console.log(`История: ${n} дни, ${c0} договора, ${a0} анекса. Най-ранен ден: ${addDays(d, 1)}`);
  process.exit(0);
}
if (!from) {
  const last = await getState();
  from = last ? addDays(last, 1) : START;
}
to = to ?? yesterday;

let day = from, done = 0, nC = 0, nA = 0, missRun = 0;
const fresh = { annexes: [], subs: [] }; // за „Какво се промени“ (data/changes/proc.json), без четене от базата
while (day <= to && done < MAX_DAYS) {
  const [c, a] = await Promise.all([fetchDay("договори", day), fetchDay("анекси", day)]);
  if (c === null || a === null) { console.log(`${day}: данните още не са публикувани — ще опитам при следващото пускане`); break; }
  if (c === "missing" || a === "missing") {
    // Повече от 2 поредни дни без файл = вероятно ни отказват достъп, не липсващ ден: спираме, без да местим състоянието.
    if (++missRun > 2) { console.log(`::warning::${day}: 3 поредни дни с 403 — спирам, ще опитам при следващото пускане`); break; }
    const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import("node:fs");
    mkdirSync("data/proc", { recursive: true });
    const M = "data/proc/missing.json", miss = existsSync(M) ? JSON.parse(readFileSync(M, "utf8")) : [];
    for (const k of [c === "missing" && "договори", a === "missing" && "анекси"].filter(Boolean)) if (!miss.some((x) => x.day === day && x.kind === k)) miss.push({ day, kind: k, seen: new Date().toISOString().slice(0, 10) });
    writeFileSync(M, JSON.stringify(miss, null, 1));
    console.log(`::warning::${day}: ЦАИС ЕОП няма файл (403) — записан в ${M}, продължавам`);
  }
  else missRun = 0;
  const cr = (Array.isArray(c) ? c : []).map(contractRow), ar = (Array.isArray(a) ? a : []).map(annexRow);
  if (!process.env.CHANGES_ONLY) { nC += await upsert("proc_contracts", cr); nA += await upsert("proc_annexes", ar); }
  for (const x of ar) if ((x.value_difference_eur ?? 0) > 0) fresh.annexes.push({ id: x.id, day, tender_name: x.tender_name, buyer_eik: x.buyer_eik, buyer_name: x.buyer_name, contract_number: x.contract_number, supplier_eiks: x.supplier_eiks, supplier_names: x.supplier_names, value_difference_eur: x.value_difference_eur, current_value_eur: x.current_value_eur, change_description: x.change_description });
  for (const x of cr) if (x.has_subcontractors) fresh.subs.push({ id: x.id, day, tender_name: x.tender_name, buyer_eik: x.buyer_eik, buyer_name: x.buyer_name, contract_date: x.contract_date, contract_value_eur: x.contract_value_eur, supplier_eiks: x.supplier_eiks, supplier_names: x.supplier_names, subcontractor_names: x.subcontractor_names, subcontractor_eiks: x.subcontractor_eiks, subcontracting_percent: x.subcontracting_percent });
  if (!manual) await setState(day);
  if (done % 20 === 0) console.log(`${day}: ${cr.length} договора, ${ar.length} анекса`);
  day = addDays(day, 1);
  done++;
}
console.log(`Готово: ${done} дни, ${nC} договора, ${nA} анекса. Последен ден: ${addDays(day, -1)}`);

// Пазим последните 180 дни в data/changes/proc.json; общината на възложителя се взема с една заявка по първичния ключ.
{
  const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import("node:fs");
  const F = "data/changes/proc.json";
  mkdirSync("data/changes", { recursive: true });
  const old = existsSync(F) ? JSON.parse(readFileSync(F, "utf8")) : { annexes: [], subs: [] };
  const cut = addDays(new Date().toISOString().slice(0, 10), -180);
  const merge = (a, b) => [...new Map([...a, ...b].map((x) => [x.id, x])).values()].filter((x) => x.day >= cut).sort((p, q) => (p.day < q.day ? 1 : -1));
  const out = { annexes: merge(old.annexes, fresh.annexes), subs: merge(old.subs, fresh.subs) };
  const need = [...new Set([...out.annexes, ...out.subs].filter((x) => !x.muni && x.buyer_eik).map((x) => x.buyer_eik))];
  const geo = {};
  for (let i = 0; i < need.length; i += 150) {
    const r = await fetch(`${URL_}/rest/v1/proc_buyers?eik=in.(${need.slice(i, i + 150).map(encodeURIComponent).join(",")})&select=eik,municipality_code`, { headers: { apikey: KEY, authorization: `Bearer ${KEY}` } }).catch(() => null);
    if (r?.ok) for (const b of await r.json()) geo[b.eik] = b.municipality_code;
  }
  for (const x of [...out.annexes, ...out.subs]) if (!x.muni && geo[x.buyer_eik]) x.muni = geo[x.buyer_eik];
  writeFileSync(F, JSON.stringify(out));
  console.log(`Промени: ${out.annexes.length} анекса с увеличение, ${out.subs.length} договора с подизпълнители`);
}
