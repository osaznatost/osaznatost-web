const B = "https://storage.googleapis.com/data-electionsbg-com/funds/projects/by-ekatte/";
const j = await (await fetch(B + "05815.json")).json();
console.log(Object.keys(j), JSON.stringify(j.rollup)); const arr = j.contracts ?? Object.values(j).find(Array.isArray); console.log(arr.length, JSON.stringify(arr[0]).slice(0, 1500));
const s = await (await fetch(B + "68134-summary.json")).json(); console.log("sofia", JSON.stringify(s.rollup));
const h = await fetch(B + "68134.json", { method: "HEAD" }); console.log("sofia full size", h.headers.get("content-length"));
