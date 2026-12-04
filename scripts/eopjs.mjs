const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA, accept: "application/json, text/plain, */*" }, signal: AbortSignal.timeout(40000) }); return [r.status, await r.text(), r.headers.get("content-type")]; } catch (e) { if (i === 3) return [0, e.message, ""]; await new Promise((r) => setTimeout(r, 3000)); } } };
const [, js] = await get("https://app.eop.bg/main.40a2d5552ea2256c.js");
const [, il] = await get("https://app.eop.bg/assets/scripts/initial-load.min.js");
for (const [name, src] of [["main", js], ["init", il]]) {
  for (const re of [/apiUrl|baseUrl|apiBase|serviceUrl|endpoint|environment/gi, /\/api\//g, /config\.json|settings\.json|appsettings/gi, /catalog|Catalog|plan[A-Z]|Plan[A-Z]|230/g, /today/gi]) {
    const hits = [...src.matchAll(re)].slice(0, 12).map((m) => src.slice(Math.max(0, m.index - 120), m.index + 160).replace(/\s+/g, " "));
    console.log(`### ${name} ${re}`); for (const h of hits) console.log("  ", h);
  }
}
for (const p of ["assets/config.json", "assets/settings.json", "assets/appsettings.json", "assets/env.json", "config.json"]) { const [s, t] = await get("https://app.eop.bg/" + p); console.log("cfg", p, s, t.slice(0, 600)); }
