// Скрива имената (и адреси/ЕГН) на граждани, получили помощ, в решенията на общинските съвети.
// Принцип на платформата: частни лица, които не заемат публична длъжност, не се назовават.
// Пуска се след всяко теглене на решения (виж работните процеси) и върху всички файлове в data/council.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const DIR = "data/council";
const AID = /(еднократн\S* (?:финансов|парич|социалн)|финансова помощ|парична помощ|социалн\S* помощ|помощ(?:и)? (?:на|за) (?:граждани|лица|лице)|отпуска\S* .{0,60}помощ|за лечение|обезщетени|подпомагане на (?:лице|граждани|семейств))/i;
const NOT_AID = /правна помощ|техническа помощ|помощ и съдействие/i;
const STOP = new Set(["Общински", "Общинския", "Общинският", "Община", "Общината", "Министерски", "Министерството", "Народно", "Народното", "Република", "Републиканския", "Държавен", "Държавния", "Закона", "Закон", "Наредба", "Наредбата", "Правилник", "Правилника", "Председател", "Председателя", "Кмет", "Кмета", "Областен", "Областния", "Дирекция", "Агенция", "Социално", "Социалното", "Регионална", "Регионален", "Свети", "Света", "Св", "Светия", "Местност", "Бюджет", "Бюджета", "Решение", "Протокол", "Комисия", "Комисията", "Постоянната", "Постоянна", "Център", "Центъра", "Детска", "Детски", "Медицински", "Многопрофилна", "Университетска", "Специализирана", "Болница", "Болницата", "Национален", "Националния", "Национална", "Европейски", "Европейския", "Български", "Българския", "Българска", "Червен", "Червения", "Нова", "Стара", "Горна", "Долна", "Голяма", "Малка", "Велико", "Бяла"]);
const SUFFIX = /(ов|ев|ова|ева|ин|ина|ски|ска|цки|цка|ич|ян|ова-[А-Я][а-я]+|ева-[А-Я][а-я]+)$/;
const SEP = String.raw`(?:\s*[.…*]{2,}\s*|\s+)`;
const W = String.raw`[А-Я][а-я]{1,18}`;
const NAME = new RegExp(String.raw`(?<![А-Яа-я])(${W})${SEP}(?:(${W})${SEP})?(${W}(?:-${W})?)(?![а-я])`, "g");

const ROLE = /(кмет\S*|председател\S*|зам\.?-?\s?кмет\S*|секретар\S*|членове|член|вносител\S*|докладна записка от|предложение от|вярно с оригинала|изготвил|съгласувал|директор\S*|управител\S*|протоколчик|общински съветни\S*|н\.\s?п\.|свещ\.|д-р|инж\.|адв\.)\s*[:,–-]?\s*[„"]?$/i;
const ANCHOR = /(помощ|подпомагане|обезщетени|за лечение|на лечение)/gi;

function redactText(s) {
  if (!s) return s;
  // прозорци около думите за помощ: само там се търсят имена на получатели
  const wins = [];
  for (const m of s.matchAll(ANCHOR)) wins.push([Math.max(0, m.index - 250), Math.min(s.length, m.index + 450)]);
  if (!wins.length) return s;
  const inWin = (i) => wins.some(([a, b]) => i >= a && i < b);
  let out = "", last = 0;
  for (const m of s.matchAll(NAME)) {
    const [whole, a, b, c] = m;
    const i = m.index;
    if (!inWin(i)) continue;
    if (STOP.has(a) || STOP.has(b ?? "") || STOP.has(c)) continue;
    const dotted = /[.…*]{2,}/.test(whole);
    if (!dotted && !SUFFIX.test(c)) continue;
    const before = s.slice(Math.max(0, i - 40), i);
    if (/„[^“”"]*$/.test(before)) continue; // в кавички: име на училище, зала и т.н.
    if (ROLE.test(before) || /(кмет\S*|председател\S*|секретар\S*|директор\S*|управител\S*)[^.;]{0,40}$/i.test(before)) continue; // длъжностно лице
    if (/(ул\.|бул\.|пл\.|кв\.|ж\.\s?к\.)\s*„?$/.test(before)) continue; // име на улица
    const after = s.slice(i + whole.length, i + whole.length + 40);
    if (/^\s*(?:[–-]|,)?\s*(?:кмет|зам|председател|общински съветни|съветни|секретар|директор|управител|гл\.|главен|началник|служител|изпълнителен|юрисконсулт|експерт|н-к|ръководител)/i.test(after)) continue;
    if (/^\s*:/.test(after)) continue; // говорещ в протокола
    if (/(съветни\S*|членове|състав\S*|комисия\S*|председател\S*|гласува\S*)[^.]{0,120}$/i.test(s.slice(Math.max(0, i - 160), i))) continue; // списък на съветници/членове
    out += s.slice(last, i) + "[име скрито]";
    last = i + whole.length;
    // адрес непосредствено след името
    const tail = s.slice(last, last + 120);
    const am = tail.match(/^([^.;]{0,50}?)(ул\.|бул\.|ж\.\s?к\.)\s*„?[^,;]{0,40}?(№\s*[\d…. ]{0,8}[а-я]?)?(?=[,;]|\s+(?:за|в размер|с цел))/);
    if (am) { out += am[1] + am[2] + " [скрито]"; last += am[0].length; }
  }
  return out + s.slice(last);
}

// ЕГН/ЛНЧ с всякакви разделители („ЕГН: “, „ЕГН - “, „ЕГН№“, „ЕГН:-“). Без .test() с флаг g — той пази lastIndex между низовете.
const EGN = /((?:ЕГН|ЛНЧ|Е\.Г\.Н\.)\s*[:\-–—№.]*\s*[:\-–—]?\s*)\d{6}[\dXxХх*#+«»“”"?]{0,4}(?![\dXxХх*#])/gi;
// ЕГН без етикет веднага след три имена („Иван Петров Иванов 8401278232“) — само ако контролната цифра съвпада.
const EGN_W = [2, 4, 8, 5, 10, 9, 7, 3, 6];
const validEgn = (e) => { let m = +e.slice(2, 4); const d = +e.slice(4, 6); if (m > 40) m -= 40; else if (m > 20) m -= 20; if (m < 1 || m > 12 || d < 1 || d > 31) return false; return (EGN_W.reduce((a, w, i) => a + w * +e[i], 0) % 11) % 10 === +e[9]; };
const NAMED = /([А-Я][а-я]+\s+[А-Я][а-я]+\s+[А-Я][а-я]+(?:-[А-Я][а-я]+)?,?\s+)(\d{10})(?!\d)/g;
const maskPersonal = (t) => t.replace(EGN, "$1[скрито]").replace(NAMED, (all, pre, e) => (validEgn(e) ? pre + "[ЕГН скрито]" : all));
let files = 0, changed = 0;
for (const f of readdirSync(DIR).filter((x) => /^[A-Z]{3}\d\d\.json$/.test(x))) {
  const p = `${DIR}/${f}`;
  const raw = readFileSync(p, "utf8");
  const j = JSON.parse(raw);
  let n = 0;
  // Дата в бъдещето = разчетена е друга дата от текста (напр. „платима до 25.06.2029 г.“): вземаме датата от адреса на файла или махаме записа
  { const max = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10); const before = (j.decisions ?? []).length;
    j.decisions = (j.decisions ?? []).filter((d) => {
      if (d.date && !/^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d.date)) return false; // невъзможна дата („2024-14-30“) — грешно разчитане
      if (!d.date || d.date <= max) return true;
      const u = decodeURIComponent(d.url ?? ""); const m = u.match(/(20\d\d)\/[IVXLC]+-(\d{1,2})\.(\d{1,2})\b/);
      if (m) { d.date = `${m[1]}-${m[3].padStart(2, "0")}-${m[2].padStart(2, "0")}`; n++; return d.date <= max; }
      return false;
    });
    n += before - j.decisions.length; }
  for (const d of j.decisions ?? []) {
    for (const k of ["title", "text"]) if (d[k]) { const v = maskPersonal(d[k]); if (v !== d[k]) { d[k] = v; n++; } }
    const head = `${d.title ?? ""} ${(d.text ?? "").slice(0, 600)}`;
    if (!AID.test(head) || NOT_AID.test(head)) continue;
    for (const k of ["title", "text"]) {
      const r = redactText(d[k]);
      if (r !== d[k]) { d[k] = r; n++; }
    }
    if (!d.redacted) { d.redacted = true; }
  }
  if (n) { writeFileSync(p, JSON.stringify(j)); files++; changed += n; }
}
console.log(`Скрити лични данни: ${changed} полета в ${files} общини`);
