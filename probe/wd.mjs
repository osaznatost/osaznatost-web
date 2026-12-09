const q = `SELECT ?m ?mLabel ?site WHERE { ?m wdt:P31 wd:Q1906268; wdt:P856 ?site. SERVICE wikibase:label { bd:serviceParam wikibase:language "bg". } }`;
const r = await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), { headers: { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)", Accept: "application/sparql-results+json" } });
const j = await r.json();
for (const b of j.results.bindings) console.log("WD", b.mLabel.value, "|", b.site.value);
