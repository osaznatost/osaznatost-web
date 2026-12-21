// „Казал срещу гласувал“ и „Промяна на позицията“ (52-рото Народно събрание).
// 1) От стенограмите (parliament.bg, pl-sten/{id}) взимаме изреченията, в които депутат заявява как ще гласува
//    („ще подкрепим“, „няма да подкрепим“, „ще гласуваме против“, „ще се въздържим“), заедно с темата, обявена
//    от председателя преди това (законопроект/проект на решение). Сурово: data/stances.json (само тези изречения).
// 2) Свързваме всяко заявление с поименното гласуване в същия ден по същата тема (data/parliament-ns52.json)
//    и записваме как е гласувал самият говорещ. Изход: data/say-vote.json.
// Правило, не изкуствен интелект. Несъответствието е повод за въпрос, не доказателство: изказването може да е за
// групата („ние“), за друго четене или за конкретно предложение; затова пазим цитата и връзката към стенограмата.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const H = { Origin: "https://www.parliament.bg", Referer: "https://www.parliament.bg/bg/plenaryst", Accept: "application/json", "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const FILE = "data/stances.json";
const START = Number(process.env.START ?? 11100);
const S = existsSync(FILE) && !process.env.REBUILD ? JSON.parse(readFileSync(FILE, "utf8")) : { last: START - 1, items: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(u) {
  for (let a = 0; a < 3; a++) {
    try { const r = await fetch(`https://www.parliament.bg/api/v1/${u}`, { headers: H, signal: AbortSignal.timeout(30000) }); const t = await r.text(); return t.startsWith("<") || !t ? null : JSON.parse(t); }
    catch { await sleep(1500 * (a + 1)); }
  }
  return null;
}
const strip = (h) => String(h ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n");
const cap = (w) => w[0] + w.slice(1).toLowerCase();

// Всички реплики поред (и тези на председателя — от тях взимаме темата).
function turns(text) {
  const out = [];
  const re = /(?:^|\n)\s*((?:ПРЕДСЕДАТЕЛ|ЗАМЕСТНИК-ПРЕДСЕДАТЕЛ|ДОКЛАДЧИК|МИНИСТЪР|ЗАМЕСТНИК-МИНИСТЪР)?[ А-Я\-]{0,40}?[А-Я][А-Я\-]+(?: [А-Я][А-Я\-]+){1,3})(?: \(([^)\n]{2,40})\))?: ([\s\S]*?)(?=\n\s*(?:[ А-Я\-]{0,40}?)[А-Я][А-Я\-]+(?: [А-Я][А-Я\-]+){1,3}(?: \([^)\n]{2,40}\))?: |$)/g;
  for (const m of text.matchAll(re)) {
    const label = m[1].trim();
    const chair = /^(ПРЕДСЕДАТЕЛ|ЗАМЕСТНИК-ПРЕДСЕДАТЕЛ)/.test(label);
    const role = /^(ДОКЛАДЧИК|МИНИСТЪР|ЗАМЕСТНИК-МИНИСТЪР)/.test(label);
    const name = label.split(" ").filter((w) => !/^(ПРЕДСЕДАТЕЛ|ЗАМЕСТНИК-ПРЕДСЕДАТЕЛ|ДОКЛАДЧИК|МИНИСТЪР|ЗАМЕСТНИК-МИНИСТЪР)$/.test(w)).slice(-2).map(cap).join(" ");
    out.push({ chair, role, who: name, group: m[2] ?? null, text: m[3] });
  }
  return out;
}

const TOPIC = /((?:законопроект|проект(?:ът)? на решение|проект за решение|проект на закон|проект на декларация|решение за|ратификация на|доклад(?:а)? (?:на|за))[^.;\n]{12,240})/gi;
const NEG = /((?<![а-я])няма да (го |я |ги )?подкреп(им|я)(?![а-я])|(?<![а-я])не (го |я |ги )?подкрепя(ме|м)(?![а-я])|(?<![а-я])не можем да (го |я |ги )?подкрепим|(?<![а-я])не ще подкрепим)/i;
const W = "(?![а-я])";
const ST = [
  ["против", /((?<![а-я])ще гласува(ме|м) против|(?<![а-я])гласува(ме|м) против|(?<![а-я])ще бъдем против|(?<![а-я])ще гласува(ме|м) „?не“?|(?<![а-я])няма да (го |я |ги )?подкреп(им|я)(?![а-я])|(?<![а-я])не (го |я |ги )?подкрепяме|(?<![а-я])не можем да (го |я |ги )?подкрепим)/i],
  ["въздържал", /((?<![а-я])ще се въздърж(им|а)|(?<![а-я])въздържаме се)/i],
  ["за", /((?<![а-я])ще (го |я |ги )?подкреп(им|я)(?![а-я])|(?<![а-я])ще гласува(ме|м) „?за“?|(?<![а-я])подкрепяме (този|законопроекта|предложението|проекта|решението|доклада))/i],
];
// Условни и бъдещи изречения не са заявление за текущото гласуване.
const SKIP = /(нито|които|която|което|частта|отделни|някои|точки(те)?|раздел|предложени|чл\.|член|параграф|текст(а|ът|ове)|частта|поправк|(?<![а-я])ще подкрепят|(?<![а-я])ако(?![а-я])|при условие|само ако|стига да|между първо и второ|на второ четене ще|на второ гласуване ще|в бъдеще|следващ(ия|ата) път|бихме подкрепили|бих подкрепил|бихме гласували)/i;

let miss = 0, n = 0;
for (let id = S.last + 1; miss < 25; id++) {
  const j = await api(`pl-sten/${id}`);
  if (!j?.Pl_Sten_body) { miss++; continue; }
  miss = 0; S.last = id;
  const date = String(j.Pl_Sten_date ?? Object.entries(j).find(([k, v]) => /date/i.test(k) && /^\d{4}-\d\d-\d\d/.test(String(v)))?.[1] ?? "").slice(0, 10);
  const url = `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}`;
  let topic = null;
  for (const t of turns(strip(j.Pl_Sten_body))) {
    const flat = t.text.replace(/\s+/g, " ");
    if (t.chair) { const m = [...flat.matchAll(TOPIC)]; if (m.length) topic = m[m.length - 1][1].trim(); continue; }
    if (t.role || !topic) continue;
    for (const sent of flat.split(/(?<=[.!?])\s+(?=[А-Я„])/)) {
      if (sent.length < 25 || sent.length > 500 || SKIP.test(sent)) continue;
      let stance = null;
      if (NEG.test(sent)) stance = "против";
      else for (const [s, re] of ST) if (re.test(sent)) { stance = s; break; }
      if (!stance) continue;
      S.items.push({ id: `${id}-${S.items.length}`, steno: id, date, who: t.who, group: t.group, stance, text: sent.trim(), topic, url });
      n++;
      break; // едно заявление на реплика
    }
  }
  await sleep(300);
}
const seen = new Set();
S.items = S.items.filter((c) => { const k = c.who + c.text; return !seen.has(k) && seen.add(k); });
writeFileSync(FILE, JSON.stringify(S));
console.log(`Стенограми до № ${S.last}; нови заявления: ${n}; общо ${S.items.length}`);

// ---- свързване с гласуванията ----
const P = JSON.parse(readFileSync("data/parliament-ns52.json", "utf8"));
const STOP = new Set("законопроект закона закон изменение допълнение проект решение решението гласуване първо второ окончателно параграф параграфи членове член доклад относно приемане приема република българия народно събрание група народни представители внесен министерски съвет".split(" "));
const words = (s) => new Set(String(s).toLowerCase().replace(/[^а-яa-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 5 && !STOP.has(w)).map((w) => w.slice(0, 7)));
const score = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let c = 0; for (const w of A) if (B.has(w)) c++; return c / Math.min(A.size, B.size); };
const norm = (s) => s.toLowerCase().replace(/ё/g, "е").trim();
const mpIdx = (who, group) => {
  const [f, l] = norm(who).split(" ");
  const c = P.mps.map((m, i) => ({ m, i })).filter(({ m }) => { const p = norm(m.name).split(/\s+/); return p[0] === f && p[p.length - 1] === l; });
  if (c.length <= 1) return c[0]?.i ?? -1;
  const g = c.find(({ m }) => group && norm(m.party).startsWith(norm(group).slice(0, 3)));
  return (g ?? c[0]).i;
};
const VOTE = { y: "за", n: "против", a: "въздържал", x: "отсъства" };
const byDate = {};
for (const v of P.votes) (byDate[v.date] ??= []).push(v);
const out = [];
for (const it of S.items) {
  if (it.date < "2026-04-30") continue; // поименните гласувания на 52-рото НС
  const i = mpIdx(it.who, it.group);
  if (i < 0) continue;
  // гласуване по същата тема в същия ден (или до 2 дни след това, ако гласуването е отложено)
  const days = [0, 1, 2].map((d) => new Date(Date.parse(it.date) + d * 864e5).toISOString().slice(0, 10));
  let best = null;
  for (const d of days) for (const v of byDate[d] ?? []) {
    if (/процедур|програма за работата|отлагане|прекратяване на разискванията|предложение от/i.test(v.title)) continue;
    // На второ четене се гласува по параграфи: изказването рядко може да се свърже с точния параграф — не ги ползваме.
    if (/параграф|§|член|наименование|предложение|редакция|прегласуване|второ гласуване|заключителни|преходни/i.test(v.title)) continue;
    const s = score(it.topic, v.title);
    if (s >= 0.6 && (!best || s > best.s || (s === best.s && v.date < best.v.date))) best = { s, v };
    if (best && d !== it.date) break;
  }
  if (!best) continue;
  const code = best.v.v[i];
  if (!code || code === "-") continue;
  const vote = VOTE[code] ?? "отсъства";
  // „различно“ само при за ↔ против; въздържал срещу заявено „за“/„против“ е „частично“.
  const match = vote === "отсъства" ? "отсъства" : vote === it.stance ? "съвпада" : vote === "въздържал" || it.stance === "въздържал" ? "частично" : "различно";
  out.push({ ...it, mp: P.mps[i].id, name: P.mps[i].name, party: P.mps[i].party, vote, voteId: best.v.id, voteTitle: best.v.title, voteDate: best.v.date, match, conf: Math.round(best.s * 100) / 100 });
}
// Промяна на позицията: един и същ депутат, една и съща тема (законопроект), различни заявления или гласове в различни дни.
const shift = [];
const byKey = {};
for (const o of out) (byKey[o.mp + "|" + [...words(o.topic)].sort().slice(0, 6).join(" ")] ??= []).push(o);
for (const list of Object.values(byKey)) {
  const ds = [...new Set(list.map((o) => o.date))];
  if (ds.length < 2) continue;
  const st = new Set(list.map((o) => o.stance).filter((s) => s !== "въздържал"));
  if (st.size > 1) shift.push({ mp: list[0].mp, name: list[0].name, party: list[0].party, topic: list[0].topic, items: list.sort((a, b) => a.date.localeCompare(b.date)).map(({ date, stance, text, url, vote }) => ({ date, stance, text, url, vote })) });
}
// Промяна на гласа между първо и второ гласуване на един и същ закон (цялото гласуване, не по параграфи).
const base = (t) => t.replace(/\s+[-–]\s+(първо|второ) гласуване.*$/i, "").trim().toLowerCase();
const first = {}, second = {};
for (const v of P.votes) {
  if (/[-–]\s*първо гласуване\s*$/i.test(v.title)) first[base(v.title)] = v;
  else if (/[-–]\s*второ гласуване\s*$/i.test(v.title)) second[base(v.title)] = v;
}
const flips = [];
for (const [k, b] of Object.entries(second)) {
  const a = first[k];
  if (!a || a.date > b.date || (a.date === b.date && a.item >= b.item)) continue;
  const ch = [];
  P.mps.forEach((m, i) => { const x = a.v[i], y = b.v[i]; if ((x === "y" && y === "n") || (x === "n" && y === "y")) ch.push({ mp: m.id, name: m.name, party: m.party, from: VOTE[x], to: VOTE[y] }); });
  if (ch.length) flips.push({ law: a.title.replace(/\s+[-–]\s+първо гласуване\s*$/i, ""), first: { id: a.id, date: a.date }, second: { id: b.id, date: b.date }, mps: ch });
}
console.log("Закони с променен глас между 1-во и 2-ро гласуване:", flips.length, "депутати:", flips.reduce((s, f) => s + f.mps.length, 0));
writeFileSync("data/say-vote.json", JSON.stringify({ updatedAt: new Date().toISOString().slice(0, 10), total: out.length, diff: out.filter((o) => o.match === "различно").length, items: out, shift, flips }));
console.log(`Свързани с гласуване: ${out.length}; различно: ${out.filter((o) => o.match === "различно").length}; отсъства: ${out.filter((o) => o.match === "отсъства").length}; промени на позицията: ${shift.length}`);
for (const o of out.filter((o) => o.match === "различно").slice(0, 12)) console.log("РАЗЛИЧНО", o.date, o.name, "каза", o.stance, "гласува", o.vote, "|", o.conf, "|", o.topic.slice(0, 70), "|", o.voteTitle.slice(0, 70), "|", o.text);
for (const o of out.filter((o) => o.match === "съвпада").slice(0, 5)) console.log("СЪВПАДА", o.date, o.name, o.stance, "|", o.topic.slice(0, 60), "|", o.voteTitle.slice(0, 60));
