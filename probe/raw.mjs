const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    console.log("URL", u, r.status, r.url, t.length);
    const hs = [...t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,160}?)<\/a>/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter((h) => /invest|инвест|financ|финанс|report|отчет|esef|xhtml|zip|акционер|disclos/i.test(h));
    console.log([...new Set(hs)].slice(0, 30).join("\n"));
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
