// Проба от български IP: сайтове, които отказват заявки от чужбина (сега: КЗК — обжалвания по ЗОП).
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u) => { try { const r = await fetch(u, { headers: { "user-agent": UA } }); return [r.status, await r.text()]; } catch (e) { return ["ERR " + e.message + " " + (e.cause?.code ?? ""), ""]; } };
for (const u of ["https://reg.cpc.bg/", "https://www.cpc.bg/", "https://reg.cpc.bg/Search.aspx", "https://www.cpc.bg/bg/zop"]) {
  const [st, h] = await get(u);
  console.log("PROBE", u, st, h.length, (h.match(/<title>([^<]*)/) ?? [])[1] ?? "");
  const links = [...new Set([...h.matchAll(/href="([^"]+)"[^>]*>([\s\S]{0,90}?)<\/a>/g)].map(([, a, t]) => a + " | " + t.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()))];
  for (const l of links.slice(0, 40)) console.log("PROBE  ", l.slice(0, 160));
  for (const f of h.matchAll(/<(?:input|select)[^>]+name="([^"]+)"/g)) console.log("PROBE   field", f[1]);
}
