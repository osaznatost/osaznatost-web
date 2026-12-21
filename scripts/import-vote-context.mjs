// Какво точно е гласувано — от стенограмата на заседанието, без AI.
// Всяко гласуване в стенограмата завършва с „Гласували N народни представители: за A, против B, въздържали се C.“
// Намираме реда с точно същите числа като в поименното гласуване и взимаме думите на председателя преди него —
// там се чете какво се подлага на гласуване (напр. какво предложение за програмата е внесено и от кого).
// Изход: data/vote-context.json { voteId: { said, url } } — само дословни цитати от стенограмата.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";

const P = JSON.parse(readFileSync("data/parliament-ns52.json", "utf8"));
const FILE = "data/vote-context.json";
const OUT = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const CACHE = process.env.STENO_CACHE ?? ".cache/steno";
mkdirSync(CACHE, { recursive: true });
const H = { Origin: "https://www.parliament.bg", Referer: "https://www.parliament.bg/bg/plenaryst", Accept: "application/json", "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function sten(id) {
  const f = `${CACHE}/${id}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(`https://www.parliament.bg/api/v1/pl-sten/${id}`, { headers: H, signal: AbortSignal.timeout(30000) });
      const t = await r.text();
      if (t.startsWith("<") || !t.includes("Pl_Sten_body")) return null;
      const j = JSON.parse(t);
      if (String(j.Pl_Sten_body).length > 20000) writeFileSync(f, t);
      return j;
    } catch { await sleep(1500 * (a + 1)); }
  }
  return null;
}
const strip = (h) => String(h ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").replace(/против и въздържал[и]? се няма/g, "против няма, въздържали се няма").replace(/въздържал[и]? са\s/g, "въздържали се ");

const seqMap = (day, res) => {
  const nn = (x) => (x === "няма" ? 0 : +x);
  const dayV = P.votes.filter((v) => v.date === day).sort((a, b) => +a.id.split("-").at(-1) - +b.id.split("-").at(-1));
  const seq = {}; let jj = 0;
  let miss = 0;
  for (const v of dayV) { const t = v.tally; let k = jj; while (k < res.length && !(nn(res[k][2]) === t.yes && nn(res[k][3]) === t.no && nn(res[k][4]) === t.abstain)) k++; if (k >= res.length) { miss++; continue; } seq[v.id] = res[k]; jj = k + 1; }
  return miss > Math.max(2, dayV.length * 0.05) ? {} : seq;
};
const SEQ = {};

// дати на заседанията → номер на стенограмата
const FROM = Number(process.env.FROM ?? 11100), TO = Number(process.env.TO ?? 11260);
const want = new Set(P.votes.filter((v) => /Програма за работата/i.test(v.title) && /предложение от|процедура от/i.test(v.title)).map((v) => v.date));
let n = 0, miss = 0; const stat = {};
for (let id = FROM; id <= TO; id++) {
  const j = await sten(id);
  if (!j) { if (++miss > 30) break; continue; }
  miss = 0;
  const body = String(j.Pl_Sten_body ?? "");
  if (body.length < 20000) continue;
  const text = strip(body);
  // дата: от стенограмата или от заглавието „… заседание … ДД месец ГГГГ“
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const votes = P.votes.filter((v) => want.has(v.date) && v.date === day);
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+),\s*против\s+(\d+),\s*въздържал[и]?\s+се\s+(\d+)/gi)];
  for (const v of votes) {
    if (OUT[v.id] || !/Програма за работата/i.test(v.title) || !/предложение от/i.test(v.title) || /прегласуване/i.test(v.title)) continue;
    const t = v.tally;
    const hits = res.filter((m) => +m[2] === t.yes && +m[3] === t.no && +m[4] === t.abstain);
    stat[hits.length > 1 ? 'many' : hits.length] = (stat[hits.length > 1 ? 'many' : hits.length] ?? 0) + 1;
    if (hits.length !== 1) continue;
    const m = hits[0];
    const surname = (v.title.match(/предложение от ([^-–]+)/)?.[1] ?? "").trim().split(/\s+и\s+|,\s*/)[0].split(/\s+/).at(-1) ?? "";
    const stem = surname.slice(0, Math.max(4, surname.length - 2));
    const idx = res.indexOf(m);
    let said = "", revote = false;
    // търсим описанието на предложението в текста преди резултата (до 3 гласувания назад — при прегласуване)
    for (let back = 0; back < 3 && !said; back++) {
      const end = res[idx - back], start = res[idx - back - 1];
      if (!end) break;
      const win = text.slice(start ? start.index + start[0].length : Math.max(0, end.index - 8000), end.index);
      if (back === 0 && /прегласуване/i.test(win)) revote = true;
      const chair = [...win.matchAll(/ПРЕДСЕДАТЕЛ [А-Я]+ [А-Я]+:\s*([\s\S]*?)(?=\n[А-Я]{2,}[А-Я -]*(?:\([^)\n]*\))?:|$)/g)].map((x) => x[1].replace(/\s+/g, " ").trim());
      // в началото на прозореца председателят продължава след обявения резултат, без да е посочен отново
      const lead = win.split(/\n[А-Я]{2,}[А-Я -]*(?:\([^)\n]*\))?:/)[0];
      chair.unshift(lead.replace(/\s+/g, " ").trim());
      const sents = chair.join(" ").split(/(?<=[.!?])\s+(?=[А-Я„])/);
      const KW = /(предлож|внесено|постъпило|предлага)/i;
      let k = sents.findIndex((x, i) => x.includes(stem) && (KW.test(x) || KW.test(sents[i - 1] ?? "")) && !/прегласуване/i.test(x));
      if (k < 0) continue;
      if (!KW.test(sents[k]) || /^(То е|Тя е|Те са)/.test(sents[k])) k = Math.max(0, k - 1);
      said = sents[k];
      for (let i = k + 1; i < sents.length && !/(допустимо|подлагам|Подлагам|^Моля|^Гласували|^Режим)/.test(sents[i]); i++) said += " " + sents[i];
      said = said.slice(0, 800);
    }
    if (!said) { if (process.env.DEBUG) console.log('НЯМА', v.id, v.title.slice(60, 160)); continue; }
    OUT[v.id] = { said, ...(revote ? { revote: true } : {}), url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// самата програма за седмицата: точките, както ги чете председателят преди гласуването
for (let id = FROM; id <= TO; id++) {
  const f = `${CACHE}/${id}.json`;
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const text = strip(j.Pl_Sten_body);
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържали\s+се\s+(\d+|няма)/gi)];
  const nn = (x) => (x === "няма" ? 0 : +x);
  for (const v of P.votes) {
    if (v.date !== day || OUT[v.id] || !/^Програма за работата/i.test(v.title) || /предложение|процедура|прегласуване/i.test(v.title)) continue;
    const t = v.tally;
    const hits = res.filter((m) => nn(m[2]) === t.yes && nn(m[3]) === t.no && nn(m[4]) === t.abstain);
    if (hits.length !== 1) continue;
    const k = res.indexOf(hits[0]);
    const win = text.slice(k > 0 ? res[k - 1].index : 0, hits[0].index);
    const pts = [...win.matchAll(/(?:^|\n)\s*(\d{1,2})\.\s+([^\n]{10,600})/g)].map((m) => [+m[1], m[2].split(/(?<=[.!?])\s+(?=[А-Я])/)[0].split(/\.\s*Внесен|,\s*(?:с|като)\s+вносител|\s+[–-]\s+вносител|\.\s*Вносител/)[0].replace(/\s+/g, " ").replace(/\.$/, "").trim().slice(0, 220)]);
    // само последователна номерация от 1 нататък
    const seq = []; for (const [n, x] of pts) { if (n === seq.length + 1) seq.push(x); }
    if (seq.length < 2) continue;
    OUT[v.id] = { points: seq, url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// решения на парламента: текстът след „Р Е Ш И:“, както е прочетен преди гласуването
for (let id = FROM; id <= TO; id++) {
  const f = `${CACHE}/${id}.json`;
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const text = strip(j.Pl_Sten_body);
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържали\s+се\s+(\d+|няма)/gi)];
  const nn = (x) => (x === "няма" ? 0 : +x);
  for (const v of P.votes) {
    if (v.date !== day || OUT[v.id] || !/^(Решение|Проект за решение|Декларация)/i.test(v.title) || /предложение|процедура|прегласуване/i.test(v.title)) continue;
    const t = v.tally;
    const hits = res.filter((m) => nn(m[2]) === t.yes && nn(m[3]) === t.no && nn(m[4]) === t.abstain);
    if (hits.length !== 1) continue;
    const k = res.indexOf(hits[0]);
    const win = text.slice(k > 0 ? res[k - 1].index : Math.max(0, hits[0].index - 30000), hits[0].index);
    const all = [...win.matchAll(/Р\s*Е\s*Ш\s*И\s*:/g)];
    if (!all.length) continue;
    const i = all.at(-1).index;
    let dec = win.slice(i).replace(/^Р\s*Е\s*Ш\s*И\s*:\s*/, "").replace(/\s+/g, " ").trim();
    dec = dec.split(/(?:Решението е прието|Уважаеми колеги|Моля,? (?:за )?режим|Моля, гласувайте|Подлагам|ПРЕДСЕДАТЕЛ|Благодаря|Гласувал)/)[0].trim().replace(/[“”"]+$/, "").trim();
    if (dec.length < 30) continue;
    // проверка: в текста трябва да има думи от заглавието на гласуването (иначе е друго решение)
    const STOP = /^(решение|избиране|избор|приемане|народното|събрание|република|българия|комисия|комисията|относно|състав|ръководство|членове|постоянна|делегация)$/i;
    const words = [...new Set(v.title.toLowerCase().replace(/[„“”"().,–-]/g, " ").split(/\s+/).filter((w) => w.length >= 6 && !STOP.test(w)))];
    const low = dec.toLowerCase();
    const hit = words.filter((w) => low.includes(w.slice(0, Math.max(5, w.length - 2)))).length;
    const person = v.title.match(/[-–]\s*(?:избира\s+)?[А-Я][а-я]+\s+([А-Я][а-я]+(?:-[А-Я][а-я]+)?)\s*$/)?.[1];
    if (person && !dec.includes(person)) continue;
    if (words.length && hit / words.length < 0.5) { if (process.env.DEBUG) console.log("РЕШЕНИЕ не съвпада", v.id, hit, words.length); continue; }
    OUT[v.id] = { decision: dec.length > 700 ? dec.slice(0, 700).replace(/\s+\S*$/, "") + " …" : dec, url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// предложения на депутати по текстове, които докладчикът чете в залата („Предложение от … : … Комисията не подкрепя“)
{
  const L = existsSync("data/proposals/votes.json") ? JSON.parse(readFileSync("data/proposals/votes.json", "utf8")) : {};
  for (let id = FROM; id <= TO; id++) {
    const f = `${CACHE}/${id}.json`;
    if (!existsSync(f)) continue;
    const j = JSON.parse(readFileSync(f, "utf8"));
    const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
    const text = strip(j.Pl_Sten_body).replace(/\s+/g, " ");
    const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържал[и]?\s+се\s+(\d+|няма)/gi)];
    const nn = (x) => (x === "няма" ? 0 : +x);
    for (const v of P.votes) {
      if (v.date !== day || OUT[v.id] || L[v.id] || /за редакция/i.test(v.title)) continue;
      const m = v.title.match(/(член|параграф)\s+(\d+[а-я]?)\b.*?предложение от ([А-Я][а-я]+)\s+([А-Я][а-я]+(?:-[А-Я][а-я]+)?)/);
      if (!m) continue;
      const t = v.tally;
      const hits = res.filter((x) => nn(x[2]) === t.yes && nn(x[3]) === t.no && nn(x[4]) === t.abstain);
      if (hits.length !== 1) continue;
      const before = text.slice(0, hits[0].index);
      const sur = m[4];
      const re = new RegExp(`[Пп]редложени[ея] (?:на|от) (?:н(?:ар)?\\.?\\s*пр\\.|народни(?:я|те)? представител[и]?)?\\s*[^:]{0,80}?${sur}[^:]{0,120}:\\s*(.{20,900}?)\\s*Комисията (?:не )?подкрепя`, "g");
      const art = m[1] === "член" ? new RegExp(`(?:чл\\.|член)\\s*${m[2]}(?![а-я\\d])`) : new RegExp(`(?:§|параграф)\\s*${m[2]}(?![а-я\\d])`);
      const cands = [...before.matchAll(re)].filter((x) => art.test(x[1]) || (!/(?:§|чл\.|член|параграф)\s*\d/.test(x[1]) && art.test(before.slice(Math.max(0, x.index - 600), x.index))));
      // само еднозначно: точно едно предложение от този депутат, което започва с този член/параграф
      const cands2 = cands.filter((x) => art.test(x[1].slice(0, 150)));
      const pick1 = cands2.length === 1 ? cands2[0] : cands.length === 1 && !/(?:§|чл\.|член|параграф)\s*\d/.test(cands[0][1].slice(0, 150)) ? cands[0] : null;
      if (!pick1) continue;
      let pt = pick1[1];
      OUT[v.id] = { prop: pt.replace(/^„|“$/g, "").trim().slice(0, 700), url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
      n++;
    }
  }
}
// редакция на комисията, прочетена от докладчика („Комисията подкрепя по принцип текста на Проекта и предлага следната редакция на чл. N: „…“")
for (let id = FROM; id <= TO; id++) {
  const f = `${CACHE}/${id}.json`;
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const text = strip(j.Pl_Sten_body).replace(/\s+/g, " ");
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържал[и]?\s+се\s+(\d+|няма)/gi)];
  const nn = (x) => (x === "няма" ? 0 : +x);
  for (const v of P.votes) {
    if (v.date !== day || OUT[v.id] || /предложение|процедура|прегласуване|отменено/i.test(v.title)) continue;
    const m = v.title.match(/[-–]\s*(?:Глава [а-я]+,\s*)?член\s+(\d+[а-я]?)\s*$/);
    if (!m) continue;
    const t = v.tally;
    let hits = res.filter((x) => nn(x[2]) === t.yes && nn(x[3]) === t.no && nn(x[4]) === t.abstain);
    if (hits.length !== 1) { const sq = (SEQ[day] ??= seqMap(day, res)); if (sq[v.id]) hits = [sq[v.id]]; }
    if (hits.length !== 1) continue;
    const before = text.slice(0, hits[0].index);
    const re = new RegExp(`Комисията подкрепя по принцип текста на Проекта и предлага следната редакция на (?:чл\\.|член)\\s*${m[1]}(?![а-я\\d])\\s*:?\\s*(.{20,1500}?)\\s*(?=Комисията |ПРЕДСЕДАТЕЛ|По (?:чл\\.|член) )`, "g");
    const c = [...before.matchAll(re)];
    if (c.length !== 1) {
      const sup = [...before.matchAll(new RegExp(`Комисията подкрепя текста на Проекта (?:за|на|по) (?:чл\\.|член)\\s*${m[1]}(?![а-я\\d])(?:,\\s*като\\s+(.{5,700}?))?\\.?\\s*(?=По (?:чл\\.|член)|Комисията |ПРЕДСЕДАТЕЛ|$)`, "g"))];
      const ps1 = new RegExp(`По (?:чл\\.|член)\\s*${m[1]}(?![а-я\\d]) (?:има|е постъпило|има направено|са постъпили)[^.]{0,160}\\.\\s*(?:[^.]{0,120}\\.\\s*){0,3}Комисията подкрепя (?:по принцип )?предложението`).test(before);
      if (c.length === 0 && sup.length === 1 && !ps1 && /Правилник/.test(v.title)) { OUT[v.id] = { proj: true, art: m[1], change: sup[0][1]?.trim(), url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` }; n++; }
      continue;
    }
    const ct = c[0][1].replace(/^„|“$/g, "").trim();
    OUT[v.id] = { ctext: ct.length > 700 ? ct.slice(0, 700).replace(/\s+\S*$/, "") + " …" : ct, art: m[1], url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// правилник: гласуване на няколко члена наведнъж („член 6 и член 7“, „член 19 до член 25“, „член 60 - 69“)
for (let id = FROM; id <= TO; id++) {
  const f = `${CACHE}/${id}.json`;
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const text = strip(j.Pl_Sten_body).replace(/\s+/g, " ");
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържал[и]?\s+се\s+(\d+|няма)/gi)];
  const nn = (x) => (x === "няма" ? 0 : +x);
  for (const v of P.votes) {
    if (v.date !== day || OUT[v.id] || !/^Правилник/.test(v.title) || /предложение|процедура|прегласуване|отменено|ал\./i.test(v.title)) continue;
    const tail = v.title.replace(/^.*?[-–]\s*/, "");
    const mm = tail.match(/член\s+(\d+)\s*(?:-|–|до член|до|и член|и)\s*(?:член\s+)?(\d+)\s*$/) ?? tail.match(/(?:^|,\s*)член\s+(\d+)()\s*$/);
    if (!mm) continue;
    const a = +mm[1], b = mm[2] ? +mm[2] : a;
    if (b < a || b - a > 12) continue;
    const arts = /\s(?:и член|и)\s/.test(tail) && !/до|-|–/.test(tail.replace(/^.*?член\s+\d+/, "").slice(0, 6)) ? [a, b] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const t = v.tally;
    let hits = res.filter((x) => nn(x[2]) === t.yes && nn(x[3]) === t.no && nn(x[4]) === t.abstain);
    if (hits.length !== 1) { const sq = (SEQ[day] ??= seqMap(day, res)); if (sq[v.id]) hits = [sq[v.id]]; }
    if (hits.length !== 1) continue;
    const before = text.slice(0, hits[0].index);
    const list = [];
    for (const ar of arts) {
      const red = [...before.matchAll(new RegExp(`Комисията подкрепя по принцип текста на Проекта и предлага следната редакция на (?:чл\\.|член)\\s*${ar}(?![а-я\\d])`, "g"))];
      const sup = [...before.matchAll(new RegExp(`Комисията подкрепя текста на Проекта (?:за|на|по) (?:чл\\.|член)\\s*${ar}(?![а-я\\d])(?:,\\s*като\\s+(.{5,400}?))?\\.?\\s*(?=По (?:чл\\.|член)|Комисията |ПРЕДСЕДАТЕЛ|$)`, "g"))];
      const ps = new RegExp(`По (?:чл\\.|член)\\s*${ar}(?![а-я\\d]) (?:има|е постъпило|има направено|са постъпили)[^.]{0,160}\\.\\s*(?:[^.]{0,120}\\.\\s*){0,3}Комисията подкрепя (?:по принцип )?предложението`).test(before);
      if (red.length + sup.length > 1 || (red.length + sup.length === 0 && !ps)) { list.length = 0; break; }
      list.push(red.length ? { art: ar, kind: "нова редакция" } : !sup.length ? { art: ar, kind: "с предложения" } : sup[0][1] ? { art: ar, kind: "промяна", change: sup[0][1].trim(), ps } : { art: ar, kind: ps ? "с предложения" : "без промени" });
    }
    if (!list.length) continue;
    OUT[v.id] = { projlist: list, url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// гласувания без заглавие в източника: какво подлага на гласуване председателят (последните му думи преди резултата)
for (let id = FROM; id <= TO; id++) {
  const f = `${CACHE}/${id}.json`;
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const day = String(j.Pl_Sten_date ?? "").slice(0, 10);
  const text = strip(j.Pl_Sten_body);
  const res = [...text.matchAll(/Гласувал[и]?\s+(\d+)\s+народни\s+представители?:\s*за\s+(\d+|няма),\s*против\s+(\d+|няма),\s*въздържал[и]?\s+се\s+(\d+|няма)/gi)];
  const nn = (x) => (x === "няма" ? 0 : +x);
  // подреждане по ред: гласуванията от деня и резултатите в стенограмата вървят в един и същи ред
  const dayV = P.votes.filter((v) => v.date === day).sort((a, b) => +a.id.split("-").at(-1) - +b.id.split("-").at(-1));
  const seq = {};
  { let jj = 0, ok = true;
    for (const v of dayV) { const t = v.tally; while (jj < res.length && !(nn(res[jj][2]) === t.yes && nn(res[jj][3]) === t.no && nn(res[jj][4]) === t.abstain)) jj++; if (jj >= res.length) { ok = false; break; } seq[v.id] = res[jj]; jj++; }
    if (!ok) for (const k in seq) delete seq[k]; }
  for (const v of P.votes) {
    if (v.date !== day || OUT[v.id] || !/без заглавие|за редакция|техническа редакция/i.test(v.title)) continue;
    const t = v.tally;
    let hits = res.filter((x) => nn(x[2]) === t.yes && nn(x[3]) === t.no && nn(x[4]) === t.abstain);
    if (hits.length !== 1 && seq[v.id]) hits = [seq[v.id]];
    if (hits.length !== 1) continue;
    const k = res.indexOf(hits[0]);
    const win = text.slice(k > 0 ? res[k - 1].index + res[k - 1][0].length : Math.max(0, hits[0].index - 6000), hits[0].index);
    const chair = win.split(/\n(?=[А-Я]{2,}[А-Я -]*(?:\([^)\n]*\))?:)/).filter((x) => /^ПРЕДСЕДАТЕЛ/.test(x) || !/^[А-Я]{2,}[А-Я -]*(?:\([^)\n]*\))?:/.test(x)).at(-1) ?? "";
    const sents = chair.replace(/^ПРЕДСЕДАТЕЛ [А-Я]+ [А-Я]+:\s*/, "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[А-Я„])/).filter((x) => x.length > 25 && !/^(Благодаря|Моля|Има ли|Гласували)/.test(x));
    const kk = sents.findLastIndex((x) => /(подлагам|поставям|гласуване|гласуваме|преминаваме към)/i.test(x));
    if (kk < 0) continue;
    const said = sents.slice(Math.max(0, kk - 1)).filter((x) => !/^(Предложението (?:не )?(?:е прието|се приема)|Редакционн\S+ (?:поправк|предложени)\S* (?:не )?(?:е|са) прие)/.test(x)).join(" ").slice(0, 600).replace(/\s+\S*$/, (m) => (m.length < 25 ? m : "")).trim();
    OUT[v.id] = { said, notitle: /без заглавие/i.test(v.title), redact: !/без заглавие/i.test(v.title), url: `https://www.parliament.bg/bg/plenaryst/ns/52/ID/${id}` };
    n++;
  }
}
// прегласуване: същото предложение като в предишното гласуване
for (const v of P.votes) {
  if (OUT[v.id] || !/прегласуване/i.test(v.title)) continue;
  const base = v.title.replace(/\s*-\s*прегласуване\s*$/i, "").trim();
  const o = P.votes.find((x) => x.date === v.date && x.title.trim() === base && OUT[x.id]);
  if (o) { OUT[v.id] = { ...OUT[o.id], revote: o.id }; n++; }
}
writeFileSync(FILE, JSON.stringify(OUT, null, 1));
console.log(stat); console.log(`Гласувания по програмата с цитат от стенограмата: +${n}, общо ${Object.keys(OUT).length}`);
