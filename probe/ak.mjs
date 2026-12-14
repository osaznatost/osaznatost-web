import { execSync } from "node:child_process"; import fs from "node:fs";
const u="https://aksakovo.bg/inc/service/service-download-file.php?identifier=25e30878-c05d-4fa8-ba3e-3994f1701f9e&date=20261211222731";
const r=await fetch(u,{headers:{"User-Agent":"osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"}}); const b=Buffer.from(await r.arrayBuffer());
console.log("S",r.status,r.headers.get("content-type"),r.headers.get("content-disposition"),b.length);
fs.writeFileSync("/tmp/f.bin",b); try{console.log(execSync("file /tmp/f.bin").toString()); const t=execSync("pdftotext -layout /tmp/f.bin - 2>/dev/null || true").toString(); console.log("T", t.length); for (const l of t.split("\n").filter(l=>/РЕШЕНИЕ|Решение|№/.test(l)).slice(0,30)) console.log("L",l.trim().slice(0,150));}catch(e){console.log(e.message)}
