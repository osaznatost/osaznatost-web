const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]).filter(([h, x]) => /\.(pdf|docx?|zip|rar)\b|uploads|download|attachment/i.test(h));
    console.log("URL", u, r.status, t.length, "files:", hs.length);
    for (const [h, x] of hs.slice(0, 6)) console.log("  ", decodeURIComponent(h).slice(0, 150), "|", x.slice(0, 70));
    if (hs.length > 6) for (const [h, x] of hs.slice(-3)) console.log("  …", decodeURIComponent(h).slice(0, 150), "|", x.slice(0, 70));
  } catch (e) { console.log("ERR", u, e.message); }
}
