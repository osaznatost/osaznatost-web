const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); const h = await r.text();
  console.log("RAW", u, r.status, r.headers.get("content-type"), h.length, h.replace(/<[^>]+>/g," ").replace(/\s+/g, " ").slice(0, 1500)); } catch (e) { console.log("RAW", u, "ERR", e.message); } }
