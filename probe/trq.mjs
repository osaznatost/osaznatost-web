const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)", Accept: "application/json" };
const B = "https://portal.registryagency.bg/CR/api/Deeds/";
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
for (const p of process.argv.slice(2)) {
  try { const r = await fetch(B + p, { headers: UA, signal: AbortSignal.timeout(60000) }); const t = await r.text();
    console.log("Q", p, r.status, t.length, r.headers.get("x-total-count") ?? "", t.slice(0, 1500).replace(/\s+/g, " "));
  } catch (e) { console.log("ERR", p, e.message); }
  await sl(5000);
}
