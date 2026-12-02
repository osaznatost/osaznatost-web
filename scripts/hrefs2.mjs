const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of process.argv.slice(2)) {
  try {
  const t = await (await fetch(u, { headers: { "user-agent": UA, referer: new URL(u).origin + "/" } })).text();
  console.log("=== " + u + " " + t.length);
  const hs = [...t.matchAll(/href="([^"]+)"[^>]*>([\s\S]{0,150}?)<\/a>/g)].map((m) => m[1] + " | " + m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 70)).filter((h) => /\.(pdf|docx?|odt|zip|rar)|download|resh|reshen|protokol|zasedan|newitem|page|start=|p=\d|\d{4}/i.test(h) && !/\.(css|js|png|jpg)|facebook|youtube/i.test(h));
  console.log([...new Set(hs)].slice(0, 45).join("\n"));
  } catch (e) { console.log("=== " + u + " ERR " + e.message); }
}
