const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const urls = process.argv.slice(2);
for (const u of urls) {
  try {
    const r = await fetch(u, { headers: UA, redirect: "follow" }); const h = await r.text();
    const links = [...h.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(m => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]);
    const rel = links.filter(([href, t]) => /решен|протокол|pdf|docx?$|заседан|obs|council|съвет/i.test(href + " " + t));
    console.log("URL", u, r.status, r.url, h.length, "links", links.length, "rel", rel.length);
    for (const l of rel.slice(0, 40)) console.log("  ", l[0].slice(0, 140), "|", l[1].slice(0, 90));
  } catch (e) { console.log("URL", u, "ERR", e.message); }
}
