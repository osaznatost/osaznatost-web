// Общо копие на таблиците с поръчки от Supabase, за нощните задачи и архива, за да не чете всяка цялата база.
// Пише $PROC_DUMP_DIR/<таблица>.jsonl.gz (всички колони). Пазят се в кеша на GitHub Actions (ключ proc-dump-*).
// Пълно сваляне: ако няма предишно копие, на 1-во число или при FULL=1. Иначе само редовете с imported_at
// след последния в копието (договори и анекси); възложителите и състоянието на вноса са малки и се свалят изцяло.
// TABLES=proc_buyers,... — само тези таблици. Нужни тайни: SUPABASE_URL, SUPABASE_SECRET_KEY. Само чете.
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync } from "node:fs";
import { createGunzip, createGzip } from "node:zlib";
import { createInterface } from "node:readline";

const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SECRET_KEY;
if (!URL_ || !KEY) throw new Error("Липсват SUPABASE_URL или SUPABASE_SECRET_KEY");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const DIR = process.env.PROC_DUMP_DIR || "/tmp/proc-dump";
const PAGE = 1000;
const WINDOW = Number(process.env.WINDOW_DAYS ?? 14);
const ALL = [["proc_contracts", "id", true], ["proc_annexes", "id", true], ["proc_buyers", "eik", false], ["proc_import_state", "feed", false]];
const ONLY = process.env.TABLES ? new Set(process.env.TABLES.split(/[ ,]+/)) : null;
const FULL = process.env.FULL === "1" || new Date().getUTCDate() === 1;
mkdirSync(DIR, { recursive: true });

async function get(path) {
  for (let a = 0; ; a++) {
    try {
      const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H, signal: AbortSignal.timeout(90000) });
      if (r.ok) return r.json();
      if (a >= 5) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    } catch (e) { if (a >= 5) throw e; }
    await new Promise((s) => setTimeout(s, 3000 * (a + 1)));
  }
}

async function* readOld(file) {
  if (!existsSync(file)) return;
  const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) if (line) yield JSON.parse(line);
}

for (const [t, key, incr] of ALL) {
  if (ONLY && !ONLY.has(t)) continue;
  const file = `${DIR}/${t}.jsonl.gz`;
  let since = null;
  if (incr && !FULL && existsSync(file)) {
    for await (const r of readOld(file)) if (r.imported_at && (!since || r.imported_at > since)) since = r.imported_at;
  }
  // нови/променени редове (при пълно сваляне — всички), по ключ
  const fresh = new Map();
  if (since) {
    // Обновени редове (imported_at не се сменя при повторен внос) — по индекса на датата: договорите с дата на договора (анексите — с дата на публикуване) от последните
    // WINDOW дни, плюс тези след последния внос. Изпуснатото (стари дати, внесени късно) се хваща при
    // пълното сваляне на 1-во число.
    const from = new Date(Date.parse(since) - WINDOW * 864e5).toISOString().slice(0, 10);
    const dcol = t === "proc_contracts" ? "contract_date" : "published_at";
    for (let off = 0; ; off += PAGE) {
      const rows = await get(`${t}?select=*&${dcol}=gte.${from}&order=${dcol}.desc,${key}.asc&limit=${PAGE}&offset=${off}`);
      for (const r of rows) fresh.set(r[key], r);
      if (rows.length < PAGE) break;
    }
    // Новите редове по imported_at (индекс от 14.12.2026) — хваща и внесените късно със стари дати.
    for (let off = 0; ; off += PAGE) {
      const rows = await get(`${t}?select=*&imported_at=gt.${encodeURIComponent(since)}&order=imported_at.asc,${key}.asc&limit=${PAGE}&offset=${off}`);
      for (const r of rows) fresh.set(r[key], r);
      if (rows.length < PAGE) break;
    }
  } else for (let last = null; ;) {
    const rows = await get(`${t}?select=*&order=${key}.asc&limit=${PAGE}${last != null ? `&${key}=gt.${encodeURIComponent(last)}` : ""}`);
    for (const r of rows) fresh.set(r[key], r);
    if (rows.length < PAGE) break;
    last = rows.at(-1)[key];
  }
  const tmp = `${file}.new`, gz = createGzip(), out = createWriteStream(tmp);
  gz.pipe(out);
  let n = 0;
  if (since) for await (const r of readOld(file)) if (!fresh.has(r[key])) { gz.write(JSON.stringify(r) + "\n"); n++; }
  for (const r of fresh.values()) { gz.write(JSON.stringify(r) + "\n"); n++; }
  gz.end(); await new Promise((r) => out.on("finish", r));
  renameSync(tmp, file);
  console.log(`${t}: ${since ? `+${fresh.size} нови след ${since}` : `пълно сваляне ${fresh.size}`}, общо ${n} реда`);
}
