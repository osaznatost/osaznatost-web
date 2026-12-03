import { createHash } from "node:crypto";
const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_SECRET_KEY;
const r = await fetch(`${U}/rest/v1/proc_contracts?or=(id.in.(155731,188249,265855),notice_id.in.(155731,188249,265855))&select=id,unp,contract_number,contract_value_eur`, { headers: { apikey: K, authorization: `Bearer ${K}` } });
const rows = await r.json(); console.log(JSON.stringify(rows));
const ck = "osz_auth=" + createHash("sha256").update(process.env.SITE_PASSWORD).digest("hex");
for (const x of rows) {
  const u = `https://osaznatost.pavlin140.workers.dev/porachki/dogovor/${encodeURIComponent(x.id)}`;
  const t = await (await fetch(u, { headers: { cookie: ck } })).text();
  const i = t.indexOf("Плащания и приемане");
  console.log(x.unp, u, i > 0 ? "ИМА" : "НЯМА", i > 0 ? t.slice(i, i + 1500).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600) : "");
}
