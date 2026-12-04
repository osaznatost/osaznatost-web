import { createHash } from "node:crypto";
const ck = "osz_auth=" + createHash("sha256").update(process.env.SITE_PASSWORD).digest("hex");
for (const p of process.env.PATHS.split(" ")) {
  const t = (await (await fetch("https://osaznatost.pavlin140.workers.dev" + p, { headers: { cookie: ck } })).text()).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const w of process.env.WORDS.split("|")) { const i = t.indexOf(w); console.log(p.slice(0, 50), "|", w, "=>", i < 0 ? "НЯМА" : t.slice(Math.max(0, i - 100), i + 400)); }
}
const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/proc_contracts?buyer_eik=eq.000776089&id=eq.${encodeURIComponent("563764|LOT-0001|155731")}&select=id,cpv,contract_value_eur`, { headers: { apikey: process.env.SUPABASE_SECRET_KEY } });
console.log(await r.text());
