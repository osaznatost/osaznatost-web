const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); const h = await r.text();
    const hits = [...h.matchAll(/Решени[ея][^<]{0,10}№?\s*\d+/g)].length;
    const i = Math.max(0, h.search(/Решение\s*№|РЕШЕНИЕ\s*№|\.pdf/));
    console.log("RAW", u, r.status, h.length, "hits", hits, h.slice(Math.max(0, i - 600), i + 1800).replace(/\s+/g, " "));
    const api = [...h.matchAll(/["'](\/api\/[^"']+|https?:\/\/[^"']*api[^"']*)["']/g)].map((m) => m[1]); console.log("API", [...new Set(api)].slice(0, 15).join(" "));
  } catch (e) { console.log("RAW", u, "ERR", e.message); }
}
