const r = await fetch("https://www.neochim.bg/i/2025/549300FQ4SLXCQ46DP30-20251231-BG-SEP.xhtml", { headers: { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" } });
const x = await r.text();
console.log("LEN", x.length, "tr", (x.match(/<tr\b/gi) || []).length, "ix", (x.match(/<ix:/gi) || []).length, "div", (x.match(/<div\b/gi)||[]).length);
for (const k of ["Общо активи", "ОБЩО АКТИВИ", "Сума на активите", "Собствен капитал"]) { const i = x.indexOf(k); if (i > 0) { console.log("== " + k); console.log(x.slice(i - 600, i + 900).replace(/\s+/g, " ")); break; } }
