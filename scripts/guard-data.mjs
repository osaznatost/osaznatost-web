// Пазач срещу подменени или изчезнали данни: преди commit сравнява всеки променен JSON файл в data/
// с последната версия в git. Ако броят на записите (най-големият масив или броят ключове) падне рязко,
// потокът спира, вместо да запише. Така грешка в източника, временно празен отговор или опит
// да ни се „подхвърлят“ фалшиви данни не изтриват това, което вече имаме.
// Изключение: GUARD_OK=1 (ръчно, когато намалението е нарочно).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const MAX_DROP = Number(process.env.GUARD_MAX_DROP ?? 0.3); // спираме при спад над 30%
const MIN = 50;
const QUEUE = /^data\/tr\/priority(-[^/]*)?\.json$|^data\/bse\/(book|today)\.json$/; // + снимки на борсата за деня (книгата и сделките на деня естествено се свиват) // опашки за четене: естествено намаляват, когато фирмите вече са прочетени // малките файлове не ги пазим (естествено се менят много)
if (process.env.GUARD_OK === "1") { console.log("Пазач: изключен ръчно (GUARD_OK=1)"); process.exit(0); }

const sh = (args) => { try { return execFileSync("git", args, { maxBuffer: 1 << 30 }).toString(); } catch { return null; } };
const files = (sh(["diff", "--cached", "--name-only", "--diff-filter=M", "--", "data"]) ?? "").split("\n").filter((f) => f.endsWith(".json") && !QUEUE.test(f));
// Мярка за обем: най-големият масив или обект до дълбочина 2 (напр. rows, items, decisions, munis).
function size(x, d = 0) {
  if (Array.isArray(x)) return Math.max(x.length, ...(d < 1 ? x.slice(0, 50).map((y) => size(y, d + 1)) : [0]));
  if (x && typeof x === "object") { const v = Object.values(x); return Math.max(v.length, ...(d < 2 ? v.map((y) => size(y, d + 1)) : [0])); }
  return 0;
}
const bad = [];
// Лични данни: никога не записваме ЕГН/ЛНЧ с цифри (скриват се от scripts/redact-*.mjs преди това).
{
  const all = (sh(["diff", "--cached", "--name-only", "--diff-filter=AM", "--", "data", "content"]) ?? "").split("\n").filter((f) => /\.(json|md|txt)$/.test(f));
  const EGN = /(?:ЕГН|ЛНЧ|Е\.Г\.Н\.)\s*[:\-–—№.]*\s*\d{6}/iu;
  for (const f of all) { if (existsSync(f) && EGN.test(readFileSync(f, "utf8"))) bad.push(`${f}: съдържа ЕГН/ЛНЧ — пуснете scripts/redact-personal.mjs`); }
}
for (const f of files) {
  if (!existsSync(f)) continue;
  const old = sh(["show", `HEAD:${f}`]);
  if (!old) continue;
  let a, b;
  try { a = size(JSON.parse(old)); b = size(JSON.parse(readFileSync(f, "utf8"))); } catch { bad.push(`${f}: новият файл не е валиден JSON`); continue; }
  if (a >= MIN && b < a * (1 - MAX_DROP)) bad.push(`${f}: записите падат от ${a} на ${b}`);
}
// Изтрити файлове с данни също са съмнителни
const del = (sh(["diff", "--cached", "--name-only", "--diff-filter=D", "--", "data"]) ?? "").split("\n").filter((f) => f.endsWith(".json"));
if (del.length > 5) bad.push(`изтрити ${del.length} файла с данни (напр. ${del.slice(0, 3).join(", ")})`);
if (bad.length) {
  console.log("::error::Пазачът спря записа — данните изглеждат изчезнали или подменени:\n" + bad.join("\n"));
  process.exit(1);
}
console.log(`Пазач: ${files.length} променени файла, без рязък спад.`);
