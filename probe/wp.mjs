const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  const r = await fetch(u, { headers: UA }); const t = await r.text();
  console.log("URL", u, r.status, r.headers.get("x-wp-total"), r.headers.get("x-wp-totalpages"), t.length);
  try { const j = JSON.parse(t); for (const p of j.slice(0, 5)) console.log("  ", p.date, (p.title?.rendered ?? "").slice(0, 90), "|", (p.content?.rendered ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200), "|", [...(p.content?.rendered ?? "").matchAll(/href="([^"]+)"/g)].map((m) => m[1]).slice(0, 3).join(" ")); } catch (e) { console.log(t.slice(0, 300)); }
}
