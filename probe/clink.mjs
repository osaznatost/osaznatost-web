const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); return r.ok ? await r.text() : `__${r.status}`; } catch (e) { return `__ERR ${e.message}`; } };
const links = (t, base) => [...t.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)].map((m) => { try { return { u: new URL(m[1].replace(/&amp;/g, "&"), base).href, x: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }; } catch { return null; } }).filter(Boolean);
for (const home of process.argv.slice(2)) {
  const t = await get(home); if (t.startsWith("__")) { console.log("X", home, t.slice(0, 40)); continue; }
  const l1 = links(t, home).filter((l) => /общински съвет|решения|протокол|council|obs\b|obsavet|obshtinski-savet/i.test(l.x + " " + l.u));
  console.log("H", home, l1.length); const seen = new Set();
  for (const l of l1.slice(0, 12)) { if (seen.has(l.u)) continue; seen.add(l.u); console.log("  ", l.x.slice(0, 50), "|", l.u);
    if (/решения|протокол/i.test(l.x)) { const s = await get(l.u); const d = s.startsWith("__") ? [] : links(s, l.u).filter((z) => /\.(pdf|docx?)(\?|$)/i.test(z.u) || /решение|протокол/i.test(z.x)); console.log("      docs", d.length, d.slice(0, 3).map((z) => z.x.slice(0, 40) + " → " + z.u).join(" || ")); } }
}
