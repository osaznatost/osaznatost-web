const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    console.log("URL", u, r.status, t.length);
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,140}?)<\/a>/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter((h) => /реш|прот|засед|\.pdf|\.docx?|download|page|20(23|24|25|26)/i.test(decodeURIComponent(h.replace(/%(?![0-9a-f]{2})/gi,"%25"))));
    console.log([...new Set(hs)].slice(0, 30).join("\n"));
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
