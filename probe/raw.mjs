const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); const b = Buffer.from(await r.arrayBuffer()); const h = new TextDecoder("windows-1251").decode(b);
  const hrefs = [...h.matchAll(/href="([^"?][^"]*)"/g)].map(m => decodeURIComponent(m[1]));
  console.log("RAW", u, r.status, hrefs.length, JSON.stringify(hrefs.slice(-25))); } catch (e) { console.log("RAW", u, "ERR", e.message); } }
