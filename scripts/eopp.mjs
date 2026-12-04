const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const u = "https://storage.eop.bg/open-data-2026-12-03/" + encodeURIComponent("Автоматично генерирани данни за поръчки, публикувани в ЦАИС ЕОП на 03.12.2026.json");
const r = await fetch(u, { headers: { "user-agent": UA } }); const j = await r.json();
const arr = Array.isArray(j) ? j : (j.data || j.items || Object.values(j)[0]);
console.log("type", Array.isArray(j), Object.keys(j).slice(0,10), "n", arr.length);
console.log(JSON.stringify(arr[0], null, 1).slice(0, 4000));
const keys = {}; for (const x of arr) for (const k of Object.keys(x)) keys[k] = (keys[k]||0)+1; console.log(keys);
for (const k of Object.keys(arr[0])) { const vals = {}; for (const x of arr) { const v = x[k]; if (typeof v === "string" && v.length < 60) vals[v] = (vals[v]||0)+1; } const e = Object.entries(vals); if (e.length > 1 && e.length < 30) console.log(k, e.sort((a,b)=>b[1]-a[1]).slice(0,15)); }
