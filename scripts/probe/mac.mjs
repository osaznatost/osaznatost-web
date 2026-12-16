// Проба от Mac-а (български IP): кои общини имат портал egov.bg с решения на общинския съвет и на какъв адрес.
// Отваря началната страница на раздела „Протоколи и решения“ в браузър без екран и показва връзките към решенията.
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya" };
const lat = (s) => s.toLowerCase().split("").map((c) => TR[c] ?? (c === " " ? "-" : c)).join("");
const names = (process.env.NAMES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const { chromium } = await import("playwright");
const ctx = await (await chromium.launch()).newContext({ userAgent: UA });
for (const n of names) {
  const variants = [...new Set([lat(n), lat(n).replace(/-/g, "")])];
  let ok = false;
  for (const v of variants) {
    for (const u of [`https://${v}.egov.bg/wps/portal/municipality-${v}/municipal-council/protocols-and-decisions`, `https://staging.egov.bg/wps/portal/${v}/municipality-${v}/municipal-council/protocols-and-decisions`]) {
      const pg = await ctx.newPage();
      try {
        const r = await pg.goto(u, { waitUntil: "networkidle", timeout: 60000 });
        const h = await pg.content();
        const links = [...h.matchAll(/<a[^>]+href="([^"]*(?:decision|reshen|protokol|mandat)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => `${m[1]} | ${m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)}`);
        const nres = (h.match(/Решение\s*№/g) ?? []).length;
        console.log(`EGOV ${n} ${r?.status()} ${u} решения на стр.: ${nres}`);
        for (const l of [...new Set(links)].slice(0, 12)) console.log("   ", l);
        if (r?.status() === 200 && (links.length || nres)) ok = true;
      } catch (e) { console.log(`EGOV ${n} ERR ${u} ${e.message.slice(0, 80)}`); }
      finally { await pg.close(); }
      await new Promise((r) => setTimeout(r, 1500));
      if (ok) break;
    }
    if (ok) break;
  }
}
process.exit(0);
