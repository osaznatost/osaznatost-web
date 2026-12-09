import { readFileSync } from "node:fs";
const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const list = JSON.parse(readFileSync("probe/missing.json", "utf8"));
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) }); return r.ok ? await r.text() : ""; } catch { return ""; } };
let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length) { const x = list[i++]; if (!x.site) { console.log("M", x.code, "-"); continue; }
  const root = new URL(x.site).origin; let mails = new Set();
  for (const u of [x.site, root + "/kontakti", root + "/contacts", root + "/kontakt", root + "/obshtinski-savet"]) { const h = await get(u); for (const m of h.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) if (!/\.(png|jpg|gif|webp)$/i.test(m[0])) mails.add(m[0].toLowerCase()); if (mails.size > 6) break; }
  console.log("M", x.code, [...mails].slice(0, 8).join(" ")); } }));
