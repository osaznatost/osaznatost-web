const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA }); const t = await r.text();
    console.log("URL", u, r.status, t.length);
    const hs = [...new Set([...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))].filter((h) => /\?p=|\.(pdf|docx?)|paged|cat=/.test(h));
    console.log(hs.slice(0, 60).join("\n"));
    if (/captcha|challenge|cf-chl/i.test(t)) console.log("BOTCHECK");
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
