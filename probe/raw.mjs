const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const [u, re] of [[process.argv[2], /Решени|2026|2025/], [process.argv[3], /pdf|doc|Решени/i], [process.argv[4], /Общински съвет|savet/i], [process.argv[5], /Общински съвет|savet/i]]) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); const h = await r.text();
    const i = Math.max(0, h.search(re)); console.log("RAW", u, r.status, h.length, h.slice(i, i + 2500).replace(/\s+/g, " ")); } catch (e) { console.log("RAW", u, "ERR", e.message); }
}
