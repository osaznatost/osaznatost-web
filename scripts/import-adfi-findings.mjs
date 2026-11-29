// Какво е установила АДФИ: чете PDF-ите на докладите (data/adfi.json) и вади основното —
// уникалните номера на проверените поръчки (УНП), актовете за нарушения (АУАН), установените нарушения,
// вредите и дали има сезиране на прокуратурата. Текстът е от самия PDF; ако е сканиран — разпознаване (OCR) с tesseract.
// Учтиво: 1 PDF на ~3 с; кеш в data/adfi-findings.json (прочетените не се четат пак). Нужно: pdftotext, pdftoppm, tesseract (+bul).
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
import { tmpdir } from "node:os";
import { join } from "node:path";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const MINUTES = Number(process.env.MINUTES ?? 50), HEAD = Number(process.env.HEAD ?? 6), TAIL = Number(process.env.TAIL ?? 10), T0 = Date.now();
const OUT = "data/adfi-findings.json";
const F = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { items: {} };
const A = JSON.parse(readFileSync("data/adfi.json", "utf8")).items;
// версия 2: проверка за „счупен“ текстов слой — прочетените без OCR и без находки се четат отново
for (const [u, x] of Object.entries(F.items)) if (!x.v && !x.ocr && !x.auan && !x.violations) delete F.items[u];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (s) => Number(String(s).replace(/[\s ]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

function analyse(t) {
  const flat = t.replace(/-\n/g, "").replace(/\s+/g, " ");
  const unps = [...new Set([...flat.matchAll(/\b(\d{5}-\d{4}-\d{4})\b/g)].map((m) => m[1]))];
  const auan = new Set([...flat.matchAll(/Акт за установяване на административно\s*нарушение\s*(?:№|N|Но|Хо|Жо|Мо)?\s*([\dА-Я-]+\/[\d.]+)/gi)].map((m) => m[1])).size
    || (flat.match(/Акт за установяване на административно\s*нарушение/gi) ?? []).length;
  const violations = (flat.match(/с което е нарушил|с което са нарушени|е допуснал нарушение|е нарушена разпоредбата|в нарушение на чл\./gi) ?? []).length;
  const damages = [...flat.matchAll(/(?:вред[аи]?|вредата|вредите|щет[аи])[^.]{0,160}?(?:в размер на|на стойност|възлизащ[аи]? на)\s*([\d\s ]+(?:[.,]\d{2})?)\s*(лв|лева|евро|EUR)/gi)].map((m) => ({ v: num(m[1]), cur: /евро|EUR/i.test(m[2]) ? "EUR" : "BGN" })).filter((x) => x.v > 0);
  const prosecutor = /(?:изпрат|сезира|уведом)[а-я]*\s+(?:на\s+)?(?:[А-Яа-я]+\s+){0,3}прокуратура/i.test(flat);
  const clean = /не са установени нарушения|не се установиха нарушения|не установи нарушения/i.test(flat) && !violations && !auan;
  return { unps, auan, violations, damages: damages.slice(0, 10), prosecutor, clean };
}

let n = 0, ocr = 0, fail = 0;
// предпазител: каквото е прочетено, се записва и при прекалено дълъг документ
setTimeout(() => { F.updated = new Date().toISOString().slice(0, 10); writeFileSync(OUT, JSON.stringify(F)); console.log(`Спрях по време: ${n} прочетени`); process.exit(0); }, (MINUTES + 8) * 60e3).unref();
for (const a of A) {
  if ((Date.now() - T0) / 60e3 > MINUTES) break;
  if (F.items[a.url]) continue;
  const dir = mkdtempSync(join(tmpdir(), "adfi-"));
  try {
    await sleep(3000);
    const r = await fetch(a.url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(120000) });
    if (!r.ok) { fail++; continue; }
    writeFileSync(join(dir, "a.pdf"), Buffer.from(await r.arrayBuffer()));
    execFileSync("pdftotext", ["-q", join(dir, "a.pdf"), join(dir, "a.txt")]);
    let t = readFileSync(join(dir, "a.txt"), "utf8");
    const pages = Number((execFileSync("pdfinfo", [join(dir, "a.pdf")]).toString().match(/Pages:\s+(\d+)/) ?? [])[1] ?? 0);
    let byOcr = false;
    // без текстов слой или с „счупен“ текст (букви, но не кирилица) → разпознаване (OCR)
    const letters = (t.match(/\p{L}/gu) ?? []).length, cyr = (t.match(/[\u0400-\u04FF]/g) ?? []).length;
    if (letters < 150 * Math.max(1, pages) || cyr / Math.max(1, letters) < 0.5) {
      // първите страници (съдържание, проверени поръчки) и последните (констатации, актове, заключение)
      const want = [...new Set([...Array.from({ length: Math.min(pages, HEAD) }, (_, i) => i + 1), ...Array.from({ length: Math.min(pages, TAIL) }, (_, i) => pages - i)])].filter((x) => x >= 1 && x <= pages).sort((a, b) => a - b);
      const texts = new Array(want.length).fill("");
      let k = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (k < want.length) {
          const i = k++, pg = want[i], base = join(dir, `p${pg}`);
          try {
            await run("pdftoppm", ["-r", "150", "-gray", "-png", "-f", String(pg), "-l", String(pg), "-singlefile", join(dir, "a.pdf"), base], { timeout: 120000 });
            texts[i] = (await run("tesseract", [`${base}.png`, "-", "-l", "bul"], { maxBuffer: 1 << 24, timeout: 180000, env: { ...process.env, OMP_THREAD_LIMIT: "1" } })).stdout;
          } catch { /* страницата се пропуска */ }
        }
      }));
      t = texts.join("\n");
      byOcr = true; ocr++;
    }
    F.items[a.url] = { v: 2, pages, ocr: byOcr, ...analyse(t) };
    if (++n % 25 === 0) writeFileSync(OUT, JSON.stringify(F));
  } catch (e) { fail++; console.log(`грешка ${a.no}: ${e.message.slice(0, 120)}`); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
F.updated = new Date().toISOString().slice(0, 10);
writeFileSync(OUT, JSON.stringify(F));
const v = Object.values(F.items);
console.log(`Прочетени сега: ${n} (OCR: ${ocr}, грешки: ${fail}); общо ${v.length} от ${A.length}; с АУАН: ${v.filter((x) => x.auan).length}; с вреди: ${v.filter((x) => x.damages.length).length}; към прокуратурата: ${v.filter((x) => x.prosecutor).length}`);
