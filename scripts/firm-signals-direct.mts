// Като build-firm-signals.mjs, но смята направо в Node (същият код lib/firmSignals.ts), без да минава през сайта:
// по-бързо и без лимитите на Cloudflare Workers. Пуска се с: npx tsx scripts/firm-signals-direct.mts
// Нужно: NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (от тайните в GitHub).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { firmSignals } from "@/lib/firmSignals";

const MINUTES = Number(process.env.MINUTES ?? 50), DAYS = Number(process.env.DAYS ?? 7), PAR = Number(process.env.PAR ?? 4);
const T0 = Date.now(), today = new Date().toISOString().slice(0, 10);
const OUT = "data/proc/firm-signals";
mkdirSync(OUT, { recursive: true });
const J = (p: string) => JSON.parse(readFileSync(p, "utf8"));

const eiks = new Set<string>();
const FIRST = (process.env.FIRST ?? "").split(",").filter(Boolean);
for (const c of FIRST) if (existsSync(`data/proc/place-suppliers/${c}.json`)) for (const s of J(`data/proc/place-suppliers/${c}.json`).slice(0, 30)) if (/^\d{9,13}$/.test(s.eik)) eiks.add(s.eik);
const lists = readdirSync("data/proc/place-suppliers").map((f) => J(`data/proc/place-suppliers/${f}`).slice(0, 20));
for (let i = 0; i < 20; i++) for (const L of lists) if (L[i] && /^\d{9,13}$/.test(L[i].eik)) eiks.add(L[i].eik);
if (existsSync("data/tr-links/by-firm")) for (const f of readdirSync("data/tr-links/by-firm")) for (const e of Object.keys(J(`data/tr-links/by-firm/${f}`))) eiks.add(e);

const shards: Record<string, Record<string, [number, number, string[], string]>> = {};
const load = (k: string) => (shards[k] ??= existsSync(`${OUT}/${k}.json`) ? J(`${OUT}/${k}.json`) : {});
const old = (e: string) => { const x = load(e.slice(0, 2))[e]; return !x || !x[3] || (Date.parse(today) - Date.parse(x[3])) / 864e5 >= DAYS; };
const todo = [...eiks].filter(old);
console.log(`фирми: ${eiks.size}, за обновяване: ${todo.length}`);

const fresh: Record<string, [number, number, string[], string]> = {};
let done = 0, fail = 0;
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), ms))]);
async function worker() {
  while (todo.length && (Date.now() - T0) / 60e3 < MINUTES) {
    const e = todo.shift()!;
    try {
      const r = await withTimeout(firmSignals(e), 120000);
      fresh[e] = load(e.slice(0, 2))[e] = [r.sigs.length, r.sigs.filter((s) => s.level === "high").length, r.sigs.map((s) => `${s.kind}:${s.n}:${s.level}`), today];
      done++;
    } catch (err) { fail++; if (fail <= 5) console.log(`грешка ${e}: ${(err as Error).message}`); }
    if (done && done % 500 === 0) console.log(`… ${done}`);
  }
}
await Promise.all(Array.from({ length: PAR }, worker));
writeFileSync(process.env.NEW_FILE ?? "/tmp/firm-signals-new.json", JSON.stringify(fresh));
console.log(`Готово: ${done} обновени, ${fail} неуспешни, остават ${todo.length}`);
process.exit(0);
