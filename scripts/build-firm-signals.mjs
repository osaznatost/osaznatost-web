// Нощно обобщение на сигналите по фирма за значките в списъците („Кой печели най-много“ и др.).
// Пита самия сайт (/api/firm-signals) — същата сметка като карето в страницата на фирмата — за:
// първите 20 изпълнители във всяка община и всички фирми, свързани с длъжностни лица.
// Нужно: SITE_PASSWORD (вход в сайта). Обновява записите по-стари от DAYS дни, докато има време (MINUTES).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";

const BASE = process.env.BASE ?? "https://osaznatost.pavlin140.workers.dev";
const PW = process.env.SITE_PASSWORD;
if (!PW) throw new Error("Липсва SITE_PASSWORD");
const COOKIE = `osz_auth=${createHash("sha256").update(PW).digest("hex")}`;
const MINUTES = Number(process.env.MINUTES ?? 50), DAYS = Number(process.env.DAYS ?? 7);
const T0 = Date.now(), today = new Date().toISOString().slice(0, 10);
const OUT = "data/proc/firm-signals";
mkdirSync(OUT, { recursive: true });

const eiks = new Set();
// първо №1 на всяка община, после №2 и т.н. — така всяка община получава значки още от първото пускане
// FIRST=SFO07,… — тези общини изцяло най-напред
const FIRST = (process.env.FIRST ?? "").split(",").filter(Boolean);
for (const c of FIRST) if (existsSync(`data/proc/place-suppliers/${c}.json`)) for (const s of JSON.parse(readFileSync(`data/proc/place-suppliers/${c}.json`, "utf8")).slice(0, 30)) if (/^\d{9,13}$/.test(s.eik)) eiks.add(s.eik);
const lists = readdirSync("data/proc/place-suppliers").map((f) => JSON.parse(readFileSync(`data/proc/place-suppliers/${f}`, "utf8")).slice(0, 20));
for (let i = 0; i < 20; i++) for (const L of lists) if (L[i] && /^\d{9,13}$/.test(L[i].eik)) eiks.add(L[i].eik);
// след изпълнителите — всички фирми, свързани с длъжностни лица (пряко или през общ съдружник)
// (само тези с поръчки — останалите се смятат без сайта, scripts/firm-signals-offline.mts)
const sup = new Set();
for (const f of readdirSync("data/proc/supplier-totals")) for (const k of Object.keys(JSON.parse(readFileSync(`data/proc/supplier-totals/${f}`, "utf8")))) sup.add(k.replace(/\D/g, "").slice(0, 9));
if (existsSync("data/tr-links/by-firm")) for (const f of readdirSync("data/tr-links/by-firm")) for (const e of Object.keys(JSON.parse(readFileSync(`data/tr-links/by-firm/${f}`, "utf8")))) if (sup.has(e.slice(0, 9))) eiks.add(e);

const shards = {};
const load = (k) => (shards[k] ??= existsSync(`${OUT}/${k}.json`) ? JSON.parse(readFileSync(`${OUT}/${k}.json`, "utf8")) : {});
const old = (e) => { const x = load(e.slice(0, 2))[e]; return !x || !x[3] || (Date.parse(today) - Date.parse(x[3])) / 864e5 >= DAYS; };
const todo = [...eiks].filter(old);
console.log(`фирми: ${eiks.size}, за обновяване: ${todo.length}`);

let done = 0, fail = 0;
const fresh = {};
const batches = [];
for (const e of todo) batches.push([e]);
async function worker() {
  while (batches.length && (Date.now() - T0) / 60e3 < MINUTES) {
    const b = batches.shift();
    try {
      const r = await fetch(`${BASE}/api/firm-signals?eik=${b.join(",")}`, { headers: { Cookie: COOKIE, "User-Agent": "osaznatost-bot/1.0" }, signal: AbortSignal.timeout(150000) });
      if (!r.ok) { fail += b.length; continue; }
      const j = await r.json();
      for (const e of b) if (j[e]) { fresh[e] = load(e.slice(0, 2))[e] = [j[e].n, j[e].high, j[e].kinds, today]; done++; } else fail++;
    } catch { fail += b.length; }
    if (done % 100 === 0) for (const [k, v] of Object.entries(shards)) writeFileSync(`${OUT}/${k}.json`, JSON.stringify(v));
  }
}
await Promise.all([worker(), worker()]);
for (const [k, v] of Object.entries(shards)) writeFileSync(`${OUT}/${k}.json`, JSON.stringify(v));
// само новото от това пускане — за сливане след git pull (scripts/merge-firm-signals.mjs), без конфликти
writeFileSync(process.env.NEW_FILE ?? "/tmp/firm-signals-new.json", JSON.stringify(fresh));
console.log(`Готово: ${done} обновени, ${fail} неуспешни, остават ${batches.length}`);
