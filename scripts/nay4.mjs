const j = await (await fetch("https://raw.githubusercontent.com/atanasster/electionsbg/main/data/funds/projects/index.json")).json();
console.log(JSON.stringify({ ...j, byProgram: undefined, muniShards: (j.muniShards ?? []).slice?.(0, 3), programShards: (j.programShards ?? []).slice?.(0, 3) }).slice(0, 3000));
const t = await (await fetch("https://raw.githubusercontent.com/atanasster/electionsbg/main/data/funds/README.md")).text();
for (const m of t.matchAll(/https?:\/\/[^\s)"']+/g)) console.log(m[0]);
const i = t.indexOf("by-ekatte"); console.log(t.slice(i - 200, i + 1200));
