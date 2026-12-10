const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); const b = Buffer.from(await r.arrayBuffer()); const h = new TextDecoder(/1251/i.test(r.headers.get("content-type")||"")?"windows-1251":"utf-8").decode(b);
  const hrefs = [...h.matchAll(/href="([^"?][^"]*)"/g)].map(m => { try { return decodeURIComponent(m[1]) } catch { return m[1] } });
  console.log("RAW", u, r.status, r.headers.get("content-type"), b.length, hrefs.length ? JSON.stringify(hrefs.slice(-20)) : h.replace(/<[^>]+>/g," ").replace(/\s+/g," ").slice(0,600)); } catch (e) { console.log("RAW", u, "ERR", e.message); } }
