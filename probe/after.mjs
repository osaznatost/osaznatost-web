const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const [u, marker] = process.argv.slice(2);
const t = await (await fetch(u, { headers: UA })).text(); const i = t.indexOf(marker);
console.log("AFTER", t.slice(i, i + 3000).replace(/\s+/g, " "));
