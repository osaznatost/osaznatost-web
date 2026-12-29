// Годишните отчети в ESEF от публичния регистър на КФН (eis.fsc.bg → Капиталов пазар → Публични дружества и емитенти → Отчети).
// КФН ни насочи там с Решение № 792-ОИ/29.12.2026 по ЗДОИ. Регистърът е публичен; четем го бавно, с честен User-Agent.
// За всяко дружество от БФБ (по ЕИК) намираме записа му и добавяме ZIP пакетите ESEF за 2021+ в data/bse/esef-files.json;
// после scripts/import-esef.mjs ги сваля и чете (същият четец като за сайтовете на дружествата).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const B = "https://eis.fsc.bg/rest/public-register";
const J = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const companies = J("data/bse/companies.json", { companies: [] }).companies.filter((c) => c.eik);
const files = J("data/bse/esef-files.json", {});
const state = J("data/bse/kfn-pnl.json", {}); // ЕИК → { pnlId, checked }
const ONLY = (process.env.ONLY || "").split(/[\s,]+/).filter(Boolean);
const T0 = Date.now(), BUDGET = Number(process.env.MINUTES || 40) * 60e3;
async function j(u, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { method: body ? "POST" : "GET", headers: { "User-Agent": UA, "Content-Type": "application/json", Accept: "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
      if (r.status === 429 || r.status >= 500) { await sleep(10000 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 2) throw e; await sleep(5000); }
  }
}
let added = 0, seen = 0;
const today = new Date().toISOString().slice(0, 10);
for (const c of companies) {
  if (ONLY.length && !ONLY.includes(c.eik) && !ONLY.includes(c.ticker)) continue;
  if (Date.now() - T0 > BUDGET) { console.log("Времето свърши — продължава при следващото пускане"); break; }
  const st = state[c.eik] ?? {};
  if (st.checked && (Date.now() - Date.parse(st.checked)) / 864e5 < 30) continue; // веднъж месечно на дружество
  try {
    if (!st.pnlId) {
      const r = await j(`${B}/pnls`, { catalogElementId: "501", filterBy: { pnlName: null, pnlTypeName: null, eik: c.eik, leiCode: null, pnlStatusName: null }, alphabetLetter: null, page: 1, size: 30 });
      await sleep(2000);
      const hit = (r?.result ?? []).find((x) => x.eik === c.eik);
      if (!hit) { state[c.eik] = { checked: today, none: true }; console.log(`${c.ticker}: няма запис в регистъра`); continue; }
      st.pnlId = hit.pnlId;
    }
    const reps = await j(`${B}/detailed-info/reports/register/501/section/80/pnl/${st.pnlId}`);
    await sleep(2000);
    const zips = [...new Map((reps ?? []).filter((x) => /\.zip(\.p7m)?$/i.test(x.documentFile ?? "") && Number(x.documentYear) >= 2021).map((x) => [x.documentId, x])).values()];
    const cur = new Set(files[c.eik] ?? []);
    for (const z of zips) {
      const u = `${B}/download/report/${z.documentId}?attachment=true&sectionName=report#${z.documentFile.replace(/\.p7m$/i, "")}`;
      if (!cur.has(u)) { cur.add(u); added++; }
    }
    files[c.eik] = [...cur]; seen++;
    state[c.eik] = { pnlId: st.pnlId, checked: today, esef: zips.length };
    console.log(`${c.ticker}: ${zips.length} ESEF пакета`);
  } catch (e) { console.log(`${c.ticker}: ${e.message}`); }
}
writeFileSync("data/bse/esef-files.json", JSON.stringify(files, null, 1));
writeFileSync("data/bse/kfn-pnl.json", JSON.stringify(state, null, 1));
console.log(`КФН: прегледани ${seen} дружества, нови пакети ${added}`);
