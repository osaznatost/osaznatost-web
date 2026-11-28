// Слива резултатите от пускането (NEW_FILE) в data/proc/firm-signals след git pull — за да не се губят при едновременни записи.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
const fresh = JSON.parse(readFileSync(process.env.NEW_FILE ?? "/tmp/firm-signals-new.json", "utf8"));
const OUT = "data/proc/firm-signals"; mkdirSync(OUT, { recursive: true });
const by = {};
for (const [e, v] of Object.entries(fresh)) (by[e.slice(0, 2)] ??= {})[e] = v;
for (const [k, v] of Object.entries(by)) { const p = `${OUT}/${k}.json`; const sh = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {}; Object.assign(sh, v); writeFileSync(p, JSON.stringify(sh)); }
console.log(`Слети: ${Object.keys(fresh).length}`);
