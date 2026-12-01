const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of process.argv.slice(2)) {
  const t = await (await fetch(u, { headers: { "user-agent": UA } })).text();
  console.log("=== " + u);
  const i = t.search(/Решени[яе]\s*№/);
  const hs = [...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !/\.(css|js|png|jpg|ico)|section-|subsection-|facebook|#|mailto/i.test(h));
  console.log([...new Set(hs)].slice(-60).join("\n"));
  if (i > 0) console.log("CTX:", t.slice(i - 300, i + 900).replace(/\s+/g, " "));
}
