const key=(k,d)=>{const [y,m,dd]=d.split("-");return `Автоматично генерирани данни за ${k}, публикувани в ЦАИС ЕОП на ${dd}.${m}.${y}.json`;};
for (const d of ["2026-12-08","2026-12-09","2026-12-10","2026-12-11","2026-12-12","2026-12-13"]) for (const k of ["договори","анекси"]) {
  const u=`https://storage.eop.bg/open-data-${d}/${encodeURIComponent(key(k,d))}`; const r=await fetch(u); const t=await r.text(); console.log("F",d,k,r.status,t.length,t.slice(0,80).replace(/\s+/g," "));
}
for (const u of ["https://storage.eop.bg/","https://storage.eop.bg/open-data-2026-12-11/","https://storage.eop.bg/?prefix=open-data-2026-12-1","https://storage.eop.bg/?list-type=2&prefix=open-data-2026-12"]) { const r=await fetch(u); const t=await r.text(); console.log("L",u,r.status,t.length,t.slice(0,1500).replace(/\s+/g," ")); }
