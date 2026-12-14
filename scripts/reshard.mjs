// Преди качване в Cloudflare: разделя големите файлове с данни на по-малки дялове само за Worker-а.
// Worker-ът има 128 MB памет, а един 8 MB JSON файл след разчитане заема в пъти повече. Скриптовете
// продължават да ползват едрите файлове (data/tr/NN.json и т.н.); сайтът в Workers чете фините (lib/data.ts: dataFine).
// Фините папки не се пазят в git (.gitignore), а се правят наново при всяко качване.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const J = (f) => JSON.parse(readFileSync(f, "utf8"));
let files = 0;
function split(srcDir, re, dstDir, keyOf) {
  if (!existsSync(srcDir)) return;
  rmSync(dstDir, { recursive: true, force: true });
  mkdirSync(dstDir, { recursive: true });
  const out = new Map();
  for (const f of readdirSync(srcDir).filter((x) => re.test(x))) {
    for (const [k, v] of Object.entries(J(`${srcDir}/${f}`))) {
      const s = keyOf(k);
      if (!out.has(s)) out.set(s, {});
      out.get(s)[k] = v;
    }
  }
  for (const [s, o] of out) { writeFileSync(`${dstDir}/${s}.json`, JSON.stringify(o)); files++; }
}
const md5 = (k) => createHash("md5").update(k).digest("hex").slice(0, 2);

split("data/tr", /^\d\d\.json$/, "data/tr3", (k) => k.slice(0, 3));
split("data/tr", /^people\.json$/, "data/tr-people", md5);
split("data/tr-hist", /^\d\d\.json$/, "data/tr-hist3", (k) => k.slice(0, 3));
split("data/tr-links/by-firm", /^\d{3}\.json$/, "data/tr-links/by-firm4", (k) => k.slice(0, 4));
console.log(`Фини дялове за Worker-а: ${files} файла`);
