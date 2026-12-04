const R = "https://raw.githubusercontent.com/atanasster/electionsbg/main/data/funds/";
for (const p of ["projects/index.json", "projects/multi_location.json", "README.md"]) {
  const t = await (await fetch(R + p)).text();
  if (p.endsWith(".md")) { const i = t.search(/location|ekatte|населен|settlement/i); console.log("## README", t.slice(Math.max(0, i - 500), i + 2500)); continue; }
  const j = JSON.parse(t); console.log("##", p, Array.isArray(j) ? `array ${j.length}` : Object.keys(j).slice(0, 20));
  const first = Array.isArray(j) ? j[0] : Object.values(j).find((v) => typeof v === "object");
  console.log(JSON.stringify(first).slice(0, 1500));
}
