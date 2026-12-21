// Проверка на обясненията на прост език (content/vote-plain.json), писани с помощта на AI.
// Всяко число и всеки депутат с партия в обяснението трябва да се намира в източниците:
// заглавието на гласуването, доклада на комисията за второ гласуване (всички параграфи, предложения и текстове
// на законопроекта) и списъка на депутатите. Числата се приемат и закръглени (до 1,5%), превърнати от хил. €
// в млн./млрд. € или от лв. в € по курса 1,95583. Изход: data/vote-plain-check.json.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";

const P = JSON.parse(readFileSync("data/parliament-ns52.json", "utf8"));
const V = Object.fromEntries(P.votes.map((v) => [v.id, v]));
const PLAIN = JSON.parse(readFileSync("content/vote-plain.json", "utf8"));
const LINK = JSON.parse(readFileSync("data/proposals/votes.json", "utf8"));
const RATE = 1.95583;

const nums = (t) => [...String(t).matchAll(/\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(/[ \u00a0]/g, "").replace(",", "."))).filter(Number.isFinite);

// източниците на числа по законопроект (целият доклад) — кеширани
const billNums = {};
function sourceNums(billId) {
  if (billNums[billId]) return billNums[billId];
  const set = new Set();
  const add = (t) => nums(t).forEach((n) => set.add(n));
  if (existsSync(`data/proposals/${billId}.json`)) {
    const b = JSON.parse(readFileSync(`data/proposals/${billId}.json`, "utf8"));
    add(b.title);
    for (const s of b.secs) { add(s.orig); add(s.redaction); s.props.forEach((p) => add(p.text)); }
  }
  for (const f of existsSync("data/bills-src/r2") ? readdirSync("data/bills-src/r2") : []) if (f.startsWith(billId + "-")) add(readFileSync(`data/bills-src/r2/${f}`, "utf8"));
  return (billNums[billId] = [...set]);
}
// законопроектът по деня и заглавието, когато гласуването не е свързано с параграф
const byDayLaw = {};
const lawKey = (t) => t.split(/\s[-–]\s*второ гласуване/)[0].trim();
for (const [vid, l] of Object.entries(LINK)) { const v = V[vid]; if (!v) continue; byDayLaw[v.date + "|" + lawKey(v.title)] = l.bill; byDayLaw[lawKey(v.title)] ??= l.bill; }

// число от обяснението (със знаците след запетаята, както е написано) срещу числата в източника:
// пряко, закръглено; от хил. € към млн./млрд. €; между лв. и € по курса.
const near = (n, dec, list) => {
  const tol = 0.5 * 10 ** -dec + 1e-9;
  return list.some((s) => {
    if (!s) return false;
    for (const sc of [1, 1e3, 1e6]) {
      const x = s / sc;
      if (Math.abs(x - n) <= tol) return true;
      if (Math.abs(x / RATE - n) <= tol * 2 || Math.abs(x * RATE - n) <= tol * 2) return true;
    }
    return false;
  });
};
const PARTY = { "ГЕРБ - СДС": "ГЕРБ–СДС", "ВЪЗРАЖДАНЕ": "Възраждане" };
function partyOf(name) {
  const [f, ...r] = name.split(" "); const l = r.at(-1);
  const ps = new Set(P.mps.filter((m) => m.name.startsWith(f + " ") && (m.name.endsWith(" " + l) || m.name.includes(" " + l + "-") || m.name.includes("-" + l))).map((m) => PARTY[m.party] ?? m.party));
  return ps;
}

// общото въведение (контекстът на закона) — еднакво за всички гласувания по един законопроект
function lcp(a, b) { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }
const billOf = (vid, v) => LINK[vid]?.bill ?? byDayLaw[v.date + "|" + lawKey(v.title)] ?? byDayLaw[lawKey(v.title)];
const ctxOf = {};
for (const [vid, e] of Object.entries(PLAIN)) { const v = V[vid]; if (!v) continue; const b = billOf(vid, v) ?? lawKey(v.title); ctxOf[b] = ctxOf[b] === undefined ? e.what : lcp(ctxOf[b], e.what); }
for (const b in ctxOf) { const i = ctxOf[b].lastIndexOf(". "); ctxOf[b] = i > 0 ? ctxOf[b].slice(0, i + 1) : ""; }
// числата само от параграфа, по който се гласува (текстът на вносителя, на комисията и предложенията)
function localNums(vid) {
  const l = LINK[vid]; if (!l || !existsSync(`data/proposals/${l.bill}.json`)) return null;
  const b = JSON.parse(readFileSync(`data/proposals/${l.bill}.json`, "utf8"));
  const sec = b.secs.find((x) => x.n === l.n); if (!sec) return null;
  return [sec.orig, sec.redaction, ...sec.props.map((p) => p.text)].flatMap(nums);
}
const out = {};
let ok = 0, bad = 0;
const ctxPrefix = {};
for (const [vid, e] of Object.entries(PLAIN)) {
  const v = V[vid];
  if (!v) continue;
  const billId = billOf(vid, v);
  const whole = [...nums(v.title), ...Object.values(v.tally ?? {}).filter(Number.isFinite), ...(billId ? sourceNums(billId) : [])];
  const ctx = ctxOf[billId ?? lawKey(v.title)] ?? "";
  const loc = localNums(vid);
  const pairs = [[ctx, whole], [[e.what.slice(ctx.length), e.ifPassed, e.ifRejected, e.who].filter(Boolean).join(" "), loc ? [...loc, ...nums(v.title)] : whole]];
  const miss = [];
  for (const [text, src] of pairs) {
  const toks = [...new Set([...text.matchAll(/\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g)].map((m) => m[0]))];
  for (const tk of toks) {
    const n = Number(tk.replace(/[ \u00a0]/g, "").replace(",", ".")), dec = (tk.split(/[.,]/)[1] ?? "").length;
    if (n <= 31 && Number.isInteger(n)) continue; // дни, брой деца, номера на алинеи
    if (n >= 1990 && n <= 2035 && Number.isInteger(n)) continue; // години
    if (/^\d{1,2}\.\d{1,2}$/.test(tk) || tk === "1,95583") continue; // дати (21.05) и курсът на еврото
    if (!near(n, dec, src) && !near(n, dec, whole)) miss.push(tk);
  }
  }
  for (const m of [e.what, e.ifPassed, e.ifRejected].join(" ").matchAll(/([А-Я][а-я]+ [А-Я][а-я-]+)(?: и група)?\s*\((ГЕРБ–СДС|Възраждане|ПБ|ДБ|ПП|ДПС|МЕЧ|Величие|БСП|ИТН)\)/g)) {
    const ps = partyOf(m[1]);
    if (ps.size === 1 && !ps.has(m[2])) miss.push(`${m[1]} (${m[2]}) — в списъка: ${[...ps][0]}`);
  }
  out[vid] = miss.length ? { ok: false, local: Boolean(loc), unverified: [...new Set(miss)].slice(0, 8) } : { ok: true, local: Boolean(loc) };
  miss.length ? bad++ : ok++;
}
writeFileSync("data/vote-plain-check.json", JSON.stringify(out));
console.log(`Проверени обяснения: ${ok + bad}; всички числа и партии се намират в източниците: ${ok}; за преглед: ${bad}`);
