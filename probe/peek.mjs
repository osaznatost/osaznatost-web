const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const urls = process.argv.slice(2);
for (const u of urls) {
  try {
    const r = await fetch(u, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const h = await r.text();
    console.log("=== PAGE", u, r.status, r.url, h.length);
    const links = [...h.matchAll(/(?:href|src)="([^"]+)"[^>]*>?([\s\S]{0,90}?)(?:<\/a>|$)/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 70));
    for (const l of [...new Set(links)].slice(0, 120)) console.log("L", l);
    const scr = [...h.matchAll(/(?:fetch|ajax|url)\s*[:(]\s*['"]([^'"]+)['"]/g)].map((m) => m[1]); if (scr.length) console.log("JS", [...new Set(scr)].join(" "));
  } catch (e) { console.log("=== PAGE", u, "ERR", e.message); }
}
