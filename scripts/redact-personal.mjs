// Маха ЕГН/ЛНЧ и дати на раждане от всички текстове в данните от Търговския регистър (имената на съдружници,
// управители и представители понякога идват заедно с ЕГН, напр. „Иван Петров Иванов ЕГН 8401278232“).
// Минава всеки низ във всеки JSON файл в посочените папки. Пуска се след всяко теглене от регистъра.
// Употреба: node scripts/redact-personal.mjs [папка ...]  (по подразбиране data/tr, data/tr-hist, data/tr-links)
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";

const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ["data/tr", "data/tr-hist", "data/tr-hist3", "data/tr-links", "data/local"];
// „, с ЕГН 8401278232“, „ЕГН:7410065829“, „(ЕГН 6707315773)“, „ЕГН5306072219“, „ЛНЧ 1234567890“, частично скрити „ЕГН 760203****“
const LABELLED = /[,;]?\s*\(?\s*(?:с\s+)?(?:ЕГН|ЛНЧ|Е\.Г\.Н\.|л\.?\s*н\.?\s*ч\.?)\s*[:\-–—№.]*\s*[:\-–—]?\s*\d{6}[\dXxХх*#]{0,5}\)?/giu;
const BIRTH = /\s*\(?\s*(?:дата на раждане|роден[а]?(?: на)?)\s*[:\-]?\s*\d{1,2}\.\d{1,2}\.\d{4}\s*(?:г\.?)?\s*\)?/giu;
// „с постоянен адрес гр. София, ул. … №33Б, ет.2, ап.4“ — адрес на физическо лице
const ADDR = /((?:постоянен|настоящ)\s+адрес(?:\s*[:\-])?\s*(?:на\s+)?)(?:(?:гр\.|с\.|село|град)\s*[А-Я][а-я]+(?:[\s-][А-Я][а-я]+)?,?\s*(?:общ\.\s*[А-Я][а-я]+,?\s*)?(?:обл\.\s*[А-Я][а-я]+,?\s*)?)?(?:(?:ул\.|бул\.|ж\.?\s?к\.|кв\.|бл\.)\s*[^;\n]{0,80}?(?:№\s*\d+\s*[А-Яа-я]?|\d+\s*[А-Яа-я]?)(?:\s*,?\s*(?:бл|вх|ет|ап)\.?\s*№?\s*[\dА-Яа-я]{1,4})*)/giu;
const W = [2, 4, 8, 5, 10, 9, 7, 3, 6];
const validEgn = (e) => {
  let m = +e.slice(2, 4); const d = +e.slice(4, 6);
  if (m > 40) m -= 40; else if (m > 20) m -= 20;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  return (W.reduce((a, w, i) => a + w * +e[i], 0) % 11) % 10 === +e[9];
};
// ЕГН без етикет веднага след име от три думи
const NAMED = /([A-ZА-Я][a-zа-яA-ZА-Я]+\s+[A-ZА-Я][a-zа-яA-ZА-Я]+\s+[A-ZА-Я][a-zа-яA-ZА-Я-]+,?\s+)(\d{10})(?!\d)/gu;

export function clean(s) {
  if (typeof s !== "string" || !/\d{6}|раждане|роден|адрес/i.test(s)) return s;
  const r = s.replace(ADDR, "$1[скрито]").replace(LABELLED, "").replace(BIRTH, " ").replace(NAMED, (all, pre, e) => (validEgn(e) ? pre.replace(/,?\s+$/, "") : all));
  if (r === s) return s;
  return r.replace(/[ \t]{2,}/g, " ").replace(/,\s*,/g, ",").replace(/,(?=[^\s\d])/g, ", ");
}
function walk(v, stat) {
  if (typeof v === "string") { const c = clean(v); if (c !== v) stat.n++; return c; }
  if (Array.isArray(v)) return v.map((x) => walk(x, stat));
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) { const ck = clean(k); if (ck !== k) stat.n++; const val = walk(v[k], stat); o[ck] = Array.isArray(o[ck]) && Array.isArray(val) ? [...o[ck], ...val] : val; } // ЕГН понякога е и в ключа (имена в tr/people.json)
    return o;
  }
  return v;
}

let files = 0, fields = 0;
function doFile(p) {
  const raw = readFileSync(p, "utf8");
  if (!/ЕГН|ЛНЧ|раждане|роден|\d{10}|постоянен адрес|настоящ адрес/i.test(raw)) return;
  const stat = { n: 0 };
  const out = walk(JSON.parse(raw), stat);
  if (stat.n) { writeFileSync(p, JSON.stringify(out)); files++; fields += stat.n; }
}
for (const d of dirs) {
  if (!existsSync(d)) continue;
  const st = statSync(d);
  if (st.isFile()) { doFile(d); continue; }
  const walkDir = (dir) => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) walkDir(p); else if (f.endsWith(".json")) doFile(p); } };
  walkDir(d); // и подпапките (tr-links/eik, local/officials …)
}
console.log(`Скрити лични данни (ЕГН, дати на раждане): ${fields} полета в ${files} файла`);
