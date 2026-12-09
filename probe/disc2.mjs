import { readFileSync, writeFileSync } from "node:fs";
const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const list = JSON.parse(readFileSync("probe/missing.json", "utf8"));
const get = async (u, ms = 15000) => { try { const r = await fetch(u, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(ms) }); if (!r.ok) return null; return { url: r.url, html: await r.text() }; } catch { return null; } };
const TR = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sht",ъ:"a",ь:"",ю:"yu",я:"ya" };
const tr = (s) => s.toLowerCase().split("").map((c) => TR[c] ?? (/[a-z0-9]/.test(c) ? c : "")).join("");
const unent = (s) => s.replace(/&amp;/g, "&").replace(/&#0?38;/g, "&");
const txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
async function wiki(name) {
  for (const t of [`Община_${name}`, `Община ${name}`]) {
    const r = await get(`https://bg.wikipedia.org/w/index.php?title=${encodeURIComponent(t)}&action=raw`);
    if (!r) continue;
    const m = r.html.match(/(?:уебсайт|сайт|website)\s*=\s*\[?\s*(https?:\/\/[^\s\]|}]+)/i) ?? r.html.match(/\[(https?:\/\/(?:www\.)?[^\s\]]*\.bg\/?)\s+[^\]]*(?:[Оо]фициален|[Сс]айт)/);
    if (m) return m[1];
  }
  return null;
}
const FILE = /href="([^"]+(?:\.(?:pdf|docx?|odt)(?:[?#][^"]*)?|download-file\.php[^"]*|download\/attachment\?id=\d+|fid=\d+[^"]*))"/gi;
const KEY = /решени|протокол|общински\s+съвет|заседани|ОбС/i;
const out = [];
async function one(x) {
  const r = { code: x.code, name: x.name, sites: [], wp: [], obs: null, pages: [] };
  let site = x.site ?? await wiki(x.name);
  if (site) r.sites.push(site);
  const slug = tr(x.name).replace(/\s+/g, "");
  for (const s of [slug, slug.replace(/ts/g, "c"), slug.replace(/ya/g, "ia")]) {
    const o = await get(`https://${s}.obs-savet.eu/`, 8000);
    if (o && /Общински/i.test(o.html)) { r.obs = { url: o.url, links: [...o.html.matchAll(/href="([^"]*\/obs\/[^"]+)"[^>]*>([\s\S]{0,120}?)<\/a>/g)].map((m) => [unent(m[1]), txt(m[2])]).filter(([, t]) => KEY.test(t)).slice(0, 10) }; break; }
  }
  if (!site) { for (const d of [`https://${slug}.bg`, `https://www.${slug}.bg`, `https://obshtina-${slug}.bg`, `https://${slug}.org`, `https://www.${slug}.org`]) { const h = await get(d, 8000); if (h) { site = h.url; r.sites.push(site); break; } } }
  if (!site) return r;
  const root = new URL(site).origin;
  const cats = await get(`${root}/wp-json/wp/v2/categories?per_page=100&search=${encodeURIComponent("решени")}`, 10000);
  try { const j = JSON.parse(cats?.html ?? "[]"); if (Array.isArray(j)) r.wp = j.map((c) => ({ name: txt(c.name), count: c.count })); } catch {}
  const home = await get(site);
  if (!home) return r;
  const seen = new Set(), q = [];
  const links = (h, base) => [...h.matchAll(/href="([^"#]+)"[^>]*>([\s\S]{0,200}?)<\/a>/gi)].map((m) => { try { return [new URL(unent(m[1]), base).href, txt(m[2])]; } catch { return null; } }).filter(Boolean);
  for (const [u, t] of links(home.html, home.url)) if (KEY.test(t) && u.startsWith(root) && !seen.has(u)) { seen.add(u); q.push([u, t, 0]); }
  let n = 0;
  while (q.length && n < 25) {
    const [u, t, depth] = q.shift(); n++;
    if (/\.(pdf|docx?|jpg|png)$/i.test(u)) continue;
    const p = await get(u, 12000); if (!p) continue;
    const files = [...p.html.matchAll(FILE)].map((m) => unent(m[1]));
    const fl = links(p.html, p.url).filter(([v, tt]) => FILE.test(`href="${v}"`) && (FILE.lastIndex = 0, true));
    r.pages.push({ url: p.url, title: t.slice(0, 80), files: files.length, sample: files.slice(0, 3), ftexts: [...p.html.matchAll(/href="[^"]+(?:\.(?:pdf|docx?)|download-file\.php[^"]*|fid=\d+[^"]*)"[^>]*>([\s\S]{0,160}?)<\/a>/gi)].map((m) => txt(m[1])).slice(0, 4) });
    if (depth < 1) for (const [v, tt] of links(p.html, p.url)) if (KEY.test(tt) && v.startsWith(root) && !seen.has(v)) { seen.add(v); q.push([v, tt, depth + 1]); }
  }
  return r;
}
const pool = 8; let i = 0;
await Promise.all(Array.from({ length: pool }, async () => { while (i < list.length) { const x = list[i++]; const r = await one(x); out.push(r); console.log("R", JSON.stringify(r)); } }));
