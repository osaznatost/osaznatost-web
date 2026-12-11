// Сделките на БФБ със закъснение 15 минути (безплатни данни след сключване на сделка, MiFIR post-trade).
// Източник: https://rss.bse-sofia.bg/download/trades15minDelay/ — по един .json.7z файл на минута, архив ~6 седмици.
// Борсата потвърди писмено (11.12.2026), че забавените данни са безплатни и не изискват договор.
// Сваля само новите файлове, сумира ги по ден и акция (data/bse/daily.json) и пише data/bse/prices/<ТИКЕР>.json и data/bse/today.json.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const BASE = "https://rss.bse-sofia.bg/download/trades15minDelay/";
const OUT = "data/bse";
const DAILY = `${OUT}/daily.json`;
const SOURCE = "Българска фондова борса — сделки със закъснение 15 мин. (rss.bse-sofia.bg)";

const list = JSON.parse(fs.readFileSync(`${OUT}/companies.json`, "utf8"));
const byIsin = new Map(list.companies.map((c) => [c.isin, c]));
const D = fs.existsSync(DAILY) && !process.env.BSE_REBUILD ? JSON.parse(fs.readFileSync(DAILY, "utf8")) : { lastFile: "", days: {} };

const get = async (u, tries = 3) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u, { headers: UA });
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i >= tries) throw e; await new Promise((s) => setTimeout(s, 2000 * i)); }
  }
};

const html = (await get(BASE + "?O=A")).toString("latin1");
const files = [...html.matchAll(/href="(trades15minDelay_(\d{12})\.json\.7z)".*?<td align="right">\s*([^<]+?)\s*<\/td>\s*<td/g)]
  .map((m) => ({ f: m[1], ts: m[2], size: m[3] }))
  .filter((x) => x.f > D.lastFile)
  .sort((a, b) => a.f.localeCompare(b.f));
if (!files.length && !D.lastFile) throw new Error("Празен списък с файлове");
// Последните 2 минути може още да се пишат — оставяме ги за следващия път.
const todo = files.slice(0, Math.max(0, files.length - 2));
console.log(`Нови файлове: ${todo.length} (общо в списъка след ${D.lastFile || "началото"}: ${files.length})`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bse-"));
const stats = { trades: 0, ours: 0, venues: {}, flags: {}, notion: {}, cur: {} };
const seen = new Set();
const add = (t) => {
  stats.trades++;
  stats.venues[t.venueofexec] = (stats.venues[t.venueofexec] ?? 0) + 1;
  stats.flags[t.flags ?? "-"] = (stats.flags[t.flags ?? "-"] ?? 0) + 1;
  stats.notion[t.pricenotion] = (stats.notion[t.pricenotion] ?? 0) + 1;
  stats.cur[t.currency] = (stats.cur[t.currency] ?? 0) + 1;
  if (!byIsin.has(t.isin) || t.pricenotion !== "MONE" || typeof t.price !== "number" || t.price <= 0) return;
  const q = Number(t.quantity) || 0;
  const day = t.tradedate.slice(0, 10), time = t.tradedate.slice(11, 19);
  const d = (D.days[day] ??= {});
  const r = d[t.isin];
  // Анулирана сделка (flags CANC): вадим обема и оборота. Цените оставяме — анулирането е рядко.
  if (String(t.flags ?? "").includes("CANC")) {
    if (r) { r[4] = Math.max(0, r[4] - q); r[5] = Math.max(0, r[5] - q * t.price); r[6] = Math.max(0, r[6] - 1); }
    stats.canc = (stats.canc ?? 0) + 1;
    return;
  }
  if (seen.has(t.transactionIdCode)) return;
  seen.add(t.transactionIdCode);
  // [open, high, low, close, volume, turnover, trades, firstTime, lastTime]
  if (!r) d[t.isin] = [t.price, t.price, t.price, t.price, q, q * t.price, 1, time, time];
  else {
    if (time < r[7]) { r[0] = t.price; r[7] = time; }
    if (time >= r[8]) { r[3] = t.price; r[8] = time; }
    r[1] = Math.max(r[1], t.price); r[2] = Math.min(r[2], t.price);
    r[4] += q; r[5] += q * t.price; r[6]++;
  }
  stats.ours++;
};

let done = 0, idx = 0;
const work = async () => {
  while (idx < todo.length) {
    const x = todo[idx++];
    if (x.size !== "22") {
      const p = path.join(tmp, x.f);
      fs.writeFileSync(p, await get(BASE + x.f));
      const txt = execFileSync("7z", ["x", "-so", p], { maxBuffer: 64e6 }).toString("utf8");
      fs.unlinkSync(p);
      for (const t of JSON.parse(txt || "[]")) add(t);
    }
    if (++done % 500 === 0) console.log(`  ${done}/${todo.length}`);
  }
};
await Promise.all(Array.from({ length: 4 }, work));
if (todo.length) D.lastFile = todo.at(-1).f;
console.log("Сделки:", JSON.stringify(stats));

// Закръгляне и запис на дневния натрупан файл.
for (const d of Object.values(D.days)) for (const r of Object.values(d)) r[5] = Math.round(r[5] * 100) / 100;
D.source = SOURCE; D.updated = new Date().toISOString();
fs.writeFileSync(DAILY, JSON.stringify(D));

// Цени по акция.
const days = Object.keys(D.days).sort();
fs.mkdirSync(`${OUT}/prices`, { recursive: true });
let written = 0;
for (const c of list.companies) {
  const points = days.filter((d) => D.days[d][c.isin]).map((d) => {
    const [o, h, l, cl, v, t, n] = D.days[d][c.isin];
    return { d, open: o, high: h, low: l, close: cl, vol: v, turnover: t, trades: n };
  });
  if (!points.length) continue;
  fs.writeFileSync(`${OUT}/prices/${c.ticker}.json`, JSON.stringify({ source: SOURCE, updated: D.updated, delayMin: 15, points }));
  written++;
}

// Последен търговски ден: изменение спрямо предишната сделка на всяка акция.
const lastDay = days.at(-1);
const prevClose = (isin) => { for (let i = days.length - 2; i >= 0; i--) { const r = D.days[days[i]][isin]; if (r) return { close: r[3], d: days[i] }; } return null; };
const today = lastDay ? Object.entries(D.days[lastDay]).map(([isin, r]) => {
  const c = byIsin.get(isin), p = prevClose(isin);
  return { ticker: c.ticker, name: c.name, close: r[3], turnover: r[5], trades: r[6], vol: r[4], prev: p?.close ?? null, prevDay: p?.d ?? null, chg: p ? r[3] / p.close - 1 : null };
}).sort((a, b) => b.turnover - a.turnover) : [];
fs.writeFileSync(`${OUT}/today.json`, JSON.stringify({ source: SOURCE, updated: D.updated, day: lastDay ?? null, from: days[0] ?? null, delayMin: 15, rows: today }));
console.log(`Дни: ${days.length} (${days[0]}–${lastDay}); акции с цени: ${written}; търгувани в последния ден: ${today.length}`);
