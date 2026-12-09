const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_PUBLISHABLE_KEY;
const rows = [];
for (let off = 0; ; off += 1000) {
  const r = await fetch(`${U}/rest/v1/proc_contracts?select=id,tender_name,contract_date,contract_value_eur,estimated_value_eur,supplier_eiks,supplier_names,is_framework,procedure_type,offers_count,unp&buyer_eik=eq.831609046&contract_date=gte.2020-01-01&order=contract_date.asc&limit=1000&offset=${off}`, { headers: { apikey: K, authorization: `Bearer ${K}` } });
  const j = await r.json(); if (!Array.isArray(j)) { console.log(j); break; }
  rows.push(...j); if (j.length < 1000) break;
}
const sum = (a) => a.reduce((s, r) => s + (r.contract_value_eur || 0), 0);
console.log("ALL", rows.length, sum(rows).toFixed(0), rows[0]?.contract_date, rows.at(-1)?.contract_date);
console.log("FRAMEWORK", rows.filter(r=>r.is_framework).length, sum(rows.filter(r=>r.is_framework)).toFixed(0));
const by = {};
for (const r of rows) {
  const solo = (r.supplier_eiks || []).length === 1;
  for (const [i, e] of (r.supplier_eiks || []).entries()) {
    const b = (by[e] ??= { name: r.supplier_names?.[i], soloN: 0, soloV: 0, consN: 0, consV: 0 });
    if (solo) { b.soloN++; b.soloV += r.contract_value_eur || 0; } else { b.consN++; b.consV += r.contract_value_eur || 0; }
  }
}
const top = Object.entries(by).sort((a, b) => (b[1].soloV + b[1].consV) - (a[1].soloV + a[1].consV)).slice(0, 15);
for (const [e, b] of top) console.log("SUP", e, b.name, "solo", b.soloN, (b.soloV/1e6).toFixed(2), "cons", b.consN, (b.consV/1e6).toFixed(2));
const big = rows.filter(r => (r.supplier_eiks||[]).length > 1).sort((a,b)=>b.contract_value_eur-a.contract_value_eur).slice(0,10);
for (const r of big) console.log("CONS", r.contract_date, (r.contract_value_eur/1e6).toFixed(2), r.supplier_names.join(" + ").slice(0,140), "|", r.tender_name.slice(0,90));
const top10 = [...rows].sort((a,b)=>b.contract_value_eur-a.contract_value_eur).slice(0,12);
for (const r of top10) console.log("TOP", r.contract_date, (r.contract_value_eur/1e6).toFixed(2), r.supplier_names.join(" + ").slice(0,80), "|", r.tender_name.slice(0,80));
for (const y of [2020,2021,2022,2023,2024,2025,2026]) { const s=rows.filter(r=>r.contract_date?.startsWith(String(y))); console.log("YEAR", y, s.length, (sum(s)/1e6).toFixed(1)); }
