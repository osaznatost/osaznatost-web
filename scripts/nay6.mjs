const B = "https://storage.googleapis.com/data-electionsbg-com";
for (const p of ["/funds/projects/by-ekatte/05815-summary.json", "/data/funds/projects/by-ekatte/05815-summary.json", "/funds/projects/by-ekatte/05815.json", "?prefix=funds/projects/by-ekatte/058&max-keys=5", "?prefix=&delimiter=/&max-keys=50"]) {
  const r = await fetch(B + p, { headers: { "user-agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" } }); const t = await r.text();
  console.log("==", p, r.status, t.length); console.log(t.replace(/<\/(Key|Prefix)>/g, "$&\n").replace(/<[^>]+>/g, " ").slice(0, 2500));
}
