const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const r = await fetch(process.argv[2], { headers: UA }); const h = await r.text();
const i = h.search(/<table|category-list|<tbody/); console.log("RAW", h.slice(i, i + 3500).replace(/\s+/g, " "));
