const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const RE = /инвеститор|investor|финансов|financial|отчет|report|публичн|регулирана информация|disclosure/i;
const get = async (u) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); return r.ok ? await r.text() : `__${r.status}`; } catch (e) { return `__ERR ${e.message}`; } };
const links = (t, base) => [...t.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]{0,200}?)<\/a>/gi)].map((m) => { try { return { u: new URL(m[1].replace(/&amp;/g, "&"), base).href, x: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }; } catch { return null; } }).filter(Boolean);
for (const line of process.argv.slice(2)) {
  const [tk, home] = line.split("|");
  const t = await get(home);
  if (t.startsWith("__")) { console.log(tk, home, t.slice(0, 40)); continue; }
  const host = new URL(home).host.replace(/^www\./, "");
  const cand = [...new Map(links(t, home).filter((l) => new URL(l.u).host.replace(/^www\./, "") === host && (RE.test(l.x) || RE.test(dec(l.u)))).map((l) => [l.u, l])).values()].slice(0, 8);
  console.log(`${tk} ${home} → ${cand.length} кандидата`);
  for (const c of cand) {
    const s = await get(c.u); const docs = s.startsWith("__") ? [] : links(s, c.u).filter((l) => /\.(pdf|zip|xhtml)(\?|$)/i.test(l.u));
    const fin = docs.filter((l) => /годиш|annual|финансов|financial|ESEF|отчет/i.test(l.x + dec(l.u)));
    console.log(`   ${c.x.slice(0, 40)} | ${c.u} | docs ${docs.length} fin ${fin.length} ${fin.slice(0, 2).map((l) => l.u).join(" ")}`);
  }
}
