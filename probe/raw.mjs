const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const { execSync } = await import("node:child_process"); const fs = await import("node:fs");
const save = async (u, f) => fs.writeFileSync(f, Buffer.from(await (await fetch(u, { headers: UA })).arrayBuffer()));
await save("https://download.bse-sofia.bg/Weekly_statistics/" + encodeURIComponent("Weekly statistics_30.11_04.12.2026_BG.xls"), "/tmp/w.xls");
await save("https://download.bse-sofia.bg/QuarterlyBulletin/bulletin_3Q_2026_BG.xls", "/tmp/q.xls");
execSync("pip install -q xlrd==2.0.1");
const py = `import xlrd
for f,sh in [('/tmp/w.xls',['Седмичен оборот','Пазарна капитализация']),('/tmp/q.xls',None)]:
  b=xlrd.open_workbook(f); names=[s.name for s in b.sheets()]; print('FILE',f,names)
  for n in (sh or names[:12]):
    s=b.sheet_by_name(n); print('SHEET',n,s.nrows,s.ncols)
    k=0
    for i in range(s.nrows):
      r=[str(c.value)[:16] for c in s.row(i)][:16]
      if sum(1 for x in r if x.strip())>=3: print('ROW',i,r); k+=1
      if k>=7: break`;
fs.writeFileSync("/tmp/p.py", py); console.log(execSync("python3 /tmp/p.py").toString());
