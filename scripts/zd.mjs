import { createHash } from "node:crypto";
const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_SECRET_KEY;
const r = await fetch(`${U}/rest/v1/proc_contracts?buyer_eik=eq.000776089&contract_date=gte.2024-06-01&unp=in.(00257-2024-0006,00257-2024-0048,00257-2026-0021)&select=id,unp,contract_number,contract_value_eur`, { headers: { apikey: K, authorization: `Bearer ${K}` } });
const rows = await r.json(); console.log(JSON.stringify(rows));
const ck = "osz_auth=" + createHash("sha256").update(process.env.SITE_PASSWORD).digest("hex");
for (const x of rows) {
  const u = `https://osaznatost.pavlin140.workers.dev/porachki/dogovor/${encodeURIComponent(x.id)}`;
  const t = await (await fetch(u, { headers: { cookie: ck } })).text();
  const i = t.indexOf("Плащания и приемане");
  console.log(x.unp, u, i > 0 ? "ИМА" : "НЯМА", i > 0 ? t.slice(i, i + 1500).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600) : "");
}
