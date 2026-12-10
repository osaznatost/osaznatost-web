const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const ls = async (u) => { const b = Buffer.from(await (await fetch(u, { headers: UA })).arrayBuffer()); return [...new TextDecoder("windows-1251").decode(b).matchAll(/href="([^"?][^"]*)"/g)].map(m => m[1]); };
const q = await ls("https://download.bse-sofia.bg/finance/2026/3%20-%2030.09.2026/"); console.log("FIN", q.length, JSON.stringify(q.slice(0, 15).map(decodeURIComponent)));
if (q[1]) { const sub = await ls("https://download.bse-sofia.bg/finance/2026/3%20-%2030.09.2026/" + q[1]); console.log("SUB", decodeURIComponent(q[1]), JSON.stringify(sub.slice(0, 15).map(decodeURIComponent))); }
const w = (await ls("https://download.bse-sofia.bg/Weekly_statistics/")).filter(x => /BG\.xls/.test(decodeURIComponent(x)));
const last = w.map(decodeURIComponent).filter(x=>/2026/.test(x)).sort((a,b)=>{const d=s=>{const m=s.match(/(\d\d)\.(\d\d)\.(\d{4})_BG/);return m[3]+m[2]+m[1]};return d(b).localeCompare(d(a))})[0];
console.log("WEEK", last, w.length);
const buf = Buffer.from(await (await fetch("https://download.bse-sofia.bg/Weekly_statistics/" + encodeURIComponent(last), { headers: UA })).arrayBuffer());
const { execSync } = await import("node:child_process"); (await import("node:fs")).writeFileSync("/tmp/w.xls", buf);
console.log("XLS", execSync("pip install -q xlrd==2.0.1 2>/dev/null; python3 -c \"import xlrd;b=xlrd.open_workbook('/tmp/w.xls');print([s.name for s in b.sheets()]);s=b.sheet_by_index(0);[print('ROW',i,[str(c.value)[:18] for c in s.row(i)][:14]) for i in range(min(s.nrows,22))]\"").toString());
