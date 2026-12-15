curl -s -m 90 -A "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" -H "Accept: application/json" "https://portal.registryagency.bg/CR/api/Deeds/203896409" > d.json
node -e '
const d=JSON.parse(require("fs").readFileSync("d.json"));
for(const s of d.sections)for(const sd of s.subDeeds)for(const g of sd.groups)for(const f of g.fields) if(!/^CR_F_(1|2|3|4|5|6)_L$/.test(f.nameCode)) console.log("F",f.nameCode,f.fieldEntryDate?.slice(0,10),f.htmlData.replace(/<[^>]+>/g," ").replace(/\s+/g," ").slice(0,300));
'
