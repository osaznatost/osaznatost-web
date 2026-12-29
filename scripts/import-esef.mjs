// Годишни отчети на дружествата от БФБ в ESEF (XHTML с iXBRL) → data/bse/fin/<ЕИК>.json.
// Източник: собствените сайтове на дружествата. По закон (чл. 100н ЗППЦК) те публикуват годишните си отчети;
// в ESEF името на файла започва с LEI на дружеството (напр. 097900BGGW0000048796-20241231-EN-SEP.xhtml).
// Обхождаме само раздела за инвеститори на сайта на дружеството (data/bse/ir-sites.json), спазваме robots.txt,
// честен User-Agent, пауза между заявките. Сумите се превръщат в евро (до 2025 г. отчетите са в лева).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const BGN = 1.95583;
const J = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ONLY = (process.env.ONLY || "").split(/[\s,]+/).filter(Boolean);
const MAX_PAGES = Number(process.env.MAX_PAGES || 80);

const companies = J("data/bse/companies.json", { companies: [] }).companies;
const sites = J("data/bse/ir-sites.json", {});
const direct = J("data/bse/esef-files.json", {}); // ЕИК → [адреси на файлове], намерени на ръка
const pdfDirect = J("data/bse/pdf-files.json", {}); // ЕИК → [{url, year, con}] годишни отчети в PDF, намерени на ръка (официалният сайт на дружеството)
const done = J("data/bse/esef-done.json", {}); // адрес → { eik, years, kind, at } или { err }
mkdirSync("data/bse/fin", { recursive: true });

// ---------- robots.txt ----------
const robots = new Map();
async function allowed(u) {
  const url = new URL(u);
  if (!robots.has(url.origin)) {
    let rules = [];
    try {
      const r = await fetch(`${url.origin}/robots.txt`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        let on = false;
        for (const line of (await r.text()).split(/\r?\n/)) {
          const [k, ...v] = line.split(":"); const key = k.trim().toLowerCase(), val = v.join(":").trim();
          if (key === "user-agent") on = val === "*" || /osaznatost/i.test(val);
          else if (on && key === "disallow" && val) rules.push(val);
        }
      }
    } catch { /* без robots.txt — позволено */ }
    robots.set(url.origin, rules);
  }
  return !robots.get(url.origin).some((p) => url.pathname.startsWith(p.replace(/\*.*$/, "")));
}
async function get(u, bin = false) {
  if (!(await allowed(u))) throw new Error("robots.txt забранява");
  const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(90000), redirect: "follow" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (/captcha|cf-chl|challenge-platform/i.test(r.headers.get("server") ?? "")) throw new Error("проверка срещу ботове");
  return bin ? Buffer.from(await r.arrayBuffer()) : await r.text();
}

// ---------- намиране на файловете ----------
const IR = /инвест|investor|акционер|shareholder|финанс|financ|отчет|report|релаци|relation|document|документ|download|изтегл|esef|годишн|annual|публич|disclos|оповест|информац/i;
// Публични указатели на сайта: търсене в медийната библиотека на WordPress по LEI и карта на сайта
async function hints(origin, lei, re) {
  const found = new Set(), pages = [];
  for (const term of [lei, "ESEF"]) {
    try {
      const j = JSON.parse(await get(`${origin}/wp-json/wp/v2/media?search=${encodeURIComponent(term)}&per_page=100&_fields=source_url`));
      for (const m of Array.isArray(j) ? j : []) if (m?.source_url && (re.test(m.source_url) || /\.(zip|xhtml)$/i.test(m.source_url) && /esef|\d{8}-[a-z]{2}-(con|sep)/i.test(m.source_url))) found.add(m.source_url);
    } catch { /* не е WordPress или е затворено */ }
    await sleep(700);
  }
  const maps = [`${origin}/wp-sitemap.xml`, `${origin}/sitemap_index.xml`, `${origin}/sitemap.xml`];
  for (let i = 0; i < maps.length && i < 25; i++) {
    let t; try { t = await get(maps[i]); } catch { continue; }
    await sleep(700);
    for (const m of t.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      const u = m[1].replace(/&amp;/g, "&");
      if (re.test(u)) found.add(u);
      else if (/\.xml(\?|$)/i.test(u)) { if (!/product|post_tag|category|author|image/i.test(u) && !maps.includes(u)) maps.push(u); }
      else if (IR.test(decodeURIComponent(u))) pages.push(u);
    }
    if (found.size) break;
  }
  return { found: [...found], pages: pages.slice(0, 40) };
}
let PDFS = new Map();
async function crawl(start, lei) {
  const found = new Set(), seen = new Set(), q = [...start];
  try {
    const re0 = new RegExp(`${lei}[-_]?\\d{4}-?\\d{2}-?\\d{2}[^"'\\s<>]*?\\.(?:xhtml|html|zip)`, "i");
    const h = await hints(new URL(start[0]).origin, lei, re0);
    h.found.forEach((f) => found.add(f)); q.push(...h.pages);
    if (found.size) console.log(`  указатели: ${found.size} файла`);
  } catch { /* продължаваме с обхождането */ }
  const host = new URL(start[0]).host.replace(/^www\./, "");
  const re = new RegExp(`${lei}[-_]?\\d{4}-?\\d{2}-?\\d{2}[^"'\\s<>]*?\\.(?:xhtml|html|zip)`, "i");
  let pages = 0;
  while (q.length && pages < MAX_PAGES) {
    const u = q.shift();
    if (seen.has(u)) continue; seen.add(u);
    let t; try { t = await get(u); pages++; } catch { continue; }
    await sleep(700);
    for (const m of t.matchAll(/<a\s[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
      let h; try { h = new URL(m[1].replace(/&amp;/g, "&"), u).href; } catch { continue; }
      const txt0 = m[2].replace(/<[^>]+>/g, " ");
      if (re.test(h) || re.test(decodeURIComponent(h)) || re.test(txt0)) { found.add(h); continue; }
      // връзки за изтегляне без име на файла: текстът казва ESEF/XHTML/iXBRL
      if (/\bESEF\b|\bxhtml\b|iXBRL|ЕЕЕФ/i.test(txt0) && /download|изтегл|document|file|\.zip|\.xhtml/i.test(h)) { found.add(h); continue; }
      // Годишни финансови отчети в PDF (резервен път, когато няма ESEF): само годишни, не междинни.
      { const t = `${decodeURIComponent(h)} ${txt0}`.replace(/\s+/g, " ");
        if ((/\.pdf(\?|$)/i.test(h) || /\.pdf\b/i.test(txt0) || /\/download\/|download|изтегл/i.test(h)) && !/\.(zip|xhtml|docx?|xlsx?)(\?|$)/i.test(h) && /годишен|годишни|annual|гфо|финансов отчет|financial statements/i.test(t) && !/междин|тримесеч|полугод|quarter|interim|\bq[1-4]\b|шестмесеч|деветмесеч|30[.\-_ ]?0[69][.\-_ ]?20\d\d|0630\d{4}|\bms[sc]\b|[-_ ]ms[sc][-_ .]|half|\bh1\b|6m\b|uvedom|уведом|покана|протокол|устав|декларац/i.test(t) && /20(2[0-5])/.test(t)) PDFS.set(h, t); }
      if (new URL(h).host.replace(/^www\./, "") !== host) continue;
      if (/\.(pdf|docx?|xlsx?|rar|jpe?g|png|gif|mp4)$/i.test(h)) continue;
      const txt = m[2].replace(/<[^>]+>/g, " ");
      if (IR.test(decodeURIComponent(h)) || IR.test(txt)) q.push(h);
    }
  }
  return [...found];
}

// ---------- разчитане на iXBRL ----------
const num = (s, fmt) => {
  s = s.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;| /g, " ").trim();
  if (!s || /^[-–—]+$/.test(s) || /zerodash|fixed-zero/.test(fmt ?? "")) return 0;
  if (/comma-?decimal|numcommadecimal/i.test(fmt ?? "")) s = s.replace(/[ . ']/g, "").replace(",", ".");
  else s = s.replace(/[ , ']/g, "");
  const v = Number(s); return Number.isFinite(v) ? v : null;
};
function parse(x) {
  const ctx = {};
  for (const m of x.matchAll(/<xbrli:context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/xbrli:context>/g)) {
    const b = m[2];
    if (/<xbrli:segment|<xbrldi:/.test(b)) continue; // само за цялото дружество/група, без разбивки
    const inst = b.match(/<xbrli:instant>\s*([\d-]+)/)?.[1], s = b.match(/<xbrli:startDate>\s*([\d-]+)/)?.[1], e = b.match(/<xbrli:endDate>\s*([\d-]+)/)?.[1];
    ctx[m[1]] = inst ? { end: inst, inst: true } : { start: s, end: e, inst: false };
  }
  const units = {};
  for (const m of x.matchAll(/<xbrli:unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/xbrli:unit>/g)) units[m[1]] = /BGN/i.test(m[2]) ? "BGN" : /EUR/i.test(m[2]) ? "EUR" : /shares/i.test(m[2]) && !/iso4217/i.test(m[2]) ? "shares" : "other";
  const facts = [];
  for (const m of x.matchAll(/<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction>/g)) {
    const a = m[1], at = (k) => a.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1];
    const name = at("name"), c = ctx[at("contextRef")];
    if (!name || !c) continue;
    let v = /\bxsi:nil="true"/.test(a) ? null : num(m[2], at("format")); if (v == null) continue;
    v *= 10 ** Number(at("scale") ?? 0); if (at("sign") === "-") v = -v;
    facts.push({ name: name.replace(/^[^:]+:/, ""), ...c, unit: units[at("unitRef")] ?? "other", v });
  }
  return facts;
}
const C = {
  revenue: ["Revenue", "RevenueFromContractsWithCustomers"], costOfSales: ["CostOfSales"], grossProfit: ["GrossProfit"],
  ebit: ["ProfitLossFromOperatingActivities"], financeCosts: ["FinanceCosts", "InterestExpense"], pretax: ["ProfitLossBeforeTax"],
  tax: ["IncomeTaxExpenseContinuingOperations"], netIncome: ["ProfitLoss"], netIncomeParent: ["ProfitLossAttributableToOwnersOfParent"],
  depreciation: ["DepreciationAndAmortisationExpense", "DepreciationExpense"], eps: ["BasicEarningsLossPerShare"],
  interestIncome: ["InterestRevenueCalculatedUsingEffectiveInterestMethod", "InterestIncome", "RevenueFromInterest"], feeIncome: ["FeeAndCommissionIncome"],
  assets: ["Assets"], currentAssets: ["CurrentAssets"], noncurrentAssets: ["NoncurrentAssets"], cash: ["CashAndCashEquivalents", "Cash"],
  inventories: ["Inventories", "CurrentInventories"], receivables: ["TradeAndOtherCurrentReceivables", "CurrentTradeReceivables"],
  ppe: ["PropertyPlantAndEquipment"], investmentProperty: ["InvestmentProperty"], intangibles: ["IntangibleAssetsOtherThanGoodwill"], goodwill: ["Goodwill"],
  loansToCustomers: ["LoansAndAdvancesToCustomers"], deposits: ["DepositsFromCustomers"],
  liabilities: ["Liabilities"], currentLiabilities: ["CurrentLiabilities"], noncurrentLiabilities: ["NoncurrentLiabilities"],
  payables: ["TradeAndOtherCurrentPayables"], borrowings: ["Borrowings"], currentBorrowings: ["CurrentBorrowings", "ShorttermBorrowings"],
  noncurrentBorrowings: ["NoncurrentBorrowings", "LongtermBorrowings"], leases: ["LeaseLiabilities"],
  equity: ["Equity"], equityParent: ["EquityAttributableToOwnersOfParent"], issuedCapital: ["IssuedCapital"], retained: ["RetainedEarnings"],
  opCashFlow: ["CashFlowsFromUsedInOperatingActivities"], investCashFlow: ["CashFlowsFromUsedInInvestingActivities"], finCashFlow: ["CashFlowsFromUsedInFinancingActivities"],
  capexPpe: ["PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities", "PurchaseOfPropertyPlantAndEquipment"],
  capexIntang: ["PurchaseOfIntangibleAssetsClassifiedAsInvestingActivities", "PurchaseOfIntangibleAssets"],
  dividends: ["DividendsPaidClassifiedAsFinancingActivities", "DividendsPaid"], sharesOut: ["NumberOfSharesOutstanding", "NumberOfSharesIssuedAndFullyPaid"],
};
const months = (a, b) => (new Date(b) - new Date(a)) / (30.44 * 864e5);
function years(facts) {
  const out = {};
  for (const [k, names] of Object.entries(C)) {
    for (const f of facts) {
      const i = names.indexOf(f.name); if (i < 0) continue;
      if (!f.end || f.end.slice(5) !== "12-31") continue;
      if (!f.inst && (!f.start || Math.abs(months(f.start, f.end) - 12) > 1.5)) continue;
      const y = f.end.slice(0, 4), cur = out[y]?.[`_${k}`];
      if (cur != null && cur <= i) continue; // по-предпочитаното име печели
      out[y] ??= {};
      out[y][`_${k}`] = i;
      out[y][k] = f.unit === "BGN" ? Math.round((f.v / BGN) * 100) / 100 : f.v;
      if (k === "eps" && f.unit === "BGN") out[y][k] = Math.round((f.v / BGN) * 10000) / 10000;
    }
  }
  for (const y of Object.values(out)) {
    for (const k of Object.keys(y)) if (k.startsWith("_")) delete y[k];
    if (y.borrowings != null) y.debt = y.borrowings;
    else if (y.currentBorrowings != null || y.noncurrentBorrowings != null) y.debt = (y.currentBorrowings ?? 0) + (y.noncurrentBorrowings ?? 0);
    if (y.capexPpe != null || y.capexIntang != null) y.capex = -(Math.abs(y.capexPpe ?? 0) + Math.abs(y.capexIntang ?? 0));
    if (y.revenue == null && y.interestIncome != null) y.revenue = y.interestIncome + (y.feeIncome ?? 0);
    // Пазач: сума под 1/10 000 от активите почти винаги е грешно мащабирана (напр. в хиляди без scale) — махаме я.
    if (y.assets) for (const k of Object.keys(y)) if (!["eps", "sharesOut", "assets"].includes(k) && y[k] !== 0 && Math.abs(y[k]) < Math.abs(y.assets) * 1e-4) delete y[k];
  }
  return out;
}
// Самостоятелните отчети нямат подробни iXBRL етикети (изисква се само XHTML) — четем таблиците по имената на редовете.
const LBL = [
  ["revenue", /^(нетни )?приходи от продажби|^приходи от договори с клиенти|^приходи от дейността|^(sales |net sales |total )?revenues?\b|^sales revenue/i],
  ["ebit", /^(оперативна печалба|печалба от оперативна дейност|резултат от оперативна дейност)|^operating profit/i],
  ["pretax", /^(печалба|резултат|финансов резултат)[^а-я]*(\/ ?\(?загуба\)? )?преди (облагане|данъ)|^(profit|loss|result)[^a-z]*(\/ ?\(?loss\)? )?before (income )?tax/i],
  ["tax", /^разход(и)? за данъ(ци|к)( върху| от)? (печалба|доход)|^income tax expense/i],
  ["netIncome", /^(нетна )?(печалба|резултат)[^а-я]*(\/ ?\(?загуба\)? )?за (годината|периода)|^нетна печалба|^(net )?(profit|loss)[^a-z]*(\/ ?\(?loss\)? )?for the (year|period)|^net profit$/i],
  ["assets", /^сума на актива$|^(общо |сума на )?активи(те)?$|^общо активи|^total (of )?assets$/i],
  ["currentAssets", /^(общо |сума на )текущи(те)? активи|^текущи активи$|^total (of )?current assets/i],
  ["cash", /^пари( и парични еквиваленти)?$|^парични средства( и парични еквиваленти)?$|^cash and cash equivalents/i],
  ["inventories", /^материални запаси$|^inventories$/i],
  ["receivables", /^търговски (и други )?вземания$|^trade (and other )?receivables$/i],
  ["equity", /^(общо |сума на )?собствен(ия)? капитал$|^total (of )?equity$/i],
  ["liabilities", /^(общо |сума на )?(задължения|пасиви)(те)?$|^total (of )?liabilities$/i],
  ["currentLiabilities", /^(общо |сума на )текущи(те)? (задължения|пасиви)|^текущи (задължения|пасиви)$|^total (of )?current liabilities/i],
  ["noncurrentLiabilities", /^(общо |сума на )?нетекущи(те)? (задължения|пасиви)$|^total (of )?non-?current liabilities$/i],
  ["_totalIncome", /^общо приходи( от дейността)?$|^total (income|revenues?)$/i],
  ["opCashFlow", /^нетн(и|о) парични? потоци? от (основна|оперативна)|^net cash (flows? )?(from|generated|used).*operating/i],
  ["dividends", /^(изплатени|платени) дивиденти|^dividends paid/i],
];
const cellNum = (t) => {
  t = t.replace(/&nbsp;|&#160;| | /g, " ").trim();
  if (/^[-–—]$/.test(t)) return 0;
  const neg = /^\(.*\)$/.test(t) || /^[-–]\s*\d/.test(t);
  let d = t.replace(/[()\-–\s]/g, "");
  // „50,025“ / „1,234,567“ — запетая за хиляди (английски формат); иначе запетаята е десетична
  d = /^\d{1,3}(,\d{3})+$/.test(d) ? d.replace(/,/g, "") : d.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(d)) return null;
  return neg ? -Number(d) : Number(d);
};
function tableYears(x, fy) {
  const txt = x.replace(/<[^>]+>/g, " ");
  const thousands = /хил(\.|яди)\s*(лв|лева|евро|bgn|eur)|bgn\s*'?000|в хиляди|thousand/i.test(txt);
  const eurDoc = /хил\.\s*евро|в евро|eur\b/i.test(txt) && !/хил\.\s*лв|лева|bgn/i.test(txt);
  const mult = (thousands ? 1000 : 1) / (eurDoc || Number(fy) >= 2026 ? 1 : BGN);
  const cur = {}, prev = {};
  // Редове: от <tr> в HTML таблици или (при PDF, превърнат в XHTML) от клетки с еднакъв клас за височина „yNN“ на една страница.
  const rows = [];
  if (/<tr\b/i.test(x)) for (const tr of x.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) rows.push([...tr[0].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => m[1]));
  else for (const pg of x.split(/<div[^>]+class="pf\b/)) {
    const cells = [...pg.matchAll(/<div class="c [^"]*?\b(y[0-9a-f]+)\b[^"]*">([\s\S]*?)(?=<div class="c |$)/g)];
    let y = null, row = null;
    for (const m of cells) { if (m[1] !== y) { if (row) rows.push(row); row = []; y = m[1]; } row.push(m[2]); }
    if (row) rows.push(row);
  }
  for (const raw of rows) {
    const cells = raw.map((c) => c.replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim()).filter((c) => c !== "");
    if (cells.length < 2) continue;
    const label = cells.find((c) => /[а-яa-z]{3}/i.test(c)) ?? "";
    const lab = label.replace(/^[\dIVXА-Я]{1,4}[.)]\s+/, "").replace(/\s*\(.*?\)\s*$/, "").trim().toLowerCase();
    const nums = cells.slice(cells.indexOf(label) + 1).map(cellNum).filter((v) => v != null);
    // бележката (номер на пояснение) е малко цяло число преди сумите
    const vals = nums.length >= 3 && Math.abs(nums[0]) < 100 && Number.isInteger(nums[0]) ? nums.slice(1) : nums;
    if (vals.length < 1) continue;
    for (const [k, re] of LBL) if (cur[k] == null && re.test(lab)) { cur[k] = vals[0] * mult; if (vals[1] != null) prev[k] = vals[1] * mult; }
  }
  // Приемаме годината само ако балансът се връзва: активи = капитал + задължения (до 2%), и сумите са реалистични.
  // „Приходи от продажби“ може да е само подред (напр. продажби на стоки) — ако е под 30% от общите приходи, не го показваме.
  for (const y of [cur, prev]) { if (y.revenue != null && y._totalIncome > 0 && y.revenue < 0.3 * y._totalIncome) delete y.revenue; delete y._totalIncome; }
  // Без ред „Общо пасиви“ (Трейс груп): текущи + нетекущи
  for (const y of [cur, prev]) { if (y.liabilities == null && y.currentLiabilities != null && y.noncurrentLiabilities != null) y.liabilities = y.currentLiabilities + y.noncurrentLiabilities; delete y.noncurrentLiabilities; }
  const ok = (y) => y.assets > 1e5 && y.equity != null && y.liabilities != null && y.liabilities >= 0 && Math.abs(y.assets - y.equity - y.liabilities) / y.assets < 0.02;
  const out = {};
  if (ok(cur)) out[fy] = cur;
  if (ok(prev)) out[String(Number(fy) - 1)] = prev;
  for (const y of Object.values(out)) for (const k of Object.keys(y)) y[k] = Math.round(y[k] * 100) / 100;
  return out;
}
function xhtmlOf(file, buf) {
  if (!/\.zip$/i.test(file) && buf.slice(0, 2).toString() !== "PK") return [buf.toString("utf8")];
  const d = mkdtempSync(join(tmpdir(), "esef-")), z = join(d, "f.zip");
  writeFileSync(z, buf);
  try { execFileSync("unzip", ["-qq", "-o", z, "-d", join(d, "x")], { stdio: "ignore" }); } catch { /* частичен архив */ }
  const res = [];
  const walk = (p) => { for (const n of readdirSync(p)) { const q = join(p, n); if (statSync(q).isDirectory()) walk(q); else if (/\.x?html?$/i.test(n) && !/\/(META-INF|__MACOSX)\//.test(q)) res.push(readFileSync(q, "utf8")); } };
  try { walk(join(d, "x")); } catch { /* */ }
  rmSync(d, { recursive: true, force: true });
  return res;
}

// Брой служители от текста на отчета („средносписъчен брой на персонала … 1 234“)
function employeesOf(txt) {
  const t = txt.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
  const m = t.match(/средно\s*-?\s*списъч[а-я]*\s+(?:брой|численост)|average number of (?:employees|staff|personnel)/i);
  if (!m) return null;
  const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 200);
  for (const n of tail.matchAll(/(?<![\d.,])(\d{1,3}(?:[ ,.]\d{3})+|\d+)(?![\d]|\s*(?:г\.|година|год|%|[.,]\d))/g)) {
    const v = Number(n[1].replace(/[ ,.]/g, ""));
    if (/^(19|20)\d\d$/.test(n[1])) continue; // година
    if (v >= 1 && v < 200000) return v;
  }
  return null;
}
// PDF → редове на таблица (колони, разделени с 2+ интервала) → същият четец на таблици с проверка на баланса.
function pdfYears(buf, fy) {
  const d = mkdtempSync(join(tmpdir(), "pdf-")), f = join(d, "f.pdf");
  writeFileSync(f, buf);
  let t = "";
  try { t = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", f, "-"], { maxBuffer: 64 << 20, timeout: 120000 }).toString(); } catch { return {}; }
  if (t.replace(/\s/g, "").length < 2000) return {}; // сканиран PDF без текст
  const html = t.split("\n").map((l) => `<tr>${l.trim().split(/\s{2,}/).map((c) => `<td>${c.replace(/</g, " ")}</td>`).join("")}</tr>`).join("\n");
  const kind = /консолидиран|consolidated/i.test(t.slice(0, 6000)) ? "con" : "sep";
  // Годината на отчета — от текста („31 декември 2024“, „31.12.2024“), не от датата на публикуване в адреса
  const cnt = {};
  for (const m of t.slice(0, 30000).matchAll(/31\s*(?:\.\s*12\s*\.|декември|december)\s*(20[12]\d)/gi)) cnt[m[1]] = (cnt[m[1]] ?? 0) + 1;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]))[0]?.[0];
  if (top) fy = top;
  const ys = tableYears(`${t.slice(0, 20000).replace(/</g, " ")}\n<table>${html}</table>`, fy);
  const emp = employeesOf(t); if (emp && ys[fy]) ys[fy].employees = emp;
  return { ys, kind };
}

// ---------- главно ----------
const PV = 5; // 2: английски етикети (Total of Assets, Sales revenue); 3: запетая за хиляди
const byEik = new Map();
for (const c of companies) if (c.eik && c.lei && !byEik.has(c.eik)) byEik.set(c.eik, c);
const targets = [...new Set([...Object.keys(sites), ...Object.keys(direct)])].filter((e) => !ONLY.length || ONLY.includes(e) || ONLY.includes(byEik.get(e)?.ticker));
let written = 0;
const T0 = Date.now(), BUDGET = Number(process.env.MINUTES || 95) * 60e3; // спираме навреме и пазим прочетеното
for (const eik of targets) {
  if (Date.now() - T0 > BUDGET) { console.log("Времето свърши — продължава при следващото пускане"); break; }
  const c = byEik.get(eik); if (!c) { console.log(`${eik}: няма LEI в списъка на БФБ`); continue; }
  const start = [].concat(sites[eik] ?? []);
  let files = [...(direct[eik] ?? [])];
  if (start.length) { try { files.push(...(await crawl(start, c.lei))); } catch (e) { console.log(`${c.ticker}: ${e.message}`); } }
  console.log(`${c.ticker}: ESEF ${files.length}, PDF ${PDFS.size}, robots ${[...robots.values()].map((r) => r.length).join("/")}`);
  files = [...new Set(files)];
  // предпочитаме български и по-новите; CON (група) и SEP (самостоятелен) поотделно
  const per = { con: {}, sep: {} };
  const prev = J(`data/bse/fin/${eik}.json`, null);
  if (prev?.raw) { for (const k of ["con", "sep"]) Object.assign(per[k], prev.raw[k] ?? {}); }
  for (const f of files) {
    if (done[f]?.years?.length || done[f]?.err) continue;
    try {
      const buf = await get(f, true); await sleep(Number(process.env.DELAY_MS || 700));
      let ys = {}, kind = /[-_]con(?![a-z])|consol/i.test(f) ? "con" : /[-_]sep(?![a-z])|separate|самостоят|индивид/i.test(f) ? "sep" : null;
      for (const x of xhtmlOf(f, buf)) {
        const fy = (f.match(/-(\d{4})1231-/)?.[1]) ?? (x.match(/31\.12\.(20\d\d)/)?.[1]);
        let got = /<ix:nonFraction/i.test(x) ? years(parse(x)) : {};
        if (!Object.keys(got).length && fy) got = tableYears(x, fy);
        if (!Object.keys(got).length) continue;
        { const emp = employeesOf(x); if (emp && fy && got[fy]) got[fy].employees = emp; }
        Object.assign(ys, got);
        if (!kind) { const t = (x.match(/<title>([\s\S]{0,300}?)<\/title>/i)?.[1] ?? "") + x.slice(0, 20000); kind = /-CON\b|консолид|consolidated/i.test(t) ? "con" : "sep"; }
      }
      kind ??= "sep";
      done[f] = { eik, kind, years: Object.keys(ys), at: new Date().toISOString().slice(0, 10) };
      for (const [y, v] of Object.entries(ys)) per[kind][y] = { ...(per[kind][y] ?? {}), ...v };
      console.log(`${c.ticker} ${kind} ${Object.keys(ys).join(",") || "без данни"} ← ${f}`);
    } catch (e) { done[f] = { eik, err: e.message, at: new Date().toISOString().slice(0, 10) }; console.log(`${c.ticker}: ${f} — ${e.message}`); }
  }
  for (const f of pdfDirect[eik] ?? []) PDFS.set(f.url, `годишен ${f.con ? "консолидиран " : ""}финансов отчет ${f.year}`);
  if (!Object.keys(per.con).length && !Object.keys(per.sep).length && PDFS.size) {
    // най-новите първо; по-малко от 6 файла на дружество
    const pdfs = [...PDFS].map(([u, t]) => ({ u, t, y: Number((t.match(/20(2[0-5])/g) ?? []).sort().at(-1) ?? 0) })).filter((x) => x.y).sort((a, b) => b.y - a.y || Number(/консолид|consolid/i.test(b.t)) - Number(/консолид|consolid/i.test(a.t))).filter((x, i, a) => a.findIndex((z) => z.y === x.y && /консолид|consolid/i.test(z.t) === /консолид|consolid/i.test(x.t)) === i).slice(0, 6);
    for (const { u, y } of pdfs) {
      // PV — версия на четеца; празните опити от по-стара версия се повтарят
      if (done[u]?.err || (done[u]?.years && (done[u].years.length || (done[u].pv ?? 1) >= PV))) continue;
      try {
        const buf = await get(u, true); await sleep(700);
        const r = pdfYears(buf, String(y)); if (/консолид|consolid/i.test(PDFS.get(u) ?? "")) r.kind = "con"; const ys = r.ys ?? {};
        done[u] = { eik, kind: r.kind ?? "sep", years: Object.keys(ys), pdf: true, pv: PV, at: new Date().toISOString().slice(0, 10) };
        for (const [yy, v] of Object.entries(ys)) per[r.kind][yy] = { ...(per[r.kind][yy] ?? {}), ...v };
        console.log(`${c.ticker} PDF ${r.kind ?? ""} ${Object.keys(ys).join(",") || "без данни"} ← ${u}`);
      } catch (e) { done[u] = { eik, err: e.message, at: new Date().toISOString().slice(0, 10) }; }
    }
  }
  PDFS = new Map();
  const con = Object.keys(per.con).length > 0;
  const main = con ? per.con : per.sep;
  if (!Object.keys(main).length) { console.log(`${c.ticker}: няма намерени отчети (${files.length} файла)`); continue; }
  writeFileSync(`data/bse/fin/${eik}.json`, JSON.stringify({
    source: Object.values(done).some((d) => d.eik === eik && d.pdf && d.years?.length) && !Object.values(done).some((d) => d.eik === eik && !d.pdf && d.years?.length) ? "годишните финансови отчети на дружеството (PDF от сайта му, прочетени по редовете на баланса и отчета за доходите; приети само години, в които балансът се връзва); сумите до 2025 г. са превърнати от лева в евро по 1,95583" : Object.entries(done).some(([u, d]) => d.eik === eik && d.years?.length && u.startsWith("https://eis.fsc.bg/")) ? "годишните отчети на дружеството в ESEF (iXBRL), от публичния регистър на КФН (eis.fsc.bg); сумите до 2025 г. са превърнати от лева в евро по 1,95583" : "годишните отчети на дружеството в ESEF (iXBRL), от сайта му; сумите до 2025 г. са превърнати от лева в евро по 1,95583",
    updated: new Date().toISOString().slice(0, 10), consolidated: con, years: main, raw: per,
    files: Object.entries(done).filter(([, d]) => d.eik === eik && d.years?.length).map(([u, d]) => ({ url: u, kind: d.kind, years: d.years })),
  }));
  written++;
}
writeFileSync("data/bse/esef-done.json", JSON.stringify(done));
// Кратък указател за таблицата с всички акции (последната година на всяко дружество)
const idx = {};
for (const f of readdirSync("data/bse/fin")) {
  const d = J(`data/bse/fin/${f}`, null); if (!d?.years) continue;
  const y = Object.keys(d.years).sort().at(-1), v = d.years[y];
  idx[f.replace(/\.json$/, "")] = { year: y, consolidated: d.consolidated, revenue: v.revenue, netIncome: v.netIncome, equity: v.equity, assets: v.assets, debt: v.debt, cash: v.cash, dividends: v.dividends, eps: v.eps };
}
writeFileSync("data/bse/fin-index.json", JSON.stringify(idx));
console.log(`Готово: ${written} дружества с отчети.`);
