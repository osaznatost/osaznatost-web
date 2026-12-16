const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); return r.ok ? await r.text() : `__${r.status}`; } catch (e) { return `__ERR ${e.message}`; } };
const links = (t, base) => [...t.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)].map((m) => { try { return { u: new URL(m[1].replace(/&amp;/g, "&"), base).href, x: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }; } catch { return null; } }).filter(Boolean);
for (const u of process.argv.slice(2)) {
  const t = await get(u); if (t.startsWith("__")) { console.log("X", u, t.slice(0, 40)); continue; }
  const l = links(t, u); const d = l.filter((z) => /\.(pdf|docx?|rar|zip)(\?|$)/i.test(z.u) || /решени|протокол|reshen/i.test(z.x + z.u));
  console.log("P", u, "links", l.length, "docs", d.length);
  for (const z of d.slice(0, 25)) console.log("   ", z.x.slice(0, 70), "→", z.u.slice(0, 200));
}
