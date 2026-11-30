// Население по постоянен и настоящ адрес (ГРАО, ЕСГРАОН): годишните таблици tadr-ГГГГ.txt от 1998 г.
// Това са регистрираните адреси, не преброяването: заминалите в чужбина често остават с адрес в България,
// затова числата са по-високи от тези на НСИ. Показваме ги като динамика, с изрично обяснение.
// → data/population/<код на общината>.json: { years, perm, curr, settlements: { ЕКАТТЕ: { perm, curr } } }
//   и data/population/index.json: { years, source, unmatched }.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const BASE = "https://www.grao.bg";
const dec = new TextDecoder("windows-1251");
const get = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA } }); if (r.ok) return dec.decode(new Uint8Array(await r.arrayBuffer())); if (r.status === 404) return null; } catch {} await new Promise((s) => setTimeout(s, 2000 * (i + 1))); } return null; };

// Старите таблици пишат „Ь“ вместо „Ъ“ (ГЬРМЕН); в българския „Ь“ стои само пред „О“.
const norm = (s) => String(s).toUpperCase().replace(/Ѝ/g, "И").replace(/Ь(?!О)/g, "Ъ").replace(/[^А-ЯA-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const places = JSON.parse(readFileSync("data/places.json", "utf8"));
const OBL = { "СОФИЙСКА": "СОФИЯ", "СОФИЯ СТОЛИЦА": "СОФИЯ СТОЛИЦА", "СОФИЯ (СТОЛИЦА)": "СОФИЯ СТОЛИЦА" };
const munis = new Map(); // "ОБЛАСТ|ОБЩИНА" → { code, settlements: Map(name → [ekatte]) }
for (const o of places.oblasts) for (const m of o.municipalities) {
  const sm = new Map();
  for (const [ek, name, kind] of m.settlements) { const k = norm(name); sm.set(k, [...(sm.get(k) ?? []), [ek, kind]]); }
  munis.set(`${norm(o.name)}|${norm(m.name)}`, { code: m.code, sm });
}
const muniAlias = { "ВЪЛЧИДОЛ": "ВЪЛЧИ ДОЛ", "ДОБРИЧКА": "ДОБРИЧ СЕЛСКА", "ДОБРИЧ ГРАД": "ДОБРИЧ", "ДОБРИЧ": "ДОБРИЧ", "БОБОВДОЛ": "БОБОВ ДОЛ" };
const findMuni = (obl, mun) => {
  const o = OBL[obl] ?? obl, m = norm(muniAlias[mun] ?? mun);
  const exact = munis.get(`${norm(o)}|${m}`) ?? [...munis.entries()].find(([k]) => k.endsWith(`|${m}`) && k.startsWith(norm(o).split(" ")[0]))?.[1];
  if (exact) return exact;
  const any = [...munis.entries()].filter(([k]) => k.endsWith(`|${m}`)); // общината е сменила областта (напр. Кнежа)
  return any.length === 1 ? any[0][1] : null;
};

const tables = await get(`${BASE}/tables.html`);
const files = [...new Set((tables ?? "").match(/tna\/tadr-?\d{4}\.txt/g) ?? [])].map((f) => [Number(f.match(/\d{4}/)[0]), f]).sort((a, b) => a[0] - b[0]);
if (!files.length) throw new Error("Няма списък с таблиците на ГРАО");
const years = files.map(([y]) => y);
const out = new Map(); // code → { perm:{}, curr:{}, s: Map(ek → {perm:{}, curr:{}}) }
const unmatched = new Set();
for (const [y, f] of files) {
  const t = await get(`${BASE}/${f}`);
  if (!t) { console.log(`${y}: няма файл`); continue; }
  let cur = null, nM = 0, obl = null;
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.trim().replace(/!/g, "|");
    const h = line.match(/област\s+(.+?)\s+община\s+(.+?)\s*$/i);
    // по-старият формат (до 2005 г.): „ОБЛАСТ:X“ и на следващия ред „ОБЩИНА:Y“
    const ho = line.match(/^ОБЛАСТ:\s*(\S.*?)\s{2,}/) ?? line.match(/^ОБЛАСТ:\s*(\S.*)$/);
    if (ho) { obl = ho[1].trim(); continue; }
    const hm = line.match(/^ОБЩИНА:\s*(\S.*?)(\s{2,}|$)/);
    const hh = h ? [h[1], h[2]] : hm && obl ? [obl, hm[1]] : null;
    if (hh) { cur = findMuni(norm(hh[0]), norm(hh[1])); if (!cur) unmatched.add(`${hh[0]} / ${hh[1]}`); else nM++; continue; }
    if (!cur || !line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((x) => x.trim());
    const nums = cells.slice(1).map((x) => (/^\d+$/.test(x) ? Number(x) : null));
    if (nums.length < 2 || nums.some((x) => x == null)) continue;
    const name = cells[0];
    const perm = nums[0], curr = nums.length >= 8 ? nums[4] : nums[1];
    const o = out.get(cur.code) ?? { perm: {}, curr: {}, s: new Map(), sumP: {}, sumC: {} }; out.set(cur.code, o);
    // „ВСИЧКО ЗА ОБЛАСТТА“ / за страната стоят след последната община на областта — не са на общината.
    if (/^ВСИЧКО/.test(name)) { if (!/ОБЛАСТ|СТРАНА|РЕПУБЛИКА/i.test(name) && o.perm[y] == null) { o.perm[y] = perm; o.curr[y] = curr; } continue; }
    if (/^(ОБЩО|ОБЛАСТ)/i.test(name)) continue;
    if (/^(ГР|С|МАН|К|В)\./.test(name)) { o.sumP[y] = (o.sumP[y] ?? 0) + perm; o.sumC[y] = (o.sumC[y] ?? 0) + curr; } // сбор на всички редове (за годините без ред „ВСИЧКО“)
    const m = name.match(/^(ГР|С|МАН|К|В)\.?\s*(.+)$/);
    if (!m) continue;
    const want = m[1] === "ГР" ? 0 : 1;
    const cands = cur.sm.get(norm(m[2])) ?? [];
    const hit = cands.length === 1 ? cands[0] : cands.find(([, k]) => k === want);
    if (!hit) { unmatched.add(`${cur.code}: ${name}`); continue; }
    const s = o.s.get(hit[0]) ?? { perm: {}, curr: {} }; o.s.set(hit[0], s);
    s.perm[y] = perm; s.curr[y] = curr;
  }
  console.log(`${y}: ${nM} общини`);
  await new Promise((s) => setTimeout(s, 1500));
}
// Години без ред „ВСИЧКО ЗА ОБЩИНАТА“ (старият формат): сбор на населените места.
for (const o of out.values()) for (const y of years) if (o.perm[y] == null && o.sumP[y] != null) { o.perm[y] = o.sumP[y]; o.curr[y] = o.sumC[y]; }
mkdirSync("data/population", { recursive: true });
const arr = (o) => years.map((y) => o[y] ?? null);
for (const [code, o] of out) {
  writeFileSync(`data/population/${code}.json`, JSON.stringify({ years, perm: arr(o.perm), curr: arr(o.curr), settlements: Object.fromEntries([...o.s].map(([ek, s]) => [ek, { perm: arr(s.perm), curr: arr(s.curr) }])) }));
}
writeFileSync("data/population/index.json", JSON.stringify({ years, updated: new Date().toISOString().slice(0, 10), source: `${BASE}/tables.html`, munis: out.size, unmatchedMunis: [...unmatched].filter((x) => x.includes(" / ")), unmatched: [...unmatched].filter((x) => !x.includes(" / ")).slice(0, 300) }, null, 1));
console.log(`Общини: ${out.size}; несъвпаднали: ${unmatched.size}`);
