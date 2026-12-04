const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA } , signal: AbortSignal.timeout(40000) }); return [r.status, await r.text()]; } catch (e) { if (i === 3) return [0, e.message]; await new Promise((r) => setTimeout(r, 3000)); } } };
const [, js] = await get("https://app.eop.bg/3281.46b3924168d47367.js");
for (const w of ["GetAnnualProcurementPlansAdvancedSearchResult", "GetPublishedTendersAdvancedSearchResult", "GetOpenData", "DownloadAnnualProcurementPlansAdvancedSearchFileContent", "GetPublishedTendersSearchResult", "this.controller=", "controller=\"Search"]) {
  let i = -1, n = 0; while ((i = js.indexOf(w, i + 1)) >= 0 && n++ < 3) console.log(`## ${w}\n`, js.slice(Math.max(0, i - 500), i + 500).replace(/\s+/g, " "));
}
const ctrls = new Set([...js.matchAll(/controller\s*=\s*"([^"]+)"/g)].map((m) => m[1]));
console.log("CONTROLLERS", [...ctrls].join(", "));
