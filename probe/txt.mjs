const UA={"User-Agent":"osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"};
const u=process.argv[2]; const r=await fetch(u,{headers:UA}); const h=await r.text();
const L=[...h.matchAll(/href="([^"]+\.(?:pdf|docx?|odt))"/gi)].map(m=>m[1]); console.log("URL",u,r.status,"files",L.length); for(const l of L.slice(0,10)) console.log("  F",l);
const t=h.replace(/<script[\s\S]*?<\/script>/g,"").replace(/<style[\s\S]*?<\/style>/g,"").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ");
const i=t.search(/РЕШЕНИЕ|Решение №/); console.log("T",t.slice(Math.max(0,i-200),i+1500));
