const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const a of process.argv.slice(2)) { const [u, w] = a.split("|");
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); const t = await r.text();
    console.log("C", r.status, u, new RegExp(w, "i").test(t) ? "ИМЕ✓" : "име?", (t.match(/<title>([^<]{0,80})/i)?.[1] ?? "").replace(/\s+/g, " "));
  } catch (e) { console.log("C ERR", u, e.message); } }
