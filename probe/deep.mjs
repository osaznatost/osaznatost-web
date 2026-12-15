const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); return r.ok ? await r.text() : ""; } catch { return ""; } };
const links = (t, base) => [...t.matchAll(/<a\s[^>]*href="([^"#]+)"[^>]*>([\s\S]{0,160}?)<\/a>/g)].map((m) => { try { return [new URL(m[1].replace(/&amp;/g, "&"), base).href, m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]; } catch { return null; } }).filter(Boolean);
for (const root of process.argv.slice(2)) {
  const h = await get(root); const host = new URL(root).host;
  const lv1 = links(h, root).filter(([u, t]) => new URL(u).host === host && /общински съвет|решени|obs|savet|council|zasedan|reshen/i.test(decodeURIComponent(u) + " " + t));
  console.log("ROOT", root, h.length, lv1.length);
  const seen = new Set();
  for (const [u, t] of lv1.slice(0, 8)) {
    if (seen.has(u)) continue; seen.add(u);
    const h2 = await get(u);
    const l2 = links(h2, u).filter(([x, tt]) => /решени|протокол|reshen|protokol|\.pdf|\.docx?/i.test(decodeURIComponent(x) + " " + tt));
    console.log("  L1", u, "|", t, "→", h2.length, l2.length);
    for (const [x, tt] of l2.slice(0, 8)) console.log("      ", x.slice(0, 160), "|", tt.slice(0, 60));
  }
}
