const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const u = process.argv[2]; const h = await (await fetch(u, { headers: UA })).text();
const i = h.search(/Решение\s*№\s*\d/); console.log("RAW", h.slice(i - 1500, i + 2500).replace(/\s+/g, " "));
const j = h.lastIndexOf("Решение"); console.log("END", h.slice(j - 1200, j + 300).replace(/\s+/g, " "));
