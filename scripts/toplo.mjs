const H = { apikey: process.env.SUPABASE_SECRET_KEY };
const q = async (p) => (await fetch(`${process.env.SUPABASE_URL}/rest/v1/${p}`, { headers: H })).json();
const rows = await q("proc_contracts?select=contract_date,contract_value_eur,supplier_names,supplier_eiks,offers_count,tender_name,is_framework,procedure_type&buyer_eik=eq.831609046&limit=5000");
console.log("contracts", rows.length);
const by = {};
for (const r of rows) { (r.supplier_eiks ?? []).forEach((e, i) => { const k = e + " " + (r.supplier_names?.[i] ?? ""); const o = by[k] ??= { n: 0, v: 0, one: 0, fw: 0, y: new Set() }; o.n++; o.v += (r.contract_value_eur ?? 0) / r.supplier_eiks.length; if (r.offers_count === 1) o.one++; if (r.is_framework) o.fw++; o.y.add(r.contract_date?.slice(0, 4)); }); }
const tot = rows.reduce((s, r) => s + (r.contract_value_eur ?? 0), 0); console.log("total", Math.round(tot));
for (const [k, o] of Object.entries(by).sort((a, b) => b[1].v - a[1].v).slice(0, 12)) console.log(Math.round(o.v), o.n, "една оферта:", o.one, "рамк:", o.fw, [...o.y].sort().join(","), k);
