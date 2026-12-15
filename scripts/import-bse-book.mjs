// Най-добрите поръчки „купува/продава“ (книга на поръчките, до 5 нива) към края на последния борсов ден.
// Източник: https://rss.bse-sofia.bg/download/bestOrders15minDelay/ — безплатни данни на БФБ със закъснение 15 мин.
// (писмо на БФБ, Market Data, 11.12.2026: забавените данни са свободни, без договор).
// Всеки файл съдържа само промените за минутата; прилагаме ги по ред и пазим последното състояние на всяко ниво.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const BASE = "https://rss.bse-sofia.bg/download/bestOrders15minDelay/";
const get = async (u) => { const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); };

const list = (await get(BASE + "?O=A")).toString("latin1");
const files = [...new Set([...list.matchAll(/bestOrders15minDelay_(\d{12})\.json\.7z/g)].map((m) => m[1]))].sort();
if (!files.length) { console.log("Няма файлове с поръчки."); process.exit(0); }
const day = files.at(-1).slice(0, 8);
const todays = files.filter((f) => f.startsWith(day));
console.log(`Ден ${day}: ${todays.length} файла`);
mkdirSync("/tmp/bo", { recursive: true });
const book = {}; // isin → { t, lv: { [n]: [bidOrders, bidQty, bid, ask, askQty, askOrders] } }
const num = (s) => (s === "" || s == null ? null : Number(s));
for (const f of todays) {
  let txt;
  try {
    const p = `/tmp/bo/${f}.7z`;
    writeFileSync(p, await get(`${BASE}bestOrders15minDelay_${f}.json.7z`));
    txt = execFileSync("7z", ["x", "-so", p], { maxBuffer: 64e6 }).toString("utf8");
  } catch (e) { console.log(`${f}: ${e.message}`); continue; }
  let rows; try { rows = JSON.parse(txt); } catch { continue; }
  for (const r of rows) {
    if (!r.isin || !Array.isArray(r.ordrLevel)) continue;
    const b = (book[r.isin] ??= { t: null, lv: {} });
    b.t = r.updatedate?.slice(0, 19) ?? b.t;
    for (const [n, s] of r.ordrLevel) {
      const [, bo, bq, bp, , ap, aq, ao] = String(s).split(";");
      const v = [num(bo), num(bq), num(bp), num(ap), num(aq), num(ao)];
      if (v.every((x) => x == null)) delete b.lv[n]; else b.lv[n] = v;
    }
  }
}
const out = {};
for (const [isin, b] of Object.entries(book)) {
  const lv = Object.keys(b.lv).map(Number).sort((a, c) => a - c).slice(0, 5).map((n) => b.lv[n]);
  if (lv.length) out[isin] = { t: b.t, lv };
}
writeFileSync("data/bse/book.json", JSON.stringify({
  source: "Българска фондова борса — най-добри поръчки със закъснение 15 мин. (rss.bse-sofia.bg)", day: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`,
  updated: new Date().toISOString(), fields: ["поръчки купува", "количество купува", "цена купува", "цена продава", "количество продава", "поръчки продава"], book: out,
}));
console.log(`Книга на поръчките: ${Object.keys(out).length} емисии`);
