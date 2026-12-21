// Докладите за второ гласуване (data/bills-src/r2/*.txt) → по параграфи: текстът на вносителя, предложенията на
// депутатите (кой, какво, позиция на комисията) и окончателната редакция на комисията. После всяко гласуване
// „… второ гласуване – параграф N – предложение от X“ се свързва с точното предложение.
// Изход: data/proposals/{billId}.json и data/proposals/votes.json ({ voteId: { bill, n, p } }).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const DIR = "data/bills-src/r2";
const OUT = "data/proposals";
mkdirSync(OUT, { recursive: true });
const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + " …" : s);

function parse(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const secs = [];
  let cur = null, prop = null, mode = "orig", redN = null, seenPar = false;
  const start = (n) => { cur = { n, orig: [], props: [], committee: null, redaction: [] }; secs.push(cur); prop = null; mode = "orig"; };
  for (const l of lines) {
    // нови закони (и бюджети): основният текст е по членове; след първия § (допълнителни/преходни разпоредби) — само параграфи
    let m = l.match(/^§\s*(\d+[а-я]?)\.\s/);
    if (m) seenPar = true;
    else if (!seenPar) { const a = l.match(/^Чл\.\s*(\d+[а-я]?)\.\s/); if (a) m = [a[0], "чл" + a[1]]; }
    let red = l.match(/Комисията (подкрепя по принцип[^.]*?и )?предлага (следната редакция|да се създад[еа] нов|да се създаде)[^§]*§\s*(\d+[а-я]?)/i);
    if (!red && !seenPar) { const r2 = l.match(/Комисията (подкрепя по принцип[^.]*?и )?предлага (следната редакция|да се създад[еа] нов|да се създаде)[^§]*?чл\.\s*(\d+[а-я]?)/i); if (r2) red = [r2[0], r2[1], r2[2], "чл" + r2[3]]; }
    if (red) { if (!cur || cur.n !== red[3]) start(red[3]); cur.committee = "редакция"; mode = "red"; redN = red[3]; prop = null; continue; }
    if (m && !(mode === "red" && m[1] === redN)) { if (!cur || mode !== "orig" || cur.n !== m[1]) start(m[1]); cur.orig.push(l); continue; }
    if (m && mode === "red") { cur.redaction.push(l); continue; }
    const pm = l.match(/^Предложение (?:от|на) (?:нар\.\s?пр\.|н\.\s?п\.|народн(?:ия|ите) представител(?:и)?)\s*(.+?)\s*:?\s*$/i);
    if (pm && cur) {
      const by = pm[1].replace(/,?\s*направено.*$/i, "").replace(/\s*\(№[^)]*\)/g, "").replace(/\s+и\s+гр\.\s?н\.\s?пр\.?/i, " и група н.п.").replace(/:$/, "").replace(/\s+и група народни представители/, " и група н.п.").trim();
      const no = pm[1].match(/№\s*[\d-]*?(\d{3})\s*\)/)?.[1];
      prop = { by, no, text: [], stance: null }; cur.props.push(prop); mode = "prop"; continue;
    }
    const st = l.match(/^Комисията (не подкрепя|подкрепя по принцип|подкрепя|оттегля)[^.]*предложението/i);
    if (st && prop) { prop.stance = /не подкрепя/i.test(st[1]) ? "не подкрепя" : /по принцип/i.test(st[1]) ? "подкрепя по принцип" : "подкрепя"; prop.note = l; prop = null; mode = "after"; continue; }
    const ok = l.match(/^Комисията подкрепя текста на вносителя за (?:§ ?|чл\. ?)(\d+[а-я]?)/i);
    if (ok && cur) { cur.committee = "вносител"; mode = "after"; prop = null; continue; }
    if (/^Комисията (предлага|не подкрепя текста)/i.test(l) && cur) { cur.committee ??= l; mode = "after"; continue; }
    if (mode === "prop" && prop) prop.text.push(l);
    else if (mode === "red" && cur) cur.redaction.push(l);
    else if (mode === "orig" && cur) cur.orig.push(l);
  }
  // един параграф може да се появи няколко пъти (текст на вносителя, предложения, редакция на комисията) — сливаме
  const merged = [];
  for (const s of secs) {
    const m = merged.find((x) => x.n === s.n);
    if (!m) { merged.push(s); continue; }
    if (!m.orig.length) m.orig = s.orig;
    m.props.push(...s.props);
    if (s.redaction.length) m.redaction = s.redaction;
    if (s.committee) m.committee = s.committee;
  }
  return merged.map((s) => ({ n: s.n, orig: clip(s.orig.join("\n"), 6000), committee: s.committee, redaction: clip(s.redaction.join("\n"), 6000),
    props: s.props.map((p) => ({ by: p.by, ...(p.no ? { no: p.no } : {}), text: clip(p.text.join("\n"), 4000), stance: p.stance })) }));
}

// Законите и гласуванията
const P = JSON.parse(readFileSync("data/parliament-ns52.json", "utf8"));
const key = (t) => t.toLowerCase().replace(/\s+/g, " ").replace(/законопроект за изменение и допълнение на|законопроект за изменение на|законопроект за допълнение на|общ законопроект за изменение и допълнение на|законопроект за|зид на|зи на|зд на|закон за/g, " ")
  .replace(/закона за|кодекса|кодекс/g, " ").replace(/[^а-я ]/g, " ").split(/\s+/).filter((w) => w.length > 3).map((w) => w.slice(0, 6)).join(" ");
const bills = {};
for (const f of readdirSync(DIR)) {
  const id = f.split("-")[0];
  const meta = JSON.parse(readFileSync(`data/bills-src/${id}.json`, "utf8"));
  const secs = parse(readFileSync(`${DIR}/${f}`, "utf8"));
  if (!secs.length) continue;
  // при няколко доклада за един законопроект — по-дългият (обикновено водещата комисия)
  if (bills[id] && bills[id].secs.length >= secs.length) continue;
  const stan = f.split("-")[1].replace(".txt", "");
  const rdate = (meta.reports ?? []).filter((r) => /второ/.test(r.stage ?? "")).map((r) => r.date).sort().pop() ?? meta.date;
  bills[id] = { id: Number(id), title: meta.title, url: meta.url, k: key(meta.title), rdate: String(rdate).slice(0, 10), stan, secs };
}
const votes = {};
const seenP = {};
P.votes.sort((a, b) => a.date.localeCompare(b.date) || a.item - b.item);
let linked = 0, tried = 0;
for (const v of P.votes) {
  const m = v.title.match(/^(.*?)\s+[-–]\s+второ гласуване\s+[-–]\s+(параграф|§|член)\s*(\d+[а-я]?)(?:\s*\(става (?:параграф|§|член)[^)]*\))?(?:\s+[-–]\s+(нов))?(?:\s*\(става (?:параграф|§|член)[^)]*\))?(?:\s+[-–]\s+предложение от (.+))?$/i);
  if (!m) continue;
  tried++;
  const k = key(m[1]);
  // същият закон може да е променян няколко пъти: взимаме законопроекта, чийто доклад е най-близо преди гласуването (до 60 дни)
  const near = (x) => x.rdate <= v.date && Date.parse(v.date) - Date.parse(x.rdate) < 60 * 864e5;
  const cand = Object.values(bills).filter((x) => (x.k === k || x.k.startsWith(k) || k.startsWith(x.k)) && near(x)).sort((a, b) => b.rdate.localeCompare(a.rdate));
  const b = cand[0];
  if (!b) continue;
  const n = (/член/i.test(m[2]) ? "чл" : "") + m[3];
  const s = b.secs.find((x) => x.n === n);
  if (!s) continue;
  let pi = -1;
  if (m[5]) {
    const nos = [...m[5].matchAll(/(?:№|\.\.\.|-\s*)\s*(\d{3})\b/g)].map((x) => x[1]);
    const sur = m[5].replace(/\s*\(№.*$/, "").replace(/\s+(?:и група|за редакция|т\.|ал\.).*$/i, "").trim().split(/\s+/).pop().toLowerCase();
    const byNo = nos.length ? s.props.findIndex((p) => p.no && nos.includes(p.no)) : -1;
    // едно и също лице може да има няколко предложения по един параграф: гласуват се поред
    const ck = `${b.id}|${s.n}|${sur}`;
    const nth = (seenP[ck] = (seenP[ck] ?? -1) + 1);
    const idx = s.props.map((p, i) => (p.by.toLowerCase().includes(sur) ? i : -1)).filter((i) => i >= 0);
    pi = byNo >= 0 ? byNo : (idx[Math.min(nth, idx.length - 1)] ?? -1);
  }
  votes[v.id] = { bill: b.id, n: s.n, p: pi };
  linked++;
}
for (const b of Object.values(bills)) { delete b.k; writeFileSync(`${OUT}/${b.id}.json`, JSON.stringify(b)); }
writeFileSync(`${OUT}/votes.json`, JSON.stringify(votes));
const props = Object.values(bills).reduce((a, b) => a + b.secs.reduce((x, s) => x + s.props.length, 0), 0);
console.log(`Доклади: ${Object.keys(bills).length}; параграфи: ${Object.values(bills).reduce((a, b) => a + b.secs.length, 0)}; предложения: ${props}; гласувания по параграф: ${tried}, свързани: ${linked}; с намерено предложение: ${Object.values(votes).filter((x) => x.p >= 0).length}`);
