import { readFileSync } from "node:fs";
const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)", "Accept-Language": "bg" };
const list = JSON.parse(readFileSync("probe/rest.json", "utf8"));
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) }); return r.ok ? { url: r.url, html: await r.text() } : null; } catch { return null; } };
const cf = (hex) => { const k = parseInt(hex.slice(0, 2), 16); let s = ""; for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k); return s; };
const grab = (h, set) => {
  for (const m of h.matchAll(/data-cfemail="([0-9a-f]+)"/gi)) set.add(cf(m[1]).toLowerCase());
  for (const m of h.matchAll(/email-protection#([0-9a-f]+)/gi)) set.add(cf(m[1]).toLowerCase());
  const t = h.replace(/&#64;|&#x40;|\s*\[\s*(?:at|AT|ат)\s*\]\s*|\s*\(\s*(?:at|AT)\s*\)\s*/g, "@").replace(/&#46;/g, ".");
  for (const m of t.matchAll(/[a-z0-9][\w.+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:bg|com|net|org|eu|info)\b/gi)) set.add(m[0].toLowerCase());
};
let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length) { const x = list[i++]; const mails = new Set();
  if (x.site) {
    const home = await get(x.site);
    if (home) {
      grab(home.html, mails);
      const links = [...home.html.matchAll(/href="([^"#]+)"[^>]*>([\s\S]{0,150}?)<\/a>/gi)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, " ")]).filter(([, t]) => /контакт|достъп до (обществена )?информация|ЗДОИ|деловодств|общински съвет|за нас|приемна/i.test(t)).slice(0, 8);
      for (const [h] of links) { try { const p = await get(new URL(h, home.url).href); if (p) grab(p.html, mails); } catch {} }
    }
  }
  const good = [...mails].filter((m) => !/(example|sentry|wixpress|domain|email@|yourmail|name@|@2x|\.png|\.jpg)/.test(m));
  console.log("M", x.code, good.slice(0, 10).join(" ") || "-"); } }));
