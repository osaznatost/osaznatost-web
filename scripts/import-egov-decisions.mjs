// Решения на общински съвет от порталите egov.bg (WebSphere, съдържанието се зарежда със скрипт).
// Отваря страниците на списъка в браузър без екран (Playwright) с честен User-Agent и чете от връзките:
// „Решение № N / ДД.ММ.ГГГГ г. - Предмет“ → data/council/<КОД>.json.
// Употреба: node scripts/import-egov-decisions.mjs VTR13 "Елена" "<адрес на списъка>" [от ДД.ММ.ГГГГ]
import fs from "node:fs";

const [code, name, listUrl, from = "01.11.2023"] = process.argv.slice(2);
if (!code || !listUrl) throw new Error("Употреба: КОД Име адрес [от]");
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const to = new Date().toLocaleDateString("bg-BG", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\s*г\.?$/, "");
const { chromium } = await import("playwright");
const ctx = await (await chromium.launch()).newContext({ userAgent: UA });

const iso = (d) => { const m = d?.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
const seen = new Map();
for (let p = 1; p <= 80; p++) {
  const u = `${listUrl}?query=&cP=${p}&from=${from}&to=${to}`;
  const pg = await ctx.newPage();
  let h = "";
  try { await pg.goto(u, { waitUntil: "networkidle", timeout: 90000 }); h = await pg.content(); } catch (e) { console.log("грешка", p, e.message); } finally { await pg.close(); }
  await new Promise((r) => setTimeout(r, 2500));
  const items = [...h.matchAll(/<a[^>]+href="([^"]*\/reshenie-[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim()]);
  let fresh = 0;
  for (const [href, t] of items) {
    // „Решение № 156 / 26.11.2026 г. относно …“ или „Решение № 42 / 28.12.2023 г. - …“
    const m = t.match(/Решение\s*№\s*(\d+)\s*(?:\/\s*([\d.]+)\s*(?:г\.?)?)?\s*(?:[-–]\s*)?(?:относно:?\s*)?(.+)/i);
    if (!m) continue;
    const url = new URL(href, listUrl).href;
    if (seen.has(url)) continue;
    const sd = href.match(/-(\d{1,2})-(\d{1,2})-(\d{4})(?:[/?#]|$)/);
    seen.set(url, { number: m[1], date: iso(m[2]) ?? (sd ? `${sd[3]}-${sd[2].padStart(2, "0")}-${sd[1].padStart(2, "0")}` : null), year: (href.match(/-(\d{4})(?:[/?#]|$)/) ?? [])[1] ?? null, title: m[3].trim().replace(/^./, (c) => c.toUpperCase()), url });
    fresh++;
  }
  console.log(`страница ${p}: ${items.length} връзки, ${fresh} нови`);
  if (!fresh) break;
}
// Решения без дата в заглавието: датата на съседното със същата година (списъкът е по номер в рамките на годината).
const all = [...seen.values()].sort((a, b) => (a.year ?? "").localeCompare(b.year ?? "") || Number(a.number) - Number(b.number));
for (let i = 0; i < all.length; i++) if (!all[i].date) {
  const nb = [all[i - 1], all[i + 1]].find((x) => x?.date && x.year === all[i].year);
  all[i].date = nb?.date ?? (all[i].year ? `${all[i].year}-01-01` : null);
}
const decisions = all.filter((d) => d.date).map((d) => ({ number: d.number, date: d.date, session: null, title: d.title, url: d.url, rapporteur: null, proposedBy: null, tally: null, result: "adopted", tags: [], text: null }))
  .sort((a, b) => b.date.localeCompare(a.date) || Number(b.number) - Number(a.number));
if (decisions.length < 20) throw new Error(`Твърде малко решения (${decisions.length}) — порталът вероятно не се зареди`);
const out = { version: 2, code, name, source: listUrl, updated: new Date().toISOString().slice(0, 10), files: {}, done: {}, complete: false, decisions };
fs.writeFileSync(`data/council/${code}.json`, JSON.stringify(out));
console.log(`${name}: ${decisions.length} решения (${decisions.at(-1).date} – ${decisions[0].date})`);
process.exit(0);
