import { createHash } from "node:crypto";
const ck = "osz_auth=" + createHash("sha256").update(process.env.SITE_PASSWORD).digest("hex");
for (const p of (process.env.PATHS || "").split(" ")) {
  const r = await fetch("https://osaznatost.pavlin140.workers.dev" + p, { headers: { cookie: ck } });
  const t = await r.text();
  console.log("==", p, r.status, r.headers.get("content-type"), t.length);
  console.log(t.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, Number(process.env.N || 700)).replace(/^.*?(Отворени поръчки Поръчки, за|Анализ на поръчките Всички|Договорена стойност|Колко е концентрирано)/,"$1"));
}
