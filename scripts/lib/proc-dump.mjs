// Чете общото копие от scripts/proc-dump.mjs, ако го има ($PROC_DUMP_DIR, по подразбиране /tmp/proc-dump).
// readDump("proc_contracts", ["id", "buyer_eik"]) → масив само с тези полета, или null (тогава задачата чете базата).
import { createReadStream, existsSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";

const DIR = process.env.PROC_DUMP_DIR || "/tmp/proc-dump";

export async function readDump(table, cols) {
  const file = `${DIR}/${table}.jsonl.gz`;
  if (process.env.NO_PROC_DUMP || !existsSync(file)) return null;
  const out = [];
  const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    const r = JSON.parse(line);
    if (!cols) { out.push(r); continue; }
    const o = {};
    for (const c of cols) o[c] = r[c] ?? null;
    out.push(o);
  }
  // по ключ, както при четене от базата
  const key = table === "proc_buyers" ? "eik" : table === "proc_import_state" ? "feed" : "id";
  out.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0));
  console.log(`${table}: ${out.length} реда от общото копие`);
  return out;
}
