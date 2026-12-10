const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
for (const u of process.argv.slice(2)) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); const h = await r.text();
  const t = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<a [^>]*href="([^"]+)"[^>]*>/g, " [$1] ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const i = t.indexOf("RSS data feed", 200); console.log("RAW", u, r.status, r.headers.get("content-type"), h.length, t.slice(t.lastIndexOf("RTS27 Report 8") + 30, t.lastIndexOf("RTS27 Report 8") + 2200)); } catch (e) { console.log("RAW", u, "ERR", e.message); } }
