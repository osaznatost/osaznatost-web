const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of ["https://storage.eop.bg/", "https://storage.eop.bg/open-data-2026-12-03?list-type=2", "https://storage.eop.bg/open-data-2026-12-03/", "https://storage.eop.bg/?list-type=2&max-keys=50"]) {
  try { const r = await fetch(u, { headers: { "user-agent": UA } }); const t = await r.text(); console.log("===", u, r.status, t.length); console.log(t.replace(/<\/(Key|Name)>/g, "$&\n").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").slice(0, 3000)); } catch (e) { console.log(u, e.message); }
}
