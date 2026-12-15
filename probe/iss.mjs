import { readFileSync } from "node:fs";
const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const L = JSON.parse(readFileSync("probe/iss.json", "utf8"));
const res = {};
await Promise.all(L.map(async ([eik, t, core, cands], i) => {
  await new Promise((r) => setTimeout(r, i * 120));
  for (const u of cands) {
    try {
      const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(12000), redirect: "follow" });
      if (!r.ok) continue;
      const x = (await r.text()).toLowerCase();
      if (x.includes(eik) || x.includes(core) || x.includes(t.toLowerCase() + " ")) { res[eik] = [r.url]; break; }
    } catch {}
  }
}));
console.log("RESULT " + JSON.stringify(res));
