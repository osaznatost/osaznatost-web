// Търси страниците с решения на общинските съвети: опитва домейни, после обхожда до 3 нива по връзки „общински съвет/решения/протоколи“.
import { readFileSync, writeFileSync } from "fs";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const { chromium } = await import("playwright");
const br = await chromium.launch(); const ctx = await br.newContext({ userAgent: UA });
const L = JSON.parse(readFileSync(process.argv[2], "utf8"));
const TR = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sht",ъ:"a",ь:"y",ю:"yu",я:"ya"," ":"-" };
const tr = (s) => [...s.toLowerCase()].map((c) => TR[c] ?? c).join("");
const KEY = /общински съвет|obshtinski|municipal-council|решени|reshen|протокол|protokol|заседани|zasedan|obs\b|council|мандат/i;
const DOC = /\.(pdf|docx?|rtf|odt|zip|rar)(\?|$)|wcm\/connect|download|getfile|attachment/i;
async function load(u) { const pg = await ctx.newPage(); try { const r = await pg.goto(u, { waitUntil: "domcontentloaded", timeout: 30000 }); await pg.waitForTimeout(1500); const url = pg.url(); const links = await pg.$$eval("a[href]", (as) => as.map((a) => [a.href, (a.innerText || a.title || "").replace(/\s+/g, " ").trim().slice(0, 120)])); const text = await pg.evaluate(() => document.body?.innerText ?? ""); return { ok: (r?.status() ?? 0) < 400, url, links, text }; } catch (e) { return { ok: false, err: e.message.slice(0, 60) }; } finally { await pg.close(); } }
const EXTRA = JSON.parse(process.env.EXTRA ?? "{}");
const out = {};
async function hunt([code, name, url]) {
  const s = tr(name), s2 = s.replace(/y/g, "i"), s3 = s.replace(/-/g, ""); const cands = [...new Set([url, ...(EXTRA[code] ?? []), `https://www.${s}.bg/`, `https://${s}.bg/`, `https://www.${s2}.bg/`, `https://www.${s3}.bg/`, `https://${s}.egov.bg/`, `https://${s}.org/`, `https://www.${s}.org/`, `https://obshtina-${s}.bg/`, `https://www.obshtina${s3}.bg/`, `https://${s}-bg.com/`])].filter(Boolean);
  let home = null;
  for (const c of cands) { const r = await load(c); if (r.ok && r.links?.length > 10) { home = r; break; } }
  if (!home) { out[code] = { name, err: "няма сайт" }; console.log(code, name, "НЯМА САЙТ"); return; }
  const host = new URL(home.url).host.replace(/^www\./, ""); const seen = new Set([home.url]); const q = [[home, 0]]; const found = [];
  while (q.length && seen.size < 40) {
    const [p, d] = q.shift();
    const docs = p.links.filter(([h, t]) => DOC.test(h) && /решени|протокол|reshen|protok|заседани|№/i.test(t + h)).length;
    const nres = (p.text.match(/Решение\s*№|РЕШЕНИЕ\s*№/g) ?? []).length;
    if (docs + nres >= 5) found.push({ url: p.url, docs, nres, d });
    if (d >= 3) continue;
    for (const [h, t] of p.links) {
      let u; try { u = new URL(h); } catch { continue; }
      const k = u.href.split("#")[0];
      if (u.host.replace(/^www\./, "") !== host || seen.has(k) || DOC.test(h)) continue;
      let path = u.pathname + u.search; try { path = decodeURIComponent(path); } catch {}
      if (!KEY.test(t + " " + path)) continue;
      seen.add(k); const r = await load(k); if (r.ok) q.push([r, d + 1]);
    }
  }
  found.sort((a, b) => b.docs + b.nres - (a.docs + a.nres));
  out[code] = { name, home: home.url, found: found.slice(0, 6) };
  console.log(code, name, home.url, found.length ? found.slice(0, 3).map((f) => `${f.url} [${f.docs}д/${f.nres}р]`).join(" ; ") : "— нищо");
}
const Q = [...L]; await Promise.all([1, 2, 3, 4].map(async () => { while (Q.length) await hunt(Q.shift()); }));
writeFileSync("hunt.json", JSON.stringify(out, null, 1)); await br.close();
