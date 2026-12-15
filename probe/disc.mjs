import { readFileSync } from "node:fs";
const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const L = JSON.parse(readFileSync("probe/missing.json", "utf8"));
async function f(u) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000), redirect: "follow" }); const t = await r.text(); return { s: r.status, u: r.url, t }; } catch (e) { return { s: 0, e: e.cause?.code || e.message }; } }
const out = [];
await Promise.all(L.map(async ([c, n, t], i) => {
  await new Promise((r) => setTimeout(r, i * 150));
  const cands = [`https://${t}.obs-savet.eu/`, `https://staging.egov.bg/wps/portal/${t}`, `https://www.${t}.bg/`, `https://${t}.bg/`, `https://www.obshtina-${t}.bg/`, `https://obshtina${t.replace(/-/g, "")}.bg/`, `https://www.obs-${t}.bg/`];
  const hits = [];
  for (const u of cands) {
    const r = await f(u);
    if (r.s === 200 && r.t.length > 3000) {
      const title = (r.t.match(/<title>([\s\S]{0,150}?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ");
      if (u.includes("egov") && !r.u.includes(t)) continue;
      const links = [...r.t.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]{0,120}?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()]).filter(([h, x]) => /решени|reshen|общински съвет|obshtinski-savet|council|obs/i.test(h + " " + x)).slice(0, 6);
      hits.push({ u: r.u, title, links });
    }
  }
  out.push({ c, n, hits });
}));
for (const o of out.sort((a, b) => a.c.localeCompare(b.c))) {
  console.log(`== ${o.c} ${o.n}`);
  for (const h of o.hits) { console.log(`  ${h.u} | ${h.title}`); for (const [a, b] of h.links) console.log(`     ${a} | ${b}`); }
}
