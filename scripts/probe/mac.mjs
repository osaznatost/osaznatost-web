// Проба от български IP: КЗК — обжалвания по ЗОП (reg.cpc.bg).
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u) => { try { const r = await fetch(u, { headers: { "user-agent": UA } }); return [r.status, await r.text()]; } catch (e) { return ["ERR " + e.message, ""]; } };
const txt = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
for (const u of ["https://reg.cpc.bg/AllNewDossiers.aspx?dt=2", "https://reg.cpc.bg/AllNewResolutions.aspx?dt=2&ot=2"]) {
  const [st, h] = await get(u);
  console.log("PROBE", u, st, h.length);
  const i = h.indexOf("<table", h.indexOf("cntPlaceHldMain"));
  console.log("PROBE TXT", txt(h.slice(i, i + 6000)).slice(0, 2500));
  const links = [...new Set([...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((a) => /aspx\?/i.test(a) && !/AllNew|OpenMeet/.test(a)))];
  for (const l of links.slice(0, 15)) console.log("PROBE  link", l);
  const pg = h.match(/Page\$\d+/g); console.log("PROBE pages", pg ? [...new Set(pg)].slice(-3).join(",") : "-", (h.match(/(общо|Общо|записа?)[^<]{0,60}/) ?? [""])[0]);
}
