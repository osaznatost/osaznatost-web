const U=process.env.SUPABASE_URL,K=process.env.SUPABASE_KEY||process.env.SUPABASE_SECRET_KEY;const H={apikey:K,Authorization:`Bearer ${K}`};
for (const p of ["proc_buyers?select=eik&limit=1","proc_contracts?select=id&supplier_eiks=cs.{103267194}&limit=5","proc_contracts?supplier_eiks=cs.{103267194}&order=contract_date.desc&limit=200","proc_annexes?supplier_eiks=cs.{103267194}&limit=50"]) {
 const t=Date.now(); try{const r=await fetch(`${U}/rest/v1/${p}`,{headers:H}); const b=await r.text(); console.log("Q",p,r.status,Date.now()-t,"ms",b.length,b.slice(0,150));}catch(e){console.log("Q",p,"ERR",e.message,Date.now()-t)}
}
