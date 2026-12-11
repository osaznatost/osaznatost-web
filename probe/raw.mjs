const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const { execSync } = await import("node:child_process"); const fs = await import("node:fs");
const save = async (u, f) => fs.writeFileSync(f, Buffer.from(await (await fetch(u, { headers: UA })).arrayBuffer()));
await save("https://download.bse-sofia.bg/Weekly_statistics/" + encodeURIComponent("Weekly statistics_30.11_04.12.2026_BG.xls"), "/tmp/w.xls");
await save("https://download.bse-sofia.bg/Weekly_statistics/" + encodeURIComponent("Weekly statistics_01.01_05.01.2024_BG.xls"), "/tmp/w0.xls");
execSync("pip install -q xlrd==2.0.1");
fs.writeFileSync("/tmp/p.py", `import xlrd
for f in ['/tmp/w.xls','/tmp/w0.xls']:
  b=xlrd.open_workbook(f); print('FILE',f,[s.name for s in b.sheets()])
  for n in ['Индекси','Седмичен оборот','Пазарна капитализация','Cover']:
    if n not in [s.name for s in b.sheets()]: continue
    s=b.sheet_by_name(n); print('SHEET',n,s.nrows,s.ncols)
    for i in range(s.nrows):
      r=[str(c.value)[:22] for c in s.row(i)][:12]
      if sum(1 for x in r if x.strip())>=2: print('ROW',i,r)
`); console.log(execSync("python3 /tmp/p.py").toString());
