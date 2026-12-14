const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    console.log("URL", u, r.status, r.url, t.length);
    const hs = [...new Set([...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))].filter((h) => /council|reshen|decision|savet|съвет/i.test(h));
    console.log(hs.slice(0, 30).join("\n"));
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
