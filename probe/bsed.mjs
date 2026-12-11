const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const fs = await import("node:fs"); const { execSync } = await import("node:child_process");
const B="https://rss.bse-sofia.bg/download/";
for (const d of ["trades15minDelay","bestOrders15minDelay"]) {
  const h = await (await fetch(B+d+"/?O=D",{headers:UA})).text();
  const rows=[...h.matchAll(/href="([^"]+\.7z)".*?<td align="right">([^<]+)<\/td><td align="right">\s*([^<]+)<\/td>/g)].map(m=>[m[1],m[2].trim(),m[3].trim()]);
  console.log("DIR",d,rows.length,"first",rows.at(-1),"last",rows[0]);
  const days={}; for(const r of rows){const k=r[0].match(/_(\d{8})/)[1]; days[k]=(days[k]||0)+1;} console.log("DAYS",JSON.stringify(days));
  const big = rows.filter(r=>/K$/.test(r[2])||+r[2]>100).slice(0,2);
  for (const [f] of [...big, rows.find(r=>r[0].includes("1600")||r[0].includes("1500"))].filter(Boolean)) {
    fs.writeFileSync("/tmp/"+f, Buffer.from(await (await fetch(B+d+"/"+f,{headers:UA})).arrayBuffer()));
    execSync(`cd /tmp && 7z x -y -o/tmp/x_${f} ${f} >/dev/null`);
    for (const g of fs.readdirSync("/tmp/x_"+f)) { const t=fs.readFileSync(`/tmp/x_${f}/${g}`,"utf8"); console.log("FILE",f,g,t.length); console.log(t.slice(0,1800)); }
  }
}
