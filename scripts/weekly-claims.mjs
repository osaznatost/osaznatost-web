// Седмична ръчна проверка на нечислови твърдения: събира заглавия с цитати на политици от медиите в „Новини“
// за последните 7 дни и отваря задача в GitHub Issues. Човек избира 1–3 твърдения и решава присъдата;
// готовата проверка се добавя в content/checks.json (claims) със източници. Скриптът не дава присъди.
const OUT = ["bta.bg", "bnr.bg", "bntnews.bg", "svobodnaevropa.bg", "capital.bg", "dnevnik.bg", "mediapool.bg", "factcheck.bg"];
const repo = process.env.GITHUB_REPOSITORY;
const H = { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" };
const api = async (p, init = {}) => { const r = await fetch(`https://api.github.com/repos/${repo}/${p}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
import { readFileSync } from "node:fs";
// Фамилии на депутати, министри и заместници + водачи извън парламента: заглавие с такова име е твърдение на политик.
// Депутати и министри: „Име Фамилия“ (честите фамилии сами по себе си дават фалшиви попадения); водачите: и само фамилия.
const SURN = new Set();
const addName = (n) => { const w = String(n ?? "").replace(/-.*$/, "").split(/\s+/).filter(Boolean); if (w.length >= 2 && w.at(-1).length > 3) SURN.add(`${w[0]} ${w.at(-1)}`); };
try { for (const m of JSON.parse(readFileSync("data/parliament-ns52.json", "utf8")).mps) addName(m.name); } catch {}
try { for (const m of JSON.parse(readFileSync("data/ministries.json", "utf8")).ministries) for (const l of m.leaders ?? []) addName(l.person); } catch {}
for (const n of ["Радев", "Йотова", "Борисов", "Пеевски", "Денков", "Желязков", "Костадинов", "Терзиев", "Главчев", "Нинова", "Христанов", "Кирил Петков", "Асен Василев", "Трифонов", "Манолова", "Атанас Атанасов", "Ивайло Мирчев", "Гюров", "Кутев"]) SURN.add(n);
const NOISE = /футбол|Формула|тенис|баскетбол|волейбол|мач\b|шампион|Евровизия|концерт|филм|спектакъл|изложба|театър|роман|„Златен глобус“|Златен глобус|Манчестър|Левски|ЦСКА|Лудогорец|Ботев|Олимпиакос|Snimka|Снимка на деня|катастроф|пожар|загина|убит|снеговалеж|тунел|летище/i;
const FOREIGN = /Тръмп|Путин|Нетаняху|Израел|Газа|Украйна|Русия|Китай|Иран|Си Цзинпин|Мелони|Курти|Турция|Тайван|САЩ|Испания|Германия|Франция|Естония|хутите|Рияд/i;
const NUM = /\d|пъти|процент|милиард|милион|хиляд/i;
const score = (t) => { const pol = [...SURN].some((n) => new RegExp(`(^|[^А-Яа-я])${n}([^А-Яа-я]|$)`).test(t)); return (pol ? 3 : 0) + (NUM.test(t) ? 2 : 0) + (/[„"«].{8,}[“"»]/.test(t) ? 1 : 0) - (FOREIGN.test(t) && !pol ? 3 : 0); };
const un = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").trim();

const since = Date.now() - 7 * 864e5;
const seen = new Set();
const items = [];
for (const d of OUT) {
  try {
    const r = await fetch(`https://news.google.com/rss/search?q=site:${d}+when:7d&hl=bg&gl=BG&ceid=BG:bg`, { headers: { "user-agent": "Mozilla/5.0 Osaznatost" } });
    const xml = await r.text();
    for (const [, it] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const title = un(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\s+-\s+[^-]*$/, "");
      const date = new Date(it.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? 0);
      const url = un(it.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? "");
      // цитат („…“ или "…") плюс глагол за твърдение — кандидат за проверка
      if (date.getTime() < since || seen.has(title)) continue;
      if (!/[„"«].{8,}[“"»]/.test(title) && !/(заяви|твърди|обяви|каза|според)/i.test(title) && !NUM.test(title)) continue;
      if (NOISE.test(title)) continue;
      seen.add(title);
      items.push({ title, url, date: date.toISOString().slice(0, 10), d });
    }
  } catch (e) { console.log(d, e.message); }
}
for (const x of items) x.s = score(x.title);
items.sort((a, b) => b.s - a.s || (a.date < b.date ? 1 : -1));
const good = items.filter((x) => x.s >= 3);
const list = good.slice(0, 25).map((x) => `- [ ] ${x.date} · ${x.d} · [${x.title.replace(/[[\]]/g, "")}](${x.url})`).join("\n");
const week = new Date().toISOString().slice(0, 10);
const body = `Кандидати за ръчна проверка на твърдения от седмицата до ${week}: ${good.length} заглавия с твърдение на български политик или с число (от ${items.length} с цитат или твърдение; без спорт, култура, произшествия и чужда политика). Първо са тези с политик и число.

**Как:** изберете 1–3 проверими твърдения (факт, който може да се сравни с документ или данни). Решението за присъдата е на човек. Готовата проверка се добавя в \`content/checks.json\` → \`claims\` със \`sources\`, по правилата в /metodologiya#fakt. Еднакъв подход към всички партии: ако седмицата е избрана от една страна, добавете и твърдение от друга, ако има проверимо.

${list || "Тази седмица няма намерени кандидати."}`;
await api("issues", { method: "POST", body: JSON.stringify({ title: `Седмична проверка на твърдения (${week})`, body, labels: [] }) });
console.log("кандидати:", items.length);
