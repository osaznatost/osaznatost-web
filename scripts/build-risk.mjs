import { readDump } from "./lib/proc-dump.mjs";
// Национална класация на риска в обществените поръчки: червени флагове за всеки договор
// (същите правила като lib/redFlags.ts), обобщени по възложител, изпълнител, година и област.
// Пуска се от GitHub Actions. Нужни тайни: SUPABASE_URL, SUPABASE_SECRET_KEY. Записва data/risk.json.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { legalException } from "../lib/legalException.mjs";
import { politicalStrength } from "../lib/politicalFlag.mjs";
import { signalFlags, tenderSignal } from "../lib/tenderSignals.mjs";
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SECRET_KEY;
if (!URL_ || !KEY) throw new Error("Липсват SUPABASE_URL или SUPABASE_SECRET_KEY");
const HEAD = { apikey: KEY };
const pol = JSON.parse(readFileSync("data/political-links.json", "utf8")).byEik;
// Плюс нашите връзки от декларациите за интереси (data/declarations/links.json): фирма, посочена в декларация.
if (existsSync("data/declarations/links.json")) {
  for (const l of JSON.parse(readFileSync("data/declarations/links.json", "utf8")).links ?? []) {
    const e = String(l.eik).slice(0, 9);
    if ((pol[e] ??= []).some((x) => x.who.toUpperCase() === l.name.toUpperCase())) continue;
    pol[e].push({ who: l.name, kind: l.mp ? "mp" : "official", position: l.pos, roles: ["посочено в декларация"] });
  }
}
// Личен интерес на политик: виж lib/politicalFlag.mjs (силна, възможна по имена, няма при държавни и общински дружества).
const personal = (e) => politicalStrength(pol[e] ?? []);
// Дата на създаване на фирмата от Търговския регистър (data/tr): за флага „нова фирма“.
const TR = {};
if (existsSync("data/tr")) for (const f of readdirSync("data/tr").filter((x) => /^\d\d\.json$/.test(x))) Object.assign(TR, JSON.parse(readFileSync(`data/tr/${f}`, "utf8")));
const founded = (e) => { const t = TR[(e ?? "").slice(0, 9)]; if (!t) return null; if (t.founded) return `${t.founded}-01-01`; return t.firstEntry && t.firstEntry > "2008-12-31" ? t.firstEntry : null; };
const young = (c) => c.contract_date && (c.supplier_eiks ?? []).some((e) => { const d = founded(e); return d && Date.parse(c.contract_date) - Date.parse(d) < 365 * 864e5 && Date.parse(c.contract_date) >= Date.parse(d); });
const BGN = 1.95583, TH = { works: 270000 / BGN, other: 70000 / BGN };
const NO_COMP = /договаряне без|пряко договаряне|без предварително обявление|без публикуване/i;

async function all(table, select, key = "id") {
  const d = await readDump(table, select.split(","));
  if (d) return d;
  const out = [];
  for (let last = ""; ;) {
    // повторни опити: при натоварена база отделна страница може да изтече
    let rows = null;
    for (let a = 0; a < 6 && !Array.isArray(rows); a++) {
      if (a) await new Promise((res) => setTimeout(res, 5000 * a));
      try {
        const r = await fetch(`${URL_}/rest/v1/${table}?select=${select}&order=${key}&limit=1000${last ? `&${key}=gt.${encodeURIComponent(last)}` : ""}`, { headers: HEAD, signal: AbortSignal.timeout(90000) });
        if (!r.ok) { if (a === 5) throw new Error(`${table}: HTTP ${r.status} ${await r.text()}`); continue; }
        rows = await r.json();
      } catch (e) { if (a === 5) throw e; }
    }
    out.push(...rows);
    if (rows.length < 1000) return out;
    last = rows[rows.length - 1][key];
  }
}
const C = await all("proc_contracts", "id,unp,tender_id,buyer_eik,buyer_name,supplier_eiks,supplier_names,tender_name,contract_number,contract_date,contract_type,procedure_type,offers_count,disqualified_offers_count,estimated_value_eur,contract_value_eur,has_subcontractors,subcontracting_percent,cpv,is_framework");
const A = await all("proc_annexes", "id,buyer_eik,contract_number,value_difference_eur");
const B = await all("proc_buyers", "eik,municipality,municipality_code,oblast,level", "eik");
const buyerInfo = new Map(B.map((b) => [b.eik, b]));
// Копие за scripts/build-analytics.mjs (същото пускане, без второ четене на базата).
if (process.env.PROC_DUMP) writeFileSync(process.env.PROC_DUMP, JSON.stringify({ C, B }));
const added = new Map();
for (const a of A) { const k = `${a.buyer_eik}|${a.contract_number}`; added.set(k, (added.get(k) ?? 0) + Math.max(0, a.value_difference_eur ?? 0)); }

// КЗК: отменени решения по УНП; НАП: длъжници (от файловете)
import { existsSync as _ex, readFileSync as _rd } from "node:fs";
const KZK = new Set((_ex("data/kzk.json") ? JSON.parse(_rd("data/kzk.json", "utf8")).items : []).filter((x) => x.outcome === "отменено" && x.unp).map((x) => x.unp));
const napSh = new Map();
const nap = (e) => { const k = String(e).slice(0, 2); if (!napSh.has(k)) napSh.set(k, _ex(`data/proc/nap-debtors/${k}.json`) ? JSON.parse(_rd(`data/proc/nap-debtors/${k}.json`, "utf8")) : {}); const sh = napSh.get(k); return sh[e] ?? sh[String(e).slice(0, 9)] ?? null; };

// Възможно разделяне на поръчка: един възложител, един изпълнител, един и същ вид (първите 3 цифри на CPV),
// поне 3 отделни процедури (поръчки) под прага за по-строга процедура в рамките на 90 дни, които заедно го надхвърлят.
// Броим само договорите по облекчени процедури (не открита процедура, публично състезание или ограничена).
const HEAVY = /открита процедура|публично състезание|ограничена процедура|състезателна процедура/i;
const SPLIT = new Map();
{
  // Обособените позиции на една процедура не са разделяне: обединяваме по процедура (tender_id).
  const T = new Map();
  for (const c of C) {
    const v = c.contract_value_eur ?? 0, e = (c.supplier_eiks ?? [])[0];
    if (!e || !c.contract_date || !c.cpv || v <= 0 || (c.procedure_type && HEAVY.test(c.procedure_type))) continue;
    const works = /строител|works/i.test(c.contract_type ?? "");
    const k = `${c.buyer_eik}|${e}|${String(c.cpv).slice(0, 3)}|${works ? "w" : "o"}`;
    const tk = `${k}|${c.tender_id ?? c.id}`;
    const t = T.get(tk) ?? { k, date: c.contract_date, sum: 0, ids: [] };
    t.sum += v; t.ids.push(c.id); if (c.contract_date < t.date) t.date = c.contract_date;
    T.set(tk, t);
  }
  const G = new Map();
  for (const t of T.values()) {
    const th = t.k.endsWith("|w") ? TH.works : TH.other;
    if (t.sum >= th) continue; // цялата процедура е над прага
    (G.get(t.k) ?? G.set(t.k, []).get(t.k)).push(t);
  }
  for (const [k, xs] of G) {
    if (xs.length < 3) continue;
    xs.sort((a, b) => (a.date < b.date ? -1 : 1));
    const th = k.endsWith("|w") ? TH.works : TH.other;
    for (let i = 0, j = 0, sum = 0; j < xs.length; j++) {
      sum += xs[j].sum;
      while (Date.parse(xs[j].date) - Date.parse(xs[i].date) > 90 * 864e5) sum -= xs[i++].sum;
      if (j - i + 1 >= 3 && sum > th) for (let q = i; q <= j; q++) for (const id of xs[q].ids) {
        const prev = SPLIT.get(id);
        if (!prev || prev[1] < sum) SPLIT.set(id, [j - i + 1, Math.round(sum), xs[i].date, xs[j].date, Math.round(th)]);
      }
    }
  }
}

function flags(c) {
  const f = [], v = c.contract_value_eur ?? 0, est = c.estimated_value_eur ?? 0;
  const ex = legalException(c.tender_name);
  if (c.offers_count === 1) f.push(["single", ex ? 5 : 25]);
  if (c.procedure_type && NO_COMP.test(c.procedure_type)) f.push(["direct", ex ? 5 : 20]);
  if (ex && f.length) f.push(["legal", 0]);
  if (est > 0 && v > est * 1.05) f.push(["over", 10]);
  if (est > 0 && c.offers_count === 1 && v >= est * 0.97 && v <= est * 1.0001 && !(c.procedure_type && NO_COMP.test(c.procedure_type))) f.push(["exact", 10]);
  const ad = added.get(`${c.buyer_eik}|${c.contract_number}`) ?? 0;
  if (v > 0 && ad / v > 0.1) f.push(["annex", ad / v > 0.3 ? 20 : 12]);
  if ((c.disqualified_offers_count ?? 0) > 0 && (c.offers_count ?? 0) - (c.disqualified_offers_count ?? 0) <= 1) f.push(["disq", 15]);
  const th = /строител|works/i.test(c.contract_type ?? "") ? TH.works : TH.other;
  if (v > th * 0.9 && v < th) f.push(["threshold", 10]);
  const ps = Math.max(0, ...(c.supplier_eiks ?? []).map(personal));
  if (ps === 2) f.push(["political", 20]);
  if (ps === 1) f.push(["political_name", 8]);
  if (c.has_subcontractors && Number(String(c.subcontracting_percent ?? "").replace(",", ".")) >= 50) f.push(["sub", 8]);
  if (young(c)) f.push(["new", 15]);
  if (c.contract_date && (c.supplier_eiks ?? []).some((e) => { const d = nap(e); return d && d[3] && d[3] <= c.contract_date; })) f.push(["debtor", 10]);
  if (c.unp && KZK.has(c.unp)) f.push(["kzk", 15]);
  if (SPLIT.has(c.id)) f.push(["split", 15]);
  for (const [id, w] of signalFlags(tenderSignal(c.tender_id))) f.push([id, w]);
  return f;
}
const scored = C.map((c) => { const f = flags(c); return { c, f: f.map((x) => x[0]), s: Math.min(100, f.reduce((a, x) => a + x[1], 0)) }; });

const agg = (keyFn, nameFn) => {
  const m = new Map();
  for (const x of scored) for (const k of [].concat(keyFn(x.c))) {
    if (!k) continue;
    const e = m.get(k) ?? { key: k, name: nameFn(x.c, k), n: 0, value: 0, risky: 0, riskyValue: 0, single: 0, political: 0, scoreSum: 0 };
    const v = x.c.contract_value_eur ?? 0;
    e.n++; e.value += v; e.scoreSum += x.s;
    if (x.s >= 45) { e.risky++; e.riskyValue += v; }
    if (x.f.includes("single")) e.single++;
    if (x.f.includes("political")) e.political++;
    m.set(k, e);
  }
  return [...m.values()].map((e) => ({ ...e, value: Math.round(e.value), riskyValue: Math.round(e.riskyValue), avg: Math.round(e.scoreSum / e.n), scoreSum: undefined }));
};
const buyers = agg((c) => c.buyer_eik, (c) => c.buyer_name).filter((b) => b.n >= 20).map((b) => ({ ...b, ...(buyerInfo.get(b.key) ? { muni: buyerInfo.get(b.key).municipality, muniCode: buyerInfo.get(b.key).municipality_code, oblast: buyerInfo.get(b.key).oblast, level: buyerInfo.get(b.key).level } : {}) }));
const suppliers = agg((c) => (c.supplier_eiks ?? []).filter((e) => /^\d{9,13}$/.test(e)), (c, k) => c.supplier_names?.[(c.supplier_eiks ?? []).indexOf(k)] ?? k).filter((s) => s.n >= 5);
const years = agg((c) => (c.contract_date ?? "").slice(0, 4), (c, k) => k).filter((y) => y.key >= "2020" && y.key <= new Date().toISOString().slice(0, 4)).sort((a, b) => (a.key < b.key ? -1 : 1));
const oblasts = agg((c) => buyerInfo.get(c.buyer_eik)?.oblast, (c, k) => k);
const flagCount = {};
for (const x of scored) for (const f of x.f) flagCount[f] = (flagCount[f] ?? 0) + 1;
const top = scored.filter((x) => (x.c.contract_value_eur ?? 0) >= 50000 && x.s >= 45).sort((a, b) => b.s - a.s || (b.c.contract_value_eur ?? 0) - (a.c.contract_value_eur ?? 0)).slice(0, 300)
  .map(({ c, f, s }) => ({ id: c.id, buyer: c.buyer_name, buyerEik: c.buyer_eik, number: c.contract_number, suppliers: c.supplier_names, supplierEiks: c.supplier_eiks, title: c.tender_name, date: c.contract_date, value: Math.round(c.contract_value_eur ?? 0), flags: f, score: s }));

// Най-новите рискови договори (последните 45 дни), за проследяване в реално време.
const since = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
const recent = scored.filter((x) => x.s >= 45 && x.c.contract_date && x.c.contract_date >= since).sort((a, b) => (b.c.contract_date < a.c.contract_date ? -1 : b.c.contract_date > a.c.contract_date ? 1 : b.s - a.s)).slice(0, 300)
  .map(({ c, f, s }) => ({ id: c.id, buyer: c.buyer_name, buyerEik: c.buyer_eik, muniCode: buyerInfo.get(c.buyer_eik)?.municipality_code ?? null, suppliers: c.supplier_names, supplierEiks: c.supplier_eiks, title: c.tender_name, date: c.contract_date, value: Math.round(c.contract_value_eur ?? 0), flags: f, score: s }));
writeFileSync("data/proc/split.json", JSON.stringify(Object.fromEntries(SPLIT)));
writeFileSync("data/risk.json", JSON.stringify({
  updated: new Date().toISOString().slice(0, 10), total: C.length, annexes: A.length,
  from: C.reduce((m, c) => (c.contract_date && c.contract_date < m ? c.contract_date : m), "9999"), flagCount,
  byScore: { high: scored.filter((x) => x.s >= 45).length, mid: scored.filter((x) => x.s >= 20 && x.s < 45).length, low: scored.filter((x) => x.s > 0 && x.s < 20).length, none: scored.filter((x) => x.s === 0).length },
  years, oblasts: oblasts.sort((a, b) => b.avg - a.avg),
  buyers: buyers.sort((a, b) => b.riskyValue - a.riskyValue).slice(0, 400),
  suppliers: suppliers.sort((a, b) => b.riskyValue - a.riskyValue).slice(0, 400),
  top,
  recent,
}));
console.log(`Риск: ${C.length} договора, висок риск: ${scored.filter((x) => x.s >= 45).length}; възможно разделяне: ${SPLIT.size}`);
