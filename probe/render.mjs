const { chromium } = await import("playwright");
const b = await (await chromium.launch()).newContext({ userAgent: "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" });
for (const u of process.argv.slice(2)) {
  const pg = await b.newPage(); await pg.goto(u, { waitUntil: "networkidle", timeout: 90000 }); const h = await pg.content(); await pg.close();
  const L=[...h.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>[m[1],m[2].replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim()]).filter(([a,t])=>/protocols-and-decisions|reshen|resh|\.docx?|protokol/i.test(a));
  console.log("URL",u,h.length,L.length); for(const l of L.slice(0,40)) console.log("  ",l[0].slice(0,200),"|",l[1].slice(0,100));
}
process.exit(0);
