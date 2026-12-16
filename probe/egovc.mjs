const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const { chromium } = await import("playwright");
const ctx = await (await chromium.launch()).newContext({ userAgent: UA });
for (const u of process.argv.slice(2)) {
  const pg = await ctx.newPage();
  try {
    const r = await pg.goto(u, { waitUntil: "networkidle", timeout: 90000 }); const h = await pg.content();
    const files = [...h.matchAll(/<a[^>]+href="([^"]*\/wps\/wcm\/connect\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    const subs = [...h.matchAll(/<a[^>]+href="([^"]*decisions[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => `${m[1].slice(-70)} | ${m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 40)}`);
    console.log(`R ${r?.status()} ${u.replace("https://staging.egov.bg/wps/portal/", "")} files ${files.length}: ${files.slice(0, 2).join(" || ").slice(0, 160)}`);
    if (!files.length) for (const s of [...new Set(subs)].slice(0, 8)) console.log("    ", s);
  } catch (e) { console.log(`ERR ${u} ${e.message.slice(0, 80)}`); } finally { await pg.close(); }
}
process.exit(0);
