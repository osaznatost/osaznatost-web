const rd = await (await fetch("https://raw.githubusercontent.com/atanasster/electionsbg/main/README.md")).text();
console.log([...new Set([...rd.matchAll(/https?:\/\/[^\s)"'<>]+/g)].map((m) => m[0]))].slice(0, 40).join("\n"));
for (const h of ["https://electionsbg.com", "https://www.electionsbg.com", "https://nayasno.bg", "https://www.nayasno.bg"]) {
  for (const p of ["/data/funds/projects/by-ekatte/05815-summary.json", "/funds/projects/by-ekatte/05815-summary.json"]) {
    try { const r = await fetch(h + p, { headers: { "user-agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" } }); console.log(h + p, r.status, r.headers.get("content-type"), (await r.text()).slice(0, 200).replace(/\s+/g, " ")); } catch (e) { console.log(h + p, e.message); }
  }
}
