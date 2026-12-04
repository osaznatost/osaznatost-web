const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const h = await (await fetch("https://app.eop.bg/today/368852", { headers: { "user-agent": UA } })).text();
const js = [...h.matchAll(/src="([^"]+\.js)"/g)].map((m) => new URL(m[1], "https://app.eop.bg/").href);
console.log(js);
for (const u of js) {
  const t = await (await fetch(u, { headers: { "user-agent": UA } })).text();
  const hits = [...new Set([...t.matchAll(/["'`]((?:\/|https?:\/\/[^"'`]*)?api\/[A-Za-z0-9_\-\/{}$.]*today[A-Za-z0-9_\-\/{}$.]*|[A-Za-z0-9_\-\/]*\/today\/[A-Za-z0-9_\-\/{}$.]*)["'`]/gi)].map((m) => m[1]))];
  if (hits.length) console.log(u, hits.slice(0, 30));
  const base = [...new Set([...t.matchAll(/https?:\/\/[a-z0-9.-]*eop\.bg[^"'`\s]*/gi)].map((m) => m[0]))];
  if (base.length) console.log("BASE", base.slice(0, 20));
}
