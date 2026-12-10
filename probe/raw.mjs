const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); const h = await r.text();
  console.log("RAW", u, r.status, h.length); if (u.endsWith("robots.txt")) console.log(h.slice(0, 1500));
  else { console.log("MAILS", [...new Set(h.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])].join(" ")); console.log("LINKS", [...new Set([...h.matchAll(/href="([^"]*(?:delay|data|csv|xls|daily|rss|download)[^"]*)"/gi)].map(m=>m[1]))].slice(0,40).join(" ")); } } catch (e) { console.log("RAW", u, "ERR", e.message); } }
