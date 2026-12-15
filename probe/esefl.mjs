const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]);
    const f = hs.filter(([h, x]) => /esef|xhtml|\.zip|ixbrl/i.test(h + " " + x));
    const ir = hs.filter(([h, x]) => /инвеститор|investor|финансови отчети|financial report|годишн|annual|отчет/i.test(h + " " + x));
    console.log("URL", u, r.status, t.length, "esef:", f.length);
    for (const [h, x] of f.slice(0, 5)) console.log("  E", h.slice(0, 150), "|", x.slice(0, 60));
    for (const [h, x] of ir.slice(0, 8)) console.log("  I", h.slice(0, 150), "|", x.slice(0, 60));
  } catch (e) { console.log("ERR", u, e.message); }
}
