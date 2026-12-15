const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const [re0, ...us] = process.argv.slice(2); const re = new RegExp(re0, "i");
for (const u of us) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]).filter(([h, x]) => re.test(h + " " + x));
    console.log("URL", u, r.status, t.length, "n:", hs.length);
    for (const [h, x] of hs.slice(0, 12)) console.log("  ", decodeURIComponent(h).slice(0, 140), "|", x.slice(0, 70));
    if (hs.length > 12) for (const [h, x] of hs.slice(-3)) console.log("  …", decodeURIComponent(h).slice(0, 140), "|", x.slice(0, 70));
  } catch (e) { console.log("ERR", u, e.message); }
}
