const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const ref = await (await fetch("http://rss.bse-sofia.bg/?page=ReferenceData", { headers: UA })).text();
const items = [...ref.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map((x) => [x[1], x[2]])));
const bg = items.filter((x) => x.ISIN?.startsWith("BG") && x.InstrumentType === "shares" && !x.LastTradingDate);
console.log("REF", items.length, "BG shares", bg.length, JSON.stringify([...new Set(items.map((x) => x.MarketSegmentBG))]));
const sample = bg.filter((x) => x.LEI).slice(0, 3);
console.log("SAMPLE", JSON.stringify(sample.map((x) => [x.Ticker, x.ISIN, x.LEI, x.IssuerNameBG, x.MarketSegmentBG, x.Volume])));
for (const u of ["https://filings.xbrl.org/api/filings?filter[country]=BG&page[size]=2", `https://filings.xbrl.org/api/entities/${sample[0]?.LEI}`, `https://filings.xbrl.org/api/entities/${sample[0]?.LEI}/filings?page[size]=3`, "https://filings.xbrl.org/api/filings?page[size]=1&filter[country]=PL"]) {
  try { const r = await fetch(u, { headers: UA }); const t = await r.text(); console.log("X", u, r.status, t.slice(0, 900).replace(/\s+/g, " ")); } catch (e) { console.log("X", u, "ERR", e.message); } }
