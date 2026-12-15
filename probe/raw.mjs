const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    console.log("URL", u, r.status, t.length);
    const body = t.replace(/<script[\s\S]*?<\/script>/g, "");
    const i = body.search(/item-page|itemFullText|com-content-article/); console.log("BODY", body.slice(i, i + 4000).replace(/\s+/g, " "));
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
