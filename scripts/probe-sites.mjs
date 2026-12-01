const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const urls = process.argv.slice(2);
for (const u of urls) {
  try {
    const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(25000) });
    const t = await r.text();
    console.log(`\n=== ${u} ${r.status} ${t.length} final=${r.url}`);
    const seen = new Set();
    for (const m of t.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)) {
      const txt = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!/съвет|решени|протокол|заседан|\.pdf|\.docx?|\.odt|\.zip|\.rar|resh|reshen|protokol|savet|zased|currentNews|newitem|reshenie/i.test(txt + " " + m[1])) continue;
      const k = m[1]; if (seen.has(k)) continue; seen.add(k);
      if (seen.size > 40) break;
      console.log(`  ${k} | ${txt.slice(0, 80)}`);
    }
  } catch (e) { console.log(`\n=== ${u} ERR ${e.name} ${e.message}`); }
}
