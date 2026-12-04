const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const s of process.argv.slice(2)) {
  try {
    const r = await fetch(`${s}/wp-json/wp/v2/categories?per_page=100&search=${encodeURIComponent(process.env.Q||"решени")}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
    const a = await r.json();
    console.log(s, r.status, Array.isArray(a) ? a.map((c) => `${c.id}:${c.name}:${c.count}`).join(" | ") : JSON.stringify(a).slice(0, 100));
  } catch (e) { console.log(s, "ERR", e.message); }
}
