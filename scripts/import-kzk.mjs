// Обжалвания по ЗОП пред КЗК (reg.cpc.bg — приема само български IP; върви на Mac runner-а).
// Чете производствата по номер (Dossier.aspx?DossID=…) отгоре надолу: първо новите, после назад до MIN_ID.
// Учтиво: 1 заявка на ~2 с; кеш scripts/kzk-cache.json (прочетените номера). Изход: data/kzk.json
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const B = "https://reg.cpc.bg";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const MINUTES = Number(process.env.MINUTES ?? 45), PACE = Number(process.env.PACE ?? 2000), MIN_ID = Number(process.env.MIN_ID ?? 300052000), T0 = Date.now();
const CACHE = "scripts/kzk-cache.json";
const C = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : { max: 0, low: 0, cases: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const time = () => (Date.now() - T0) / 60e3 < MINUTES;
async function get(u) {
  await sleep(PACE);
  for (let a = 0; a < 3; a++) {
    try { const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60000) }); if (r.ok) return await r.text(); if (r.status === 404) return ""; } catch {}
    await sleep(8000);
  }
  return null;
}
const txt = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const field = (t, name, next) => (t.match(new RegExp(`${name}:\\s*(.*?)\\s*(?:${next}):`)) ?? [])[1]?.trim() ?? null;
const date = (s) => { const m = s?.match(/(\d{2})\.(\d{2})\.(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

function parse(id, h) {
  const t = txt(h);
  const i = t.indexOf("Преглед на производство");
  if (i < 0) return null;
  const b = t.slice(i);
  if (!/Вид производство:\s*ЗОП/.test(b)) return { zop: false };
  const docs = b.split(/ Документи /)[1] ?? "";
  const decisions = [...docs.matchAll(/Решение № (\S+) Дата на решение: ([\d.]+) г\. Произнасяне: (.*?) Описание:/g)].map((m) => ({ no: m[1], date: date(m[2]), says: m[3].split(/;\s*/).map((x) => x.replace(/\(\)/g, "").trim()).filter(Boolean) }));
  return {
    zop: true,
    no: (b.match(/Производство № (\S+)/) ?? [])[1] ?? null,
    desc: field(b, "Описание", "Дата на образуване")?.slice(0, 400) ?? null,
    filed: date(field(b, "Дата на образуване", "Дата на приключване")),
    closed: date(field(b, "Дата на приключване", "Правно основание")),
    by: (field(b, "Инициатор\\(и\\)", "Ответник\\(ници\\)") ?? "").split(/;\s*/).filter(Boolean),
    against: (field(b, "Ответник\\(ници\\)", "Обединена с производство|Искане за временни мерки") ?? "").split(/;\s*/).filter(Boolean),
    status: field(b, "Текущ статус", "Наложени санкции"),
    merged: (b.match(/Обединена с производство:\s*(КЗК\/\d+\/\d{4})/) ?? [])[1] ?? null,
    unp: (b.match(/УНП:\s*(\d{5}-\d{4}-\d{4})/) ?? [])[1] ?? null,
    decisions,
  };
}

const OUTPUT_ONLY = process.env.OUTPUT_ONLY === "1";
if (!OUTPUT_ONLY) {
// най-новият номер: от списъка на новите производства по ЗОП, ЗЗК и ЗК
for (const dt of [1, 2, 3]) {
  const h = await get(`${B}/AllNewDossiers.aspx?dt=${dt}`);
  for (const m of h?.matchAll(/DossID=(\d+)/g) ?? []) C.max = Math.max(C.max, Number(m[1]));
}
console.log(`Най-нов номер: ${C.max}`);
// 1) новите (над последно прочетения връх) и неприключилите от последните 2 г. — да се опреснят
const top = C.top ?? C.max - 300;
const queue = [];
for (let id = C.max; id > top; id--) queue.push(id);
const since = new Date(Date.now() - 2 * 365 * 864e5).toISOString().slice(0, 10);
// прочетени преди полето „обединена с“: още веднъж, ако нямат решение
for (const [id, c] of Object.entries(C.cases)) if (c?.zop && !c.decisions?.length && c.merged === undefined) queue.push(Number(id));
for (const [id, c] of Object.entries(C.cases)) if (c?.zop && !c.closed && (c.filed ?? "9") >= since && (!c.seen || Date.now() - Date.parse(c.seen) > 7 * 864e5)) queue.push(Number(id));
// 2) назад във времето
let low = C.low || top + 1;
let n = 0;
async function read(id) {
  const h = await get(`${B}/Dossier.aspx?DossID=${id}`);
  if (h === null) return false;
  const p = h ? parse(id, h) : null;
  C.cases[id] = p ? (p.zop ? { ...p, seen: new Date().toISOString().slice(0, 10) } : { zop: false }) : null;
  if (++n % 100 === 0) writeFileSync(CACHE, JSON.stringify(C));
  return true;
}
for (const id of queue) { if (!time()) break; await read(id); }
if (time()) C.top = C.max;
while (time() && low > MIN_ID) { low--; if (!(await read(low))) { low++; break; } }
C.low = low;
writeFileSync(CACHE, JSON.stringify(C));
}

// изход: само производствата по ЗОП
const places = JSON.parse(readFileSync("data/places.json", "utf8")).oblasts;
const MUNI = new Map();
for (const o of places) for (const m of o.municipalities) MUNI.set(m.name.replace(/^Община\s+/, "").toUpperCase(), MUNI.has(m.name.replace(/^Община\s+/, "").toUpperCase()) ? null : m.code);
MUNI.set("СТОЛИЧНА", "SOF46");
const byNo = new Map(Object.values(C.cases).filter((c) => c?.zop && c.no).map((c) => [c.no, c]));
const items = Object.entries(C.cases).filter(([, c]) => c?.zop).map(([id, c0]) => {
  // обединено производство: решението е в основното
  const c = !c0.decisions.length && c0.merged && byNo.get(c0.merged)?.decisions.length ? { ...c0, decisions: byNo.get(c0.merged).decisions, closed: c0.closed ?? byNo.get(c0.merged).closed } : c0;
  const munis = [...new Set(c.against.map((a) => { const m = a.toUpperCase().match(/^(?:ОБЩИНА|СТОЛИЧНА ОБЩИНА)\s*(.*)$/); return m ? (/^СТОЛИЧНА/.test(a.toUpperCase()) ? "SOF46" : MUNI.get(m[1].trim())) : null; }).filter(Boolean))];
  const says = c.decisions.flatMap((d) => d.says);
  const outcome = says.some((s) => /^отменя/i.test(s)) ? "отменено" : says.some((s) => /без уважение/i.test(s) && !/разноски/i.test(s)) ? "без уважение" : says.some((s) => /прекратява|оставя без разглеждане/i.test(s)) ? "прекратено" : /отказано|прекратено/i.test(c.status ?? "") ? "прекратено" : c.closed || /приключено/i.test(c.status ?? "") ? "приключено" : "висящо";
  return { id: Number(id), merged: c.merged ?? null, no: c.no, desc: c.desc, filed: c.filed, closed: c.closed, by: c.by, against: c.against, munis, unp: c.unp, outcome, decisions: c.decisions };
}).sort((a, b) => (b.filed ?? "").localeCompare(a.filed ?? ""));
writeFileSync("data/kzk.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), source: B, coveredFrom: items.map((x) => x.filed).filter(Boolean).sort()[0] ?? null, items }));
console.log(`ЗОП производства: ${items.length} (от ${items.map((x) => x.filed).filter(Boolean).sort()[0]}); отменени решения: ${items.filter((x) => x.outcome === "отменено").length}; прочетени номера ${C.low}–${C.max}`);
