// Евросредства по населени места (ИСУН 2020), обработени от проекта „Наясно“ (MIT) —
// публичната им папка с данни storage.googleapis.com/data-electionsbg-com/funds/projects/by-ekatte/.
// Изход: data/funds/ekatte/NN.json (NN = първите 2 цифри на ЕКАТТЕ) с обобщение и до TOP договора.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const B = "https://storage.googleapis.com/data-electionsbg-com/funds/projects/by-ekatte/";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const TOP = 30;
const places = JSON.parse(readFileSync("data/places.json", "utf8"));
const ekattes = places.oblasts.flatMap((o) => o.municipalities.flatMap((m) => m.settlements.map((s) => s[0])));
const get = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(120000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 3000)); } } };
const r0 = (v) => Math.round(v ?? 0);
const short = (s) => (s ?? "").replace(/\s*\((от|към) дата.*\)$/, "").replace(/^В изпълнение$/, "в изпълнение").toLowerCase();
const shards = {};
let found = 0, failed = 0;
for (let i = 0; i < ekattes.length; i += 8) {
  await Promise.all(ekattes.slice(i, i + 8).map(async (e) => {
    try {
      const j = await get(`${B}${e}.json`);
      if (!j) return;
      const list = j.contracts ?? Object.values(j).find(Array.isArray) ?? [];
      if (!list.length) return;
      found++;
      const progs = new Map();
      let total = 0, paid = 0; const ben = new Set();
      for (const c of list) { total += c.totalEur ?? 0; paid += c.paidEur ?? 0; ben.add(c.beneficiaryEik || c.beneficiaryName); const p = progs.get(c.programName) ?? { n: 0, t: 0 }; p.n++; p.t += c.totalEur ?? 0; progs.set(c.programName, p); }
      const top = [...list].sort((a, b) => (b.totalEur ?? 0) - (a.totalEur ?? 0)).slice(0, TOP)
        .map((c) => [c.contractNumber, (c.title ?? "").slice(0, 200), c.beneficiaryEik ?? null, c.beneficiaryName ?? null, r0(c.totalEur), r0(c.paidEur), short(c.status), c.programName ?? null]);
      (shards[e.slice(0, 2)] ??= {})[e] = { n: list.length, ben: ben.size, total: r0(total), paid: r0(paid), progs: [...progs].sort((a, b) => b[1].t - a[1].t).slice(0, 6).map(([name, p]) => [name, p.n, r0(p.t)]), top };
    } catch (err) { failed++; console.warn(e, err.message); }
  }));
}
if (failed > 50) { console.error(`Твърде много грешки: ${failed}`); process.exit(1); }
rmSync("data/funds/ekatte", { recursive: true, force: true });
mkdirSync("data/funds/ekatte", { recursive: true });
for (const [k, v] of Object.entries(shards)) writeFileSync(`data/funds/ekatte/${k}.json`, JSON.stringify(v));
writeFileSync("data/funds/ekatte/meta.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), settlements: found, source: "ИСУН 2020 (2020.eufunds.bg), обработено от „Наясно“ (MIT)", url: "https://naiasno.bg/funds" }));
console.log(`населени места с проекти: ${found} от ${ekattes.length}; грешки: ${failed}`);
