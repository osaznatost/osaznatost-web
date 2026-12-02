const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
const page = "https://www.dupnitsa.bg/currentNews-5367-newitem.html";
const r0 = await fetch(page, { headers: { "user-agent": UA } }); const h = await r0.text();
console.log("set-cookie", r0.headers.get("set-cookie"));
const links = [...h.matchAll(/href="([^"]*download-file[^"]*)"[^>]*>([\s\S]{0,120}?)<\/a>/g)];
for (const m of links) {
  const u = new URL(m[1].replace(/&amp;/g, "&"), page).href;
  for (const ck of [null, r0.headers.get("set-cookie")?.split(";")[0]]) {
    const r = await fetch(u, { headers: { "user-agent": UA, referer: page, ...(ck ? { cookie: ck } : {}) } });
    const b = Buffer.from(await r.arrayBuffer());
    console.log(u, "|", m[2].replace(/<[^>]+>/g, "").trim().slice(0, 60), "| cookie", !!ck, r.status, r.headers.get("content-type"), r.headers.get("content-disposition"), b.length, JSON.stringify(b.slice(0, 60).toString("latin1")));
  }
}
