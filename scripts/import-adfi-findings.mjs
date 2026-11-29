// Какво е установила АДФИ: чете PDF-ите на докладите (data/adfi.json) и вади основното —
// уникалните номера на проверените поръчки (УНП), актовете за нарушения (АУАН), установените нарушения,
// вредите и дали има сезиране на прокуратурата. Текстът е от самия PDF; ако е сканиран — разпознаване (OCR) с tesseract.
// Учтиво: 1 PDF на ~3 с; кеш в data/adfi-findings.json (прочетените не се четат пак). Нужно: pdftotext, pdftoppm, tesseract (+bul).
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const MINUTES = Number(process.env.MINUTES ?? 50), OCR_PAGES = Number(process.env.OCR_PAGES ?? 40), T0 = Date.now();
const OUT = "data/adfi-findings.json";
const F = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { items: {} };
const A = JSON.parse(readFileSync("data/adfi.json", "utf8")).items;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (s) => Number(String(s).replace(/[\s ]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

function analyse(t) {
  const flat = t.replace(/-\n/g, "").replace(/\s+/g, " ");
  const unps = [...new Set([...flat.matchAll(/\b(\d{5}-\d{4}-\d{4})\b/g)].map((m) => m[1]))];
  const auan = new Set([...flat.matchAll(/Акт за установяване на административно\s*нарушение\s*(?:№|N|Но|Хо|Жо|Мо)?\s*([\dА-Я-]+\/[\d.]+)/gi)].map((m) => m[1])).size
    || (flat.match(/Акт за установяване на административно\s*нарушение/gi) ?? []).length;
  const violations = (flat.match(/с което е нарушил|с което са нарушени|е допуснал нарушение|е нарушена разпоредбата|в нарушение на чл\./gi) ?? []).length;
  const damages = [...flat.matchAll(/(?:вреди?|вредата)[^.]{0,120}?(?:в размер на|на стойност|възлизащ[аи]? на)\s*([\d\s ]+(?:[.,]\d{2})?)\s*(лв|лева|евро|EUR)/gi)].map((m) => ({ v: num(m[1]), cur: /евро|EUR/i.test(m[2]) ? "EUR" : "BGN" })).filter((x) => x.v > 0);
  const prosecutor = /(?:изпрат|сезира|уведом)[а-я]*\s+(?:на\s+)?(?:[А-Яа-я]+\s+){0,3}прокуратура/i.test(flat);
  const clean = /не са установени нарушения|не се установиха нарушения|не установи нарушения/i.test(flat) && !violations && !auan;
  return { unps, auan, violations, damages: damages.slice(0, 10), prosecutor, clean };
}

let n = 0, ocr = 0, fail = 0;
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
    if (t.replace(/\s/g, "").length < 200 * Math.max(1, pages) * 0.3) {
      // сканиран документ: разпознаване на първите OCR_PAGES страници
      execFileSync("pdftoppm", ["-r", "150", "-gray", "-png", "-l", String(OCR_PAGES), join(dir, "a.pdf"), join(dir, "p")]);
      t = "";
      for (let i = 1; i <= Math.min(pages, OCR_PAGES); i++) {
        const f = [join(dir, `p-${i}.png`), join(dir, `p-${String(i).padStart(2, "0")}.png`), join(dir, `p-${String(i).padStart(3, "0")}.png`)].find(existsSync);
        if (f) t += execFileSync("tesseract", [f, "-", "-l", "bul"], { stdio: ["ignore", "pipe", "ignore"] }).toString() + "\n";
      }
      byOcr = true; ocr++;
    }
    F.items[a.url] = { pages, ocr: byOcr, ...analyse(t) };
    if (++n % 25 === 0) writeFileSync(OUT, JSON.stringify(F));
  } catch (e) { fail++; console.log(`грешка ${a.no}: ${e.message.slice(0, 120)}`); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
F.updated = new Date().toISOString().slice(0, 10);
writeFileSync(OUT, JSON.stringify(F));
const v = Object.values(F.items);
console.log(`Прочетени сега: ${n} (OCR: ${ocr}, грешки: ${fail}); общо ${v.length} от ${A.length}; с АУАН: ${v.filter((x) => x.auan).length}; с вреди: ${v.filter((x) => x.damages.length).length}; към прокуратурата: ${v.filter((x) => x.prosecutor).length}`);
