const r = await fetch("https://tutrakanobs.net/6_zasedania.html", { headers: { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" } });
const html = await r.text();
const files = [...html.matchAll(/href="([^"]+(?:\.(?:pdf|docx?|odt|rar|zip|7z)(?:[?#][^"]*)?|download-file\.php[^"]*|\/api\/file-download\/[\w-]+))"[^>]*>([\s\S]{0,200}?)<\/a>/gi)];
console.log("all", files.length, files.slice(0,3).map(m=>m[1]));
const re = /zasedanie_\d+_\d\d_\d\d_\d\d_resh/i;
console.log("match", files.filter(m=>re.test(m[1]+" "+m[2])).length);
console.log(html.slice(html.indexOf("zasedanie_57")-300, html.indexOf("zasedanie_57")+200));
const u = new URL("./zasedanie_57_26_11_26_resh 657_673.doc", "https://tutrakanobs.net/6_zasedania.html").href; console.log(u);
const f = await fetch(u, { headers: { "User-Agent": "osaznatost-bot/1.0" } }); console.log(f.status, f.headers.get("content-type"), (await f.arrayBuffer()).byteLength);
