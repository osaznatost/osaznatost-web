const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const fs = await import("node:fs");
for (const u of ["https://rss.bse-sofia.bg/robots.txt","https://rss.bse-sofia.bg/download/trades15minDelay/?O=D","https://rss.bse-sofia.bg/download/bestOrders15minDelay/?O=D"]) {
  const r = await fetch(u, { headers: UA }); const b = Buffer.from(await r.arrayBuffer());
  console.log("URL", u, r.status, r.headers.get("content-type"), r.headers.get("content-disposition"), b.length);
  const t = b.toString("utf8"); console.log(t.slice(0, 2500)); console.log("...TAIL", t.slice(-800));
}
