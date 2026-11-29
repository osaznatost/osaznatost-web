// Проба от български IP: сайтове на общини, които отказват връзка от чужбина (Търговище, Смолян).
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of ["https://www.targovishte.bg/", "https://obs.targovishte.bg/", "https://www.smolyan.bg/", "https://obs.smolyan.bg/"]) {
  try { const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30000) }); const h = await r.text();
    console.log("PROBE", u, r.status, h.length, (h.match(/<title>([^<]*)/) ?? [])[1] ?? "");
    for (const l of [...new Set([...h.matchAll(/href="([^"]+)"[^>]*>([^<]{3,90})/g)].filter((m) => /решени|съвет|протокол/i.test(m[2])).map((m) => m[1] + " | " + m[2].trim()))].slice(0, 12)) console.log("PROBE  ", l);
  } catch (e) { console.log("PROBE", u, "ERR", e.message, e.cause?.code ?? ""); }
}
