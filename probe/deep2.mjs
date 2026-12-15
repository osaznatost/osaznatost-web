const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); return r.ok ? await r.text() : ""; } catch (e) { return ""; } };
const links = (t, base) => [...t.matchAll(/<a\s[^>]*href="([^"#]+)"[^>]*>([\s\S]{0,160}?)<\/a>/g)].map((m) => { try { return [new URL(m[1].replace(/&amp;/g, "&"), base).href, m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]; } catch { return null; } }).filter(Boolean);
for (const root of process.argv.slice(2)) {
  const h = await get(root);
  const L = links(h, root).filter(([u, t]) => /^общински съвет$|решения на общ|протоколи|решения$/i.test(t));
  console.log("ROOT", root, h.length, JSON.stringify(L.slice(0, 6)));
  for (const [u] of L.slice(0, 3)) { const h2 = await get(u); const l2 = links(h2, u).filter(([x, tt]) => /решени|протокол|\.pdf|\.docx?|download/i.test(decodeURIComponent(x) + " " + tt)); console.log("  L1", u, h2.length, JSON.stringify(l2.slice(0, 10).map(([a, b]) => a.slice(0, 120) + " | " + b.slice(0, 50)))); }
}
