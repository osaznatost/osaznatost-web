const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const [re0, ...us] = process.argv.slice(2); const re = new RegExp(re0, "gi");
for (const u of us) {
  try { const r = await fetch(encodeURI(decodeURI(u)), { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    const ms = [...t.matchAll(re)]; console.log("URL", u, r.status, t.length, "n:", ms.length);
    for (const m of ms.slice(0, 6)) console.log("   ", t.slice(Math.max(0, m.index - 120), m.index + 200).replace(/\s+/g, " "));
  } catch (e) { console.log("ERR", u, e.message); }
}
