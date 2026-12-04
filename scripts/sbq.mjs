const sel = "id,tender_name,contract_date,contract_value_eur,estimated_value_eur,buyer_eik,buyer_name,supplier_eiks,supplier_names,offers_count,procedure_type,cpv,is_framework,unp";
for (const q of [`proc_contracts?select=${sel}&offers_count=eq.1&order=contract_date.desc.nullslast&limit=3&offset=0`, `proc_contracts?select=id&order=contract_date.desc.nullslast&limit=3`, `proc_contracts?select=id&offers_count=eq.1&order=contract_value_eur.desc.nullslast&limit=3`]) {
  const t0 = Date.now(); const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${q}`, { headers: { apikey: process.env.SUPABASE_SECRET_KEY } });
  console.log(r.status, Date.now() - t0, (await r.text()).slice(0, 300));
}
