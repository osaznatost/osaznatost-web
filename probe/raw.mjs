const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA }); const t = await r.text();
    console.log("URL", u, r.status, t.length);
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter((h) => /реш|прот|заседан|files|page=|news\//i.test(h));
    console.log(hs.slice(0, 50).join("\n"));
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
