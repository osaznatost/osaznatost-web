import { readFileSync } from "node:fs";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const T = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sht",ъ:"a",ь:"y",ю:"yu",я:"ya" };
const tr = (s) => s.toLowerCase().split("").map((c) => T[c] ?? (c === " " || c === "-" ? "" : c)).join("");
const missing = process.env.CODES.split(",");
const pl = JSON.parse(readFileSync("data/places.json", "utf8"));
const names = {}; for (const o of pl.oblasts) for (const m of o.municipalities) names[m.code] = m.name;
const get = async (u) => { try { const r = await fetch(u, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15000) }); if (!r.ok) return null; const t = await r.text(); return { url: r.url, t }; } catch { return null; } };
const links = (t, base) => [...t.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)].map((m) => { let h = m[1]; try { h = new URL(h, base).href; } catch {} return [h, m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()]; });
async function one(code) {
  const n = names[code], t = tr(n);
  const cands = [...new Set([`https://${t}.bg`, `https://www.${t}.bg`, `https://obshtina-${t}.bg`, `https://${t}.org`, `https://obs-${t}.bg`, `https://www.obshtina${t}.bg`, `https://${t}.egov.bg`])];
  let home = null;
  for (const c of cands) { home = await get(c); if (home && home.t.length > 3000 && /общин/i.test(home.t)) break; home = null; }
  if (!home) return `${code} ${n}: НЯМА САЙТ (${t})`;
  const L = links(home.t, home.url);
  const res = L.filter(([h, x]) => /решени/i.test(x) || /resheni|reshenia|resheniya/i.test(h)).slice(0, 4);
  const obs = L.filter(([h, x]) => /общински съвет/i.test(x) || /obs|savet|suvet|council/i.test(h)).slice(0, 3);
  let out = `${code} ${n}: ${home.url}`;
  const tries = [...res, ...obs].slice(0, 5);
  for (const [h, x] of tries) {
    const p = await get(h); if (!p) { out += `\n   ✗ ${h} | ${x.slice(0, 40)}`; continue; }
    const pl2 = links(p.t, p.url);
    const files = pl2.filter(([u]) => /\.(pdf|docx?|odt|zip|rar)\b|download|getfile|fid=|identifier=/i.test(u));
    const sub = pl2.filter(([u, x2]) => /решени|протокол|заседани/i.test(x2) && !/\.(pdf|docx?)/i.test(u));
    out += `\n   → ${p.url} | ${x.slice(0, 40)} | файлове ${files.length}, подстраници ${sub.length}`;
    for (const [u, x2] of files.slice(0, 3)) out += `\n       f ${u.slice(0, 140)} | ${x2.slice(0, 60)}`;
    for (const [u, x2] of sub.slice(0, 3)) out += `\n       s ${u.slice(0, 140)} | ${x2.slice(0, 60)}`;
    if (files.length > 5) break;
  }
  return out;
}
const res = [];
for (let i = 0; i < missing.length; i += 8) res.push(...(await Promise.all(missing.slice(i, i + 8).map(one))));
console.log(res.join("\n"));
