// Обяснения на гласуванията БЕЗ AI: само правила върху текста от доклада на комисията за второ гласуване.
// Всичко в изхода идва дословно или чрез пресмятане от: заглавието на гласуването, текста на предложението,
// текста на комисията и списъка на депутатите. Когато текстът не попада в нито едно правило, обяснение няма.
// Изход: data/vote-rules.json { voteId: { rule, what, ifPassed, ifRejected } }.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const P = JSON.parse(readFileSync("data/parliament-ns52.json", "utf8"));
const LINK = JSON.parse(readFileSync("data/proposals/votes.json", "utf8"));
const RATE = 1.95583;
const bills = {};
const bill = (id) => (bills[id] ??= existsSync(`data/proposals/${id}.json`) ? JSON.parse(readFileSync(`data/proposals/${id}.json`, "utf8")) : null);

const PARTY = { "ГЕРБ - СДС": "ГЕРБ–СДС", "ВЪЗРАЖДАНЕ": "Възраждане" };
function party(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const f = parts[0], l = parts.at(-1);
  const ps = new Set(P.mps.filter((m) => m.name.startsWith(f + " ") && (m.name.endsWith(" " + l) || m.name.includes(" " + l + "-") || m.name.includes("-" + l))).map((m) => PARTY[m.party] ?? m.party));
  return ps.size === 1 ? [...ps][0] : null;
}
function who(by) {
  const main = by.replace(/\s+и група н\.п\.?$/i, "").trim();
  const names = main.split(/,\s*|\s+и\s+/).filter((x) => /^[А-Я]/.test(x));
  const ps = names.map(party);
  const group = /и група/i.test(by) ? " и група народни представители" : "";
  const uniq = [...new Set(ps.filter(Boolean))];
  const label = uniq.length === 1 ? `${main}${group} (${uniq[0]})` : names.map((n, i) => (ps[i] ? `${n} (${ps[i]})` : n)).join(", ") + group;
  return { text: label, many: names.length > 1 || Boolean(group) };
}
const num = (s) => {
  const t = s.replace(/[\s\u00a0]/g, "").replace(/,/g, ".");
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
};
const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString("bg-BG");
const clean = (t) => t.replace(/\s+/g, " ").trim();
const secName = (n) => (String(n).startsWith("чл") ? `чл. ${String(n).slice(2)}` : `§ ${n}`);

// --- правила върху текст ---
// 1) „… да отпадне / се заличава / се отменя“ (цял параграф или член)
function ruleDelete(t) {
  const m = clean(t).match(/^(?:I\.\s*)?(Параграф|§|Член|Чл\.)\s*(\d+[а-я]?)(?:\s+(?:от\s+[^.]{0,60}|по вносител))?\s+(?:да\s+)?(отпадне|отпада|се заличава|се отменя|да се заличи)\.?$/i);
  return m ? { obj: `${/член|чл/i.test(m[1]) ? "чл." : "§"} ${m[2]}` } : null;
}
// 2) само смяна на сумите от левове в евро
function ruleCurrency(t) {
  const c = clean(t);
  const pairs = [...c.matchAll(/(?:думите|думата|числото)?\s*„(?:от\s+)?([\d\s.,]+?)(?:\s*до\s*([\d\s.,]+?))?\s*(?:хил\.\s*)?(?:лв|лева)\.?[“”"]\s*се\s+заменя(?:т)?\s+(?:съответно\s+)?(?:с|със)\s+„(?:от\s+)?([\d\s.,]+?)(?:\s*до\s*([\d\s.,]+?))?\s*(?:хил\.\s*)?евро[“”"]/gi)];
  const same = /(навсякъде\s+)?(думата|съкращението)\s+„лв\.?[“”"]\s+се\s+заменя\s+с\s+„евро[“”"]/i.test(c);
  if (!pairs.length && !same) return null;
  // текстът трябва да е само това (без нови алинеи и други промени)
  if (/създава се|се създават|се изменя така|отменя|заличава/i.test(c)) return null;
  const rows = [];
  for (const p of pairs) {
    for (const [a, b] of [[p[1], p[3]], [p[2], p[4]]]) {
      if (!a || !b) continue;
      const x = num(a), y = num(b);
      if (x == null || y == null || !x) continue;
      rows.push({ x, y, k: (y * RATE) / x });
    }
  }
  let kind;
  if (same && !rows.length) kind = "same";
  else if (rows.length && rows.every((r) => Math.abs(r.k - 1) < 0.02)) kind = "exact";
  else if (rows.length && rows.every((r) => Math.abs(r.k - RATE) < 0.02)) kind = "same";
  else if (rows.length) kind = "mixed";
  else return null;
  return { kind, rows };
}
function currencyText(cur) {
  const ex = cur.rows.slice(0, 3).map((r) => `${fmt(r.x)} лв. → ${fmt(r.y)} €`).join("; ");
  if (cur.kind === "exact") return { what: `Сумите се превръщат от левове в евро точно по официалния курс (1 € = 1,95583 лв.)${ex ? `: ${ex}` : ""}. Реално не се променят.`, effect: "Сумите остават реално същите, само са в евро." };
  if (cur.kind === "same") return { what: `Думата „лв.“ се сменя с „евро“, а числата остават същите${ex ? ` (${ex})` : ""}. Тъй като 1 € = 1,95583 лв., сумите реално стават почти 2 пъти по-високи.`, effect: "Сумите реално се увеличават почти двойно." };
  const r = cur.rows.map((r) => `${fmt(r.x)} лв. → ${fmt(r.y)} € (${r.k > 1 ? "+" : ""}${Math.round((r.k - 1) * 100)}% реално)`).slice(0, 4).join("; ");
  return { what: `Сумите се записват в евро и се променят: ${r}. Сравнението е по курса 1 € = 1,95583 лв.`, effect: "Сумите се променят, както е посочено." };
}
// 3) само смяна на наименование („А“ се заменя с „Б“), без числа
function ruleRename(t) {
  const c = clean(t);
  if (/създава се|се създават|се изменя така|отменя/i.test(c)) return null;
  const ps = [...c.matchAll(/(?:думите|думата|абревиатурата|съкращението)\s+„([^“”"]{2,140})[“”"]\s+се\s+заменя(?:т)?\s+(?:със|с)\s+„([^“”"]{2,140})[“”"]/gi)];
  if (!ps.length) return null;
  if (ps.some((p) => /\d/.test(p[1] + p[2]))) return null;
  const uniq = [...new Map(ps.map((p) => [p[1].trim() + "→" + p[2].trim(), p])).values()];
  if (uniq.length > 3) return null;
  return uniq.map((p) => ({ a: p[1].trim(), b: p[2].trim() }));
}
// 4) кратка смяна на число/срок/процент („5 на сто“ → „7 на сто“, „една година“ → „шест месеца“)
function ruleValue(t) {
  const c = clean(t);
  if (c.length > 420 || /създава се|се създават|се изменя така|отменя/i.test(c)) return null;
  const ps = [...c.matchAll(/(?:думите|думата|числото)\s+„([^“”"]{1,40})[“”"]\s+се\s+заменя(?:т)?\s+(?:със|с)\s+„([^“”"]{1,40})[“”"]/gi)];
  if (!ps.length || ps.length > 2) return null;
  if (!ps.every((p) => /\d|година|месец|ден|седмиц|сто/i.test(p[1] + p[2]))) return null;
  if (ps.some((p) => /лв|евро/i.test(p[1] + p[2]))) return null;
  return ps.map((p) => {
    const x = num(p[1].match(/[\d.,\s]+/)?.[0] ?? ""), y = num(p[2].match(/[\d.,\s]+/)?.[0] ?? "");
    const pct = x && y && /сто|%/.test(p[1] + p[2]) ? ` (${y > x ? "увеличение" : "намаление"} с ${fmt(Math.abs(y - x))} процентни пункта)` : "";
    return `„${p[1]}“ става „${p[2]}“${pct}`;
  });
}
// 5) влизане в сила
function ruleForce(t) {
  const m = clean(t).match(/^§\s*\d+[а-я]?\.\s*(?:Законът|Кодексът)\s+влиза в сила\s+(от\s+[^,.]+?г\.|от деня на обнародването[^,.]*)(.*)$/i);
  if (!m) return null;
  return { from: m[1].replace(/\.$/, ""), rest: m[2].replace(/^,?\s*/, "").replace(/\.$/, "") };
}
// 6) таблица с числа (бюджети): „числото „A“ се заменя с „B““ по редове
function ruleTable(t) {
  const c = clean(t);
  const ch = [...c.matchAll(/(?:ред|т\.)\s*([\dIVX.]*)\s*(?:„([^“”"„]{2,90})[“”"])?\s*(?:в колона \d\s*)?числото\s*„([\d\s.,]+)[“”"]\s*(?:се заменя|да се замени)\s*(?:с|със)\s*„?\s*([\d\s.,]+)/gi)];
  if (!ch.length) return null;
  const out = [], seen = new Set();
  for (const m of ch) {
    const a = num(m[3]), b = num(m[4]);
    if (a == null || b == null || Math.abs(b - a) < 0.05) continue;
    const name = (m[2] ?? `ред ${m[1]}`).trim();
    if (seen.has(name)) continue;
    seen.add(name);
    const d = b - a, abs = Math.abs(d);
    out.push(`„${name}“ ${d > 0 ? "+" : "−"}${abs >= 1000 ? fmt(abs / 1000) + " млн. €" : fmt(abs) + " хил. €"}`);
    if (out.length >= 5) break;
  }
  return out.length ? out : null;
}

// 7) отмяна на член/алинея/точка
function ruleRepeal(t) {
  const c = clean(t).replace(/^§\s*\d+[а-я]?\.\s*/, "");
  const m = c.match(/^(?:В\s+(чл\.\s*\d+[а-я]?)\s+)?((?:[Аа]линея|[Тт]очка|[Чч]лен|[Аа]линеи|[Тт]очки|[Чч]ленове)\s+[\d\sа-яи,–-]{1,30}?)\s+се\s+отменя(?:т)?\.?$/);
  return m ? `${m[2].trim().replace(/^./, (x) => x.toLowerCase())}${m[1] ? ` на ${m[1]}` : ""}` : null;
}
// 8) разлика между предложението и текста на комисията (дума по дума), когато е малка
const norm = (t) => clean(t).replace(/^[„"]+/, "").replace(/^(§\s*\d+[а-я]?\.|Чл\.\s*\d+[а-я]?\.)\s*/, "").replace(/\s*[–—-]\s*/g, " – ").replace(/[„“”"]/g, "").replace(/\s+/g, " ").trim();
function wordDiff(a, b) {
  const A = norm(a).split(" "), B = norm(b).split(" ");
  if (A.length > 700 || B.length > 700) return null;
  const n = A.length, m = B.length, dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const spans = []; let i = 0, j = 0, cur = null;
  const flush = () => { if (cur && (cur.a.length || cur.b.length)) spans.push(cur); cur = null; };
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { flush(); i++; j++; }
    else { cur ??= { a: [], b: [] }; if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) cur.b.push(B[j++]); else cur.a.push(A[i++]); }
  }
  flush();
  return spans;
}
function ruleDiff(prop, com) {
  const body = clean(prop).replace(/^.*?(?:се изменя|да се измени|се изменя и допълва)\s+(?:както следва|така)\s*:\s*/i, "");
  if (body === clean(prop)) return null; // не е пълна редакция на текста
  const ref = clean(com).replace(/^.*?(?:се изменя|се изменя и допълва)\s+(?:както следва|така)\s*:\s*/i, "");
  const d = wordDiff(ref, body);
  if (!d || !d.length || d.length > 3) return null;
  const strip = (w) => w.join(" ").replace(/[„“”",]{2,}|[„“”"]/g, "").replace(/^§\s*\d+[а-я]?\.?$/, "").trim();
  const dd = d.map((x) => ({ a: strip(x.a), b: strip(x.b) })).filter((x) => x.a || x.b);
  if (!dd.length || dd.some((x) => x.a.length > 90 || x.b.length > 90 || /^[\s.,;:–-]*$/.test(x.a + x.b))) return null;
  return dd.map((x) => {
    const na = num(x.a), nb = num(x.b);
    const k = na && nb ? na / nb : 0;
    const note = Math.abs(k - RATE) < 0.01 ? " (точно по курса, ако „лв.“ стане „евро“)" : "";
    return x.a && x.b ? `вместо „${x.a}“ — „${x.b}“${note}` : x.b ? `добавя „${x.b}“` : `премахва „${x.a}“`;
  });
}

// --- процедурни гласувания по заглавие ---
function ruleTitle(title) {
  const t = title.split(/гласуване\s*-\s*/).pop();
  if (/процедура.*за второ гласуване|процедура.*двете гласувания/i.test(t)) return { what: "Процедурно гласуване: законопроектът да се гласува на второ четене веднага, в същото заседание, в което е приет на първо четене.", ifPassed: "Второто гласуване се провежда веднага.", ifRejected: "Второто гласуване се отлага за друго заседание, след срок за предложения." };
  if (/^(Ратификация|Ратифициране)/i.test(title.trim()) && /второ гласуване\s*$/i.test(title.trim())) return { rule: "ратификация", what: `Окончателно (второ) гласуване на закона за ${title.replace(/\s*[-–]\s*второ гласуване\s*$/i, "").replace(/^Ратификация на /i, "ратифициране на ").replace(/^Ратифициране (със закон )?на /i, "ратифициране на ")}. С ратификацията парламентът дава съгласие България да се обвърже с договора.`, ifPassed: "Договорът е ратифициран и след влизането си в сила е задължителен за България.", ifRejected: "Договорът не е ратифициран и не обвързва България." };
  if (/(^|,\s*)(наименование|параграф|член|Преходни|Заключителн|Приложение)/i.test(t.trim()) && /,|\sи\s|\sдо\s|\s-\s\d|\d\s*-\s*\d/.test(t.trim()) && !/предложение|вариант|,\s*(т\.|чл\.|ал\.)|\sал\.\s*\d/i.test(t)) return { rule: "анблок", what: `Гласуват се заедно (анблок) ${t.trim().replace(/параграф/gi, "§").replace(/член/gi, "чл.")}. Това са текстове, по които няма спорни предложения, затова се гласуват наведнъж. Какво съдържат се вижда в доклада на комисията.`, ifPassed: "Всички тези текстове влизат в закона.", ifRejected: "Всички тези текстове отпадат от закона." };
  if (/процедура за допускане в зал/i.test(t)) return { what: "Процедурно гласуване: дали в пленарната зала да присъстват външни лица (експерти от министерствата и институциите), докато се обсъжда законът.", ifPassed: "Експертите присъстват в залата.", ifRejected: "Експертите не присъстват." };
  if (/процедура.*(удължаване|до приключване|до приемане)/i.test(t)) return { what: "Процедурно гласуване: заседанието да продължи след обичайния час, докато се приеме точката.", ifPassed: "Заседанието продължава.", ifRejected: "Заседанието приключва в обичайния час." };
  if (/процедура.*пряко предаване/i.test(t)) return { what: "Процедурно гласуване: обсъждането да се предава пряко по Българската национална телевизия или радио.", ifPassed: "Обсъждането се излъчва пряко.", ifRejected: "Не се излъчва пряко." };
  if (/процедура.*отлагане/i.test(t)) return { what: "Процедурно гласуване: гласуването да се отложи за по-късно.", ifPassed: "Гласуването се отлага.", ifRejected: "Гласуването продължава веднага." };
  if (/допустимост/i.test(t)) return { what: "Процедурно гласуване: дали предложенията са допустими на второ четене, тоест дали не излизат извън обхвата на приетото на първо четене.", ifPassed: "Предложенията се гласуват по същество.", ifRejected: "Предложенията не се разглеждат." };
  if (/^(параграф|член)\s*\d+[а-я]?\s*(до|-|–)\s*(параграф|член)?\s*\d+/i.test(t.trim()) && !/предложение/i.test(t)) return { rule: "анблок", what: `Гласуват се заедно (анблок) ${t.trim().replace(/параграф/gi, "§").replace(/член/gi, "чл.")}. Това са текстове, по които няма спорни предложения, затова се гласуват наведнъж. Какво съдържат се вижда в доклада на комисията.`, ifPassed: "Всички тези текстове влизат в закона.", ifRejected: "Всички тези текстове отпадат от закона." };
  if (/^Преходни и заключителни разпоредби\s*$/i.test(t.trim())) return { rule: "заглавие на раздел", what: "Гласува се заглавието на раздела „Преходни и заключителни разпоредби“. Това е последната част на закона: правилата за прехода, датата на влизане в сила и промените в други закони.", ifPassed: "Разделът е приет и се гласуват текстовете в него.", ifRejected: "Разделът нямаше да влезе в закона." };
  if (/^(Допълнителн[аи] разпоредб[аи]|Заключителн[аи] разпоредб[аи])\s*$/i.test(t.trim())) return { rule: "заглавие на раздел", what: `Гласува се заглавието на раздела „${t.trim()}“: определенията на понятията в закона или промените в други закони.`, ifPassed: "Разделът е приет.", ifRejected: "Разделът нямаше да влезе в закона." };
  if (/^Глава\s+\S+\s*$/i.test(t.trim())) return { rule: "заглавие на раздел", what: `Гласува се заглавието на „${t.trim()}“ от закона.`, ifPassed: "Главата е приета и се гласуват членовете в нея.", ifRejected: "Главата нямаше да влезе в закона." };
  if (/^наименование\s*$/i.test(t.trim())) return { rule: "заглавие на закона", what: "Гласува се заглавието на закона. Това е първото гласуване на второ четене.", ifPassed: "Гласуването продължава по параграфите.", ifRejected: "Законът не може да продължи." };
  return null;
}

const out = {};
const stat = {};
for (const v of P.votes) {
  if (!/второ гласуване/.test(v.title)) continue;
  let r = ruleTitle(v.title), rule = r ? (r.rule ?? "процедура") : null;
  if (r) delete r.rule;
  const link = LINK[v.id];
  if (!r && link) {
    const b = bill(link.bill);
    const s = b?.secs.find((x) => x.n === link.n);
    const prop = s && link.p >= 0 ? s.props[link.p] : null;
    const com = s ? (s.redaction || s.orig) : "";
    const sn = s ? secName(s.n) : "";
    if (prop) {
      const w = who(prop.by), by = w.text, verb = w.many ? "предлагат" : "предлага";
      const del = ruleDelete(prop.text);
      const cur = !del && ruleCurrency(prop.text);
      const tab = !del && !cur && /хил\.\s*(евро|лв)|Сума \(хил/i.test((s?.orig ?? "") + (s?.redaction ?? "")) && ruleTable(prop.text);
      const val = !del && !cur && !tab && ruleValue(prop.text);
      const dif = !del && !cur && !tab && !val && com && ruleDiff(prop.text, com);
      if (del) { rule = "отпадане"; r = { what: `${by} ${verb} ${del.obj} да отпадне от закона.`, ifPassed: `${del.obj} не влиза в закона.`, ifRejected: `Предложението отпада и се гласува текстът на комисията за ${sn}.` }; }
      else if (cur) { rule = "левове→евро"; const c = currencyText(cur); r = { what: `${by} ${verb} за ${sn}: ${c.what.charAt(0).toLowerCase() + c.what.slice(1)}`, ifPassed: c.effect, ifRejected: `Предложението отпада и се гласува текстът на комисията за ${sn}.` }; }
      else if (tab) { rule = "таблица"; r = { what: `${by} ${verb} промени в сумите на ${sn}: ${tab.join("; ")}.`, ifPassed: "Сумите в закона се променят, както е посочено.", ifRejected: "Предложението отпада и сумите остават според текста на комисията." }; }
      else if (dif) { rule = "разлика с комисията"; r = { what: `${by} ${verb} своя редакция на ${sn}. Разликата с текста на комисията е: ${dif.join("; ")}.`, ifPassed: "Влиза редакцията на вносителите на предложението.", ifRejected: `Предложението отпада и се гласува текстът на комисията за ${sn}.` }; }
      else if (val) { rule = "стойност"; r = { what: `${by} ${verb} в ${sn}: ${val.join("; ")}.`, ifPassed: "Стойността в закона се променя, както е посочено.", ifRejected: `Предложението отпада и се гласува текстът на комисията за ${sn}.` }; }
    } else if (com && !/предложение от/i.test(v.title)) {
      const rep = ruleRepeal(com);
      if (rep) { rule = "отмяна"; r = { what: `${sn} отменя ${rep}: този текст изчезва от закона.`, ifPassed: `${rep[0].toUpperCase() + rep.slice(1)} се отменя.`, ifRejected: `${rep[0].toUpperCase() + rep.slice(1)} остава в сила.` }; }
      const cur = !rep && ruleCurrency(com), ren = !rep && !cur && ruleRename(com), val = !cur && !ren && ruleValue(com), force = !cur && !ren && !val && ruleForce(com), tab = !cur && !ren && !val && !force && /хил\.\s*(евро|лв)|Сума \(хил/i.test(com) && ruleTable(com);
      if (rep) {}
      else if (cur) { rule = "левове→евро"; const c = currencyText(cur); r = { what: `${sn}: ${c.what}`, ifPassed: c.effect, ifRejected: "Сумите остават в левове, както са сега." }; }
      else if (ren) { rule = "смяна на думи"; r = { what: `${sn} сменя думи в текста на закона: ${ren.map((x) => `„${x.a}“ става „${x.b}“`).join("; ")}. Други промени в този текст няма.`, ifPassed: "В закона вече пише новият израз.", ifRejected: "В този текст остава досегашният израз." }; }
      else if (val) { rule = "стойност"; r = { what: `${sn}: ${val.join("; ")}.`, ifPassed: "Новата стойност влиза в закона.", ifRejected: "Остава досегашната стойност." }; }
      else if (force) { rule = "влизане в сила"; r = { what: `${sn} определя кога законът влиза в сила: ${force.from}${force.rest ? `, ${force.rest}` : ""}.`, ifPassed: `Законът се прилага ${force.from}.`, ifRejected: "Законът нямаше да има определена дата на влизане в сила." }; }
      else if (tab) { rule = "таблица"; r = { what: `${sn} променя суми: ${tab.join("; ")}.`, ifPassed: "Сумите се променят, както е посочено.", ifRejected: "Сумите остават досегашните." }; }
    }
  }
  if (r) { out[v.id] = { rule, ...r }; stat[rule] = (stat[rule] ?? 0) + 1; }
}
// Програмата за седмицата: цитат от стенограмата (scripts/import-vote-context.mjs), без AI.
const CTX = existsSync("data/vote-context.json") ? JSON.parse(readFileSync("data/vote-context.json", "utf8")) : {};
for (const v of P.votes) {
  const c = CTX[v.id];
  if (c?.notitle && c.said && !out[v.id]) {
    out[v.id] = { rule: "стенограма", src: c.url, what: `В официалните данни това гласуване е без заглавие. По стенограмата председателят го представя така: „${c.said}“`, ifPassed: "Предложеното е прието.", ifRejected: "Предложеното е отхвърлено." };
    stat["стенограма"] = (stat["стенограма"] ?? 0) + 1;
    continue;
  }
  if (c?.prop && !out[v.id]) {
    const by = v.title.match(/предложение от (.+?)(?:\s*[-–(№].*)?$/)?.[1]?.trim();
    const w = by ? who(by) : null;
    out[v.id] = { rule: "предложение", src: c.url, what: `${w ? `${w.text} ${w.many ? "предлагат" : "предлага"}` : "Предложение"}, както го прочита докладчикът в залата: „${c.prop}“`, ifPassed: "Предложението влиза в текста.", ifRejected: "Предложението отпада и се гласува текстът на комисията." };
    stat["предложение"] = (stat["предложение"] ?? 0) + 1;
    continue;
  }
  if (c?.decision && !out[v.id]) {
    out[v.id] = { rule: "решение", src: c.url, what: `Гласува се решение на парламента. Текстът, прочетен в залата преди гласуването: „${c.decision}“`, ifPassed: "Решението е прието и е задължително за органите, до които се отнася.", ifRejected: "Решението не е прието." };
    stat["решение"] = (stat["решение"] ?? 0) + 1;
    continue;
  }
  if (c?.points && !out[v.id]) {
    out[v.id] = { rule: "програма", src: c.url, what: `Гласува се програмата на парламента за седмицата. Председателят я прочита така: ${c.points.map((p, i) => `${i + 1}) ${p}`).join("; ")}.`, ifPassed: "Парламентът работи по тази програма през седмицата.", ifRejected: "Програмата не е приета и трябва да се гласува нов проект." };
    stat["програма"] = (stat["програма"] ?? 0) + 1;
    continue;
  }
  if (!c || !c.said || out[v.id] || !/(точка|изслушване|включ|законопроект|решение)/i.test(c.said)) continue;
  const by = v.title.match(/предложение от ([^-–]+?)(?:\s*[-–]\s*прегласуване)?\s*$/i)?.[1]?.trim();
  const w = by ? who(by) : null;
  out[v.id] = { rule: "програма", src: c.url,
    what: `${c.revote ? "Прегласуване (по искане на вносителя) на същото предложение. " : ""}${w ? `${w.text} ${w.many ? "предлагат" : "предлага"}` : "Предлага се"} да се промени програмата на парламента за седмицата. В стенограмата председателят го представя така: „${c.said}“`,
    ifPassed: "Точката влиза в програмата и парламентът я разглежда, както е предложено.",
    ifRejected: "Точката не влиза в програмата за тази седмица." };
  stat["програма"] = (stat["програма"] ?? 0) + 1;
}
writeFileSync("data/vote-rules.json", JSON.stringify(out));
const total = P.votes.filter((v) => /второ гласуване/.test(v.title)).length;
console.log(`Гласувания на второ четене: ${total}; обяснени само с правила: ${Object.keys(out).length} (${Math.round((Object.keys(out).length / total) * 100)}%)`, stat);

// --- първо гласуване: какво пишат вносителите в мотивите (дословен цитат, без AI) ---
{
  const { readdirSync } = await import("node:fs");
  const norm = (s) => s.toLowerCase().replace(/законопроект\s+за\s+/, "").replace(/^закон\s+за\s+/, "").replace(/^ратификация\s+на\s+/, "ратифициране на ").replace(/^зид\s+на\s+/, "изменение и допълнение на ").replace(/^зд\s+на\s+/, "допълнение на ").replace(/^зи\s+на\s+/, "изменение на ").replace(/[„“"”«»]/g, "").replace(/\s+/g, " ").trim();
  const B = readdirSync("data/bills-src").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`data/bills-src/${f}`, "utf8"))).filter((b) => b.motives && b.title);
  const pick = (mot, title) => {
    let t = mot.replace(/-\n/g, "").replace(/\s+/g, " ").replace(/^\s*М\s*О\s*Т\s*И\s*В\s*И\s*/i, "");
    // махаме заглавието „към проекта на Закон за …“ в началото
    const tail = title.replace(/\s+/g, " ").trim().slice(-28).toLowerCase();
    const ti = t.slice(0, 500).toLowerCase().indexOf(tail);
    if (ti >= 0) t = t.slice(ti + tail.length).replace(/^[\s.,;:"“”]+/, "");
    const ss = t.split(/(?<=[.!?])\s+(?=[А-Я„])/).filter((s) => s.length > 50 && s.length < 450 && !/^(уважаем|г-н|госпожо|господин)/i.test(s));
    let k = ss.findIndex((s) => /(цел(та|ите)? на (законопроекта|предлаганите|проекта|промените)|основн(ата|ите) цел|има за цел|законопроектът (предлага|цели|се отнася)|предлага(ме|т)? се|предвижда(т)? се|с (настоящия )?законопроекта)/i.test(s));
    if (k < 0) k = 0;
    if (!ss.length) return null;
    const two = ss.slice(k, k + 2).join(" ");
    return (two.length <= 600 ? two : ss[k].slice(0, 450)).replace(/^към проекта на [^А-Я]*?(?=[А-Я])/, "").replace(/^(Закон|Законопроект|Проект)[^.]{0,250}?(?=(Със |С настоящия|С проекта|Целта|Основн|Предлага|Предвижда))/, "");
  };
  let n1 = 0;
  for (const v of P.votes) {
    if (out[v.id] || !/първо гласуване/i.test(v.title) || /процедура|прегласуване|допускане/i.test(v.title)) continue;
    const name = norm(v.title.split(/\s+[-–]\s+първо гласуване/i)[0]);
    let cand = B.filter((b) => norm(b.title) === name && b.date <= v.date);
    const by = v.title.match(/вносител\s+(.+?)(?:\s+на\s+(\d{2})\.(\d{2})\.(\d{4})\s*г?\.?)?\s*$/i);
    if (cand.length > 1 && by) {
      const who0 = by[1].replace(/\s+и група.*$/i, "").trim();
      const d = by[4] ? `${by[4]}-${by[3]}-${by[2]}` : null;
      const c2 = cand.filter((b) => (d ? b.date === d : true) && (/Министерски съвет/i.test(who0) ? !b.sponsors?.length || b.sponsors.some((s) => /Министерски/i.test(s)) : b.sponsors?.some((s) => s.includes(who0.split(" ").at(-1)))));
      if (c2.length) cand = c2;
    }
    if (cand.length > 1 && !by) { const last = cand.map((b) => b.date).sort().at(-1); cand = cand.filter((b) => b.date === last); }
    if (cand.length !== 1) { if (process.env.DEBUG) console.log("1ЧЕТ", v.id, cand.length, name.slice(0, 60)); continue; }
    const b = cand[0], q = pick(b.motives, b.title);
    if (!q && process.env.DEBUG) console.log("1ЧЕТ няма цел", v.id, b.id);
    if (!q) continue;
    const sp = b.sponsors?.length ? (b.sponsors.length > 2 ? `${b.sponsors[0]} и група народни представители` : b.sponsors.join(" и ")) : "Министерския съвет";
    out[v.id] = { rule: "мотиви", src: b.url, what: `Първо четене на законопроекта, внесен от ${sp} на ${b.date.split("-").reverse().join(".")}. Тук парламентът решава дали подкрепя идеята по принцип. В мотивите вносителите пишат: „${q}“`, ifPassed: "Законопроектът минава на първо четене. Депутатите могат да правят предложения за промени, после комисията ги обсъжда и следва второ четене, където се гласува текст по текст.", ifRejected: "Законопроектът отпада и не продължава към второ четене." };
    stat["мотиви"] = (stat["мотиви"] ?? 0) + 1; n1++;
  }
  writeFileSync("data/vote-rules.json", JSON.stringify(out));
  console.log("Първо четене с цитат от мотивите:", n1);
}

// --- решения на парламента по заглавието (избори, инвестиционни проекти, одити) — без AI ---
{
  let n2 = 0;
  const put = (id, r) => { out[id] = r; stat[r.rule] = (stat[r.rule] ?? 0) + 1; n2++; };
  for (const v of P.votes) {
    if (out[v.id]) continue;
    const t = v.title.trim().replace(/\s+/g, " ");
    if (!/^Решение/i.test(t) || /[-–]\s*процедура|процедура от|предложение от|прегласуване/i.test(t)) continue;
    let m = t.match(/^Решение за (?:избор|избиране)\s+(?:на\s+|за\s+)?(.+?)\s+[-–]\s+(?:избира\s+)?([А-Я][а-я]+(?:-[А-Я][а-я]+)?\s+[А-Я][а-я]+(?:-[А-Я][а-я]+)?)\.?$/);
    if (m) { put(v.id, { rule: "избор", what: `Гласува се кандидатурата на ${m[2]} за ${m[1].replace(/^Избор на /i, "")}.`, ifPassed: `${m[2]} е избран(а).`, ifRejected: `${m[2]} не е избран(а) — изборът продължава с други кандидати или нова процедура.` }); continue; }
    m = t.match(/^Решение за избиране на (Комисия .+?)\s*-\s*състав и ръководство\s*$/i);
    if (m) { put(v.id, { rule: "комисия", what: `Гласуват се съставът (кои депутати от кои групи влизат) и ръководството (председател и заместник-председатели) на ${m[1].replace(/^Комисия/, "комисията")}.`, ifPassed: "Комисията започва работа в този състав.", ifRejected: "Трябва нов проект за състава." }); continue; }
    m = t.match(/^Решение за избиране на (Комисия .+?)\s*$/i);
    if (m) { put(v.id, { rule: "комисия", what: `Парламентът създава постоянната ${m[1].replace(/^Комисия/, "комисия")} — колко членове има и колко места има всяка парламентарна група.`, ifPassed: "Комисията е създадена.", ifRejected: "Комисията не е създадена." }); continue; }
    m = t.match(/^Решение за избиране на постоянна делегация на Народното събрание (?:в|към) (.+?)\s*$/i);
    if (m) { put(v.id, { rule: "делегация", what: `Избира се постоянната делегация на Народното събрание в ${m[1]} — кои депутати я съставят.`, ifPassed: "Делегацията е избрана.", ifRejected: "Делегацията не е избрана." }); continue; }
    m = t.match(/^Решение за прекратяване пълномощията на народен представител\s*[-–]\s*\(?\s*([А-Я][а-я]+(?:\s+[А-Я][а-я]+){1,2})/i);
    if (m) { put(v.id, { rule: "пълномощия", what: `Парламентът прекратява пълномощията на ${m[1]} като народен представител. Мястото му се заема от следващия в листата.`, ifPassed: `${m[1]} вече не е депутат.`, ifRejected: `${m[1]} остава депутат.` }); continue; }
    m = t.match(/^Решение за приемане на [Пп]роцедурни правила за (.+?)\s*$/i);
    if (m) { put(v.id, { rule: "процедурни правила", what: `Гласуват се процедурните правила за ${m[1].slice(0, 300)}${m[1].length > 300 ? "…" : ""} — тоест редът, по който се предлагат, представят и изслушват кандидатите.`, ifPassed: "Изборът ще се проведе по тези правила.", ifRejected: "Трябват нови правила." }); continue; }
    m = t.match(/^Решение за приемане на (?:актуализиран |Изменение на )?Проект за инвестиционен разход\s*[„"](.+?)[”"“]\s*$/);
    if (m) { put(v.id, { rule: "инвестиционен проект", what: `Парламентът гласува дали да одобри проекта на Министерството на отбраната за инвестиционен разход „${m[1]}“.`, ifPassed: "Проектът е одобрен и министерството може да продължи с него.", ifRejected: "Проектът не е одобрен." }); continue; }
    m = t.match(/^Решение за възлагане на Сметната палата\s+(?:да извърши|извършването на)\s+(.+)$/);
    if (m) { put(v.id, { rule: "одит", what: `Парламентът възлага на Сметната палата да извърши ${m[1].replace(/^одит/, "одит")}.`, ifPassed: "Сметната палата е длъжна да направи одита и да докладва резултатите.", ifRejected: "Одитът не се възлага." }); continue; }
  }
  writeFileSync("data/vote-rules.json", JSON.stringify(out));
  console.log("Решения по заглавие:", n2);
}

// --- процедурни гласувания по заглавието (за всички гласувания, не само второ четене) ---
{
  let n3 = 0;
  const P2 = [
    [/допускане в зал/i, "Процедурно гласуване: в пленарната зала да присъстват външни лица (министри, експерти, представители на институции), докато се обсъжда точката.", "Външните лица присъстват в залата.", "Външните лица не присъстват."],
    [/(намаляване|съкращаване) на срока за предложения(?: на (\d+|три|два|пет|седем) дни)?/i, (m) => `Процедурно гласуване: срокът, в който депутатите могат да правят писмени предложения между първо и второ четене, да се съкрати${m[2] ? ` на ${m[2]} дни` : ""}.`, "Срокът за предложения е по-кратък и второто четене идва по-бързо.", "Остава обичайният срок от 7 дни."],
    [/удължаване на срока за предложения(?: (?:на|с) (\d+|една седмица|три|два|пет|седем) ?(?:дни)?)?/i, (m) => `Процедурно гласуване: срокът за писмени предложения между първо и второ четене да се удължи${m[1] ? ` (${m[1]}${/\d/.test(m[1]) ? " дни" : ""})` : ""}.`, "Депутатите имат повече време за предложения.", "Остава обичайният срок."],
    [/срока за предложения/i, "Процедурно гласуване за срока, в който депутатите могат да правят писмени предложения между първо и второ четене.", "Срокът се променя, както е предложено.", "Остава обичайният срок."],
    [/(удължаване на (работното време|заседанието|р\.време)|до приключване|до приемане)/i, "Процедурно гласуване: заседанието да продължи след обичайния час, докато се приключи точката.", "Заседанието продължава.", "Заседанието приключва в обичайния час."],
    [/пряко предаване/i, "Процедурно гласуване: обсъждането да се предава на живо по Българската национална телевизия и/или радио.", "Обсъждането се излъчва на живо.", "Не се излъчва на живо."],
    [/разместване на точките|да стане т\./i, "Процедурно гласуване: да се промени редът на точките в програмата за деня.", "Точките се разглеждат в новия ред.", "Остава редът по приетата програма."],
    [/нов(а|и) точк|две нови точки/i, "Процедурно гласуване: в програмата да се добави нова точка.", "Новата точка се разглежда.", "Новата точка не влиза в програмата."],
    [/отлагане/i, "Процедурно гласуване: разглеждането или гласуването да се отложи.", "Отлага се.", "Продължава веднага."],
    [/прекратяване на заседанието/i, "Процедурно гласуване: заседанието да приключи по-рано.", "Заседанието приключва.", "Заседанието продължава."],
    [/отпадне парламентарен контрол|парламентарен контрол/i, "Процедурно гласуване за парламентарния контрол (въпросите и питанията към министрите) в този ден.", "Процедурата е приета.", "Парламентарният контрол остава по програмата."],
    [/поканят|извикани/i, "Процедурно гласуване: на изслушването да бъдат поканени и други лица.", "Допълнителните лица се канят.", "Изслушването е само с първоначално поканените."],
    [/общ дебат/i, "Процедурно гласуване: няколко точки да се обсъждат заедно в общ дебат.", "Точките се обсъждат заедно.", "Всяка точка се обсъжда отделно."],
    [/отпадне/i, "Процедурно гласуване: точка да отпадне от програмата.", "Точката отпада.", "Точката остава."],
  ];
  for (const v of P.votes) {
    if (out[v.id] || !/процедура/i.test(v.title)) continue;
    const t = v.title.replace(/^.*?процедура/i, "процедура");
    for (const [re, w, p, r] of P2) {
      const m = t.match(re);
      if (!m) continue;
      const by = t.match(/процедура от ([А-Я][а-я]+\.?\s*[А-Я][а-я]+)/)?.[1];
      const wh = (typeof w === "function" ? w(m) : w) + (by && /^[А-Я][а-я]+ [А-Я][а-я]+$/.test(by) ? ` Предлага я ${who(by).text}.` : "");
      out[v.id] = { rule: "процедура", what: wh, ifPassed: p, ifRejected: r };
      stat["процедура"] = (stat["процедура"] ?? 0) + 1; n3++;
      break;
    }
  }
  writeFileSync("data/vote-rules.json", JSON.stringify(out));
  console.log("Процедури по заглавие:", n3);
}
