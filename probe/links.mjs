const UA={"User-Agent":"osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"};
const [u,re]=process.argv.slice(2); const r=await fetch(u,{headers:UA}); const h=await r.text();
const L=[...h.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>[m[1],m[2].replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim()]).filter(([a,t])=>new RegExp(re,"i").test(a+" "+t));
console.log("URL",u,r.status,h.length,L.length); for(const l of L.slice(0,60)) console.log("  ",l[0].slice(0,170),"|",l[1].slice(0,100));
