// Новини за дружествата на БФБ: Google News RSS с точното име, само в проверените медии от lib/news.ts.
// Пуска се в GitHub Actions (от Cloudflare Google News често не отговаря). Пише data/bse/news.json.
import { readFileSync, writeFileSync } from "node:fs";
const J = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
const DOMAINS = ["bta.bg", "bnr.bg", "bntnews.bg", "svobodnaevropa.bg", "capital.bg", "dnevnik.bg", "mediapool.bg", "factcheck.bg", "investor.bg", "economic.bg", "banker.bg", "segabg.com"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const unesc = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
const short = (n) => n.replace(/[„“"”]/g, "").replace(/\s+(ЕАД|АДСИЦ|АД|ЕООД|ООД)\s*$/i, "").trim();
const { companies } = J("data/bse/companies.json", { companies: [] });
const prev = J("data/bse/news.json", { items: {} });
const out = { source: "Google News, само статии от: " + DOMAINS.join(", "), updated: new Date().toISOString().slice(0, 10), items: {} };
const seen = new Set();
const shorts = [...new Set(companies.map((c) => short(c.name)))];
const lc = (x) => x.toLowerCase().replace(/[„“"”«»]/g, "");
const cutoff = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
for (const c of companies) {
  if (!c.eik || seen.has(c.eik)) continue; seen.add(c.eik);
  const name = short(c.name);
  if (name.length < 4) continue;
  const others = shorts.filter((o) => o !== name && lc(o).startsWith(lc(name)));
  const q = `"${name}" (${DOMAINS.map((d) => `site:${d}`).join(" OR ")})`;
  try {
    const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=bg&gl=BG&ceid=BG:bg`, { headers: { "user-agent": "Mozilla/5.0 Osaznatost" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { if (prev.items[c.eik]) out.items[c.eik] = prev.items[c.eik]; await sleep(5000); continue; }
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const src = unesc(it.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? "");
      const title = unesc(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\s+-\s+[^-]*$/, "");
      const d = new Date(it.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? 0);
      return { title, url: unesc(it.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? ""), date: isNaN(+d) ? "" : d.toISOString().slice(0, 10), outlet: src };
    }).filter((x) => x.title && x.url && x.date >= cutoff)
      // Заглавието трябва да назовава дружеството — и не друго дружество с по-дълго име („Софарма Трейдинг“ ≠ „Софарма“).
      .filter((x) => { const t = lc(x.title); if (!t.includes(lc(name))) return false; return !others.some((o) => t.includes(lc(o))); }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
    if (items.length) out.items[c.eik] = items;
  } catch { if (prev.items[c.eik]) out.items[c.eik] = prev.items[c.eik]; }
  await sleep(1500);
}
writeFileSync("data/bse/news.json", JSON.stringify(out));
console.log(`Новини: ${Object.keys(out.items).length} дружества.`);
