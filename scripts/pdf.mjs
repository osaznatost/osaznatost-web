import { execFileSync } from "node:child_process"; import { writeFileSync } from "node:fs";
const UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)";
for (const u of process.argv.slice(2)) {
  const b = Buffer.from(await (await fetch(u, { headers: { "user-agent": UA } })).arrayBuffer());
  writeFileSync("/tmp/x.pdf", b);
  let t = ""; try { t = execFileSync("pdftotext", ["-layout", "/tmp/x.pdf", "-"]).toString(); } catch {}
  console.log("=== " + u, b.length, "chars", t.replace(/\s/g, "").length);
  console.log(t.slice(0, 1800));
}
