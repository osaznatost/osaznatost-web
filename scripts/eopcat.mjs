const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u, n = 3) => { for (let i = 0; i < n; i++) { try { const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(40000) }); return [r.status, await r.text(), r.headers.get("content-type")]; } catch (e) { if (i === n - 1) return [0, e.message + " " + (e.cause?.code ?? ""), ""]; await new Promise((r) => setTimeout(r, 3000)); } } };
for (const b of ["open-data", "open-data-catalog", "open-data-plans", "open-data-plan", "plans", "catalog", "public-catalog", "open-data-2027", "open-data-current", "opendata", "open-data-procedures"]) { const [s, t] = await get(`https://storage.eop.bg/${b}?list-type=2&max-keys=20`, 1); console.log("bucket", b, s, t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200)); }
const [s, html] = await get("https://app.eop.bg/today");
console.log("today", s, html.length, html.slice(0, 1500));
const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
console.log(scripts);
for (const sc of scripts) {
  const [s2, js] = await get(new URL(sc, "https://app.eop.bg/").href, 4);
  console.log("js", sc, s2, js.length);
  const urls = new Set([...js.matchAll(/["'`](\/?(?:api|rest|public|services?)[^"'`\s]{2,120})["'`]/gi)].map((m) => m[1]));
  console.log([...urls].slice(0, 200).join("\n"));
  const hosts = new Set([...js.matchAll(/https?:\/\/[a-z0-9.-]+\.(?:bg|eu)[^"'`\s]{0,80}/gi)].map((m) => m[0]));
  console.log([...hosts].slice(0, 60).join("\n"));
}
