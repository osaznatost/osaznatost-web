const U=process.env.SUPABASE_URL,K=process.env.SUPABASE_SECRET_KEY;const H={apikey:K,Authorization:`Bearer ${K}`,Prefer:"count=exact",Range:"0-0"};
const out=[];for(let i=75;i>=0;i--){const d=new Date(Date.now()-i*864e5).toISOString().slice(0,10);const n=new Date(Date.now()-(i-1)*864e5).toISOString().slice(0,10);
const r=await fetch(`${U}/rest/v1/proc_contracts?select=id&published_at=gte.${d}&published_at=lt.${n}`,{headers:H});out.push(d.slice(5)+":"+(r.headers.get("content-range")||"").split("/")[1]);}
console.log("D",out.join(" "));
