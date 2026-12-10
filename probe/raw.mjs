const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); const h = await r.text();
  const hrefs = [...new Set([...h.matchAll(/href="([^"#]+)"/g)].map(m => m[1]))];
  console.log("RAW", u, r.status, r.url, h.length, JSON.stringify(hrefs.filter(x=>!/\.(css|js|png|jpg|ico)/.test(x)).slice(0, 80))); } catch (e) { console.log("RAW", u, "ERR", e.message); } }
