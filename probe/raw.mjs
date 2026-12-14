const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) {
  try { const r = await fetch(u, { headers: UA }); const t = await r.text();
    console.log("URL", u, r.status, t.length);
    const hs = [...new Set([...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))].filter((h) => /uploads|\.(pdf|docx?)/i.test(h));
    console.log(hs.slice(0, 40).join("\n"));
    const m = t.match(/<h1[^>]*>([\s\S]{0,200}?)<\/h1>/); console.log("H1", m?.[1]);
  } catch (e) { console.log("ERR", u, e.message, e.cause?.code); }
}
