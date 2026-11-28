// Проба от български IP: КЗК — едно производство (Dossier.aspx).
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const get = async (u) => { try { const r = await fetch(u, { headers: { "user-agent": UA } }); return [r.status, await r.text()]; } catch (e) { return ["ERR " + e.message, ""]; } };
const txt = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ");
for (const id of [300064263, 300060000, 300050000, 300030000]) {
  const [st, h] = await get(`https://reg.cpc.bg/Dossier.aspx?DossID=${id}`);
  const t = txt(h); const i = t.indexOf("Преписка");
  console.log("PROBE", id, st, h.length);
  console.log("PROBE TXT", t.slice(Math.max(0, i - 100), i + 2200));
  const links = [...new Set([...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((a) => /Resolution|\.pdf|\.doc|Document|Act/i.test(a)))];
  for (const l of links.slice(0, 8)) console.log("PROBE  link", l.slice(0, 200));
  await new Promise((r) => setTimeout(r, 2000));
}
