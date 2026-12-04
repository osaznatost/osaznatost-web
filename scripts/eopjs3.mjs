const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u, h = {}) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA, accept: "application/json, text/plain, */*", ...h }, signal: AbortSignal.timeout(40000) }); return [r.status, await r.text()]; } catch (e) { if (i === 3) return [0, e.message]; await new Promise((r) => setTimeout(r, 3000)); } } };
const [, rt] = await get("https://app.eop.bg/runtime.f27e4c646b4c411f.js");
// webpack chunk map: {id:"hash"}
const m = rt.match(/\{(\d+:"[0-9a-f]+"(?:,\d+:"[0-9a-f]+")*)\}\[\w+\]\+"\.js"/) || rt.match(/\{([^{}]*"[0-9a-f]{16}"[^{}]*)\}/);
const pairs = m ? [...m[1].matchAll(/(\d+):"([0-9a-f]+)"/g)].map((x) => `${x[1]}.${x[2]}.js`) : [];
console.log("chunks", pairs.length);
const found = new Map();
for (const c of pairs) {
  const [s, js] = await get("https://app.eop.bg/" + c);
  if (s !== 200) continue;
  for (const mm of js.matchAll(/["'`]((?:[a-z]+\/)*(?:[a-z-]*(?:annual|plan|publishedtender|published-tender|publictender|search|catalog|opendata|open-data)[a-z\-\/{}$]*))["'`]/gi)) { const p = mm[1]; if (p.length > 4 && p.length < 90) found.set(p, c); }
  for (const mm of js.matchAll(/apiBaseUrl\}\/([^`"']+)[`"']/g)) found.set(mm[1], c);
}
console.log([...found].map(([p, c]) => `${p}   (${c})`).join("\n").slice(0, 12000));
