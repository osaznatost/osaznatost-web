const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of process.argv.slice(2)) {
  const t = await (await fetch(u, { headers: { "user-agent": UA } })).text();
  const i = t.search(/<main|id="content"|class="content|item-page|blog/i);
  console.log("=== " + u + " " + t.length + " main@" + i);
  const body = t.slice(Math.max(0, i));
  const hs = [...body.matchAll(/href="([^"]+)"[^>]*>([\s\S]{0,150}?)<\/a>/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)).filter((h) => !/\.(css|js|png|jpg)|facebook|youtube|mailto|tel:/i.test(h));
  console.log([...new Set(hs)].slice(0, 40).join("\n"));
}
