const R = "https://raw.githubusercontent.com/atanasster/electionsbg/main/data/funds/projects/by-ekatte/";
for (const e of ["05815", "73198"]) {
  const r = await fetch(R + e + "-summary.json"); console.log(e, r.status); if (r.ok) console.log((await r.text()).slice(0, 3000));
  const r2 = await fetch(R + e + ".json"); const t = await r2.text(); console.log("full", r2.status, t.length, t.slice(0, 1500));
}
