#!/usr/bin/env python3
"""Резултати от НВО (4., 7., 10. клас) и ДЗИ по училища и общини.
Източник: МОН, портал за отворени данни data.egov.bg; копията се четат от github.com/ivandavidov/nvo (MIT), data/mon/*.csv.
Употреба: python3 scripts/import-schools.py <папка data/mon>"""
import csv, json, os, re, sys, glob, collections

src = sys.argv[1]
P = json.load(open("data/places.json"))
def key(s): return re.sub(r"[^А-ЯЁ]", "", s.upper().replace("Ё", "Е"))
code = {}
for o in P["oblasts"]:
    for m in o["municipalities"]:
        code[(key(o["name"]), key(m["name"]))] = m["code"]; code.setdefault(("", key(m["name"])), m["code"])
ALIAS = {"ГРДОБРИЧ": "ДОБРИЧ", "ДОБРИЧГРАД": "ДОБРИЧ", "ДОБРИЧКА": "ДОБРИЧСЕЛСКА"}
miss = collections.Counter()
def muni(obl, mun):
    k = key(mun); k = ALIAS.get(k, k)
    for kk in ((key(obl), k), ("", k)):
        if kk in code: return code[kk]
    miss[f"{obl}/{mun}"] += 1; return None
num = lambda s: float(str(s).replace(",", ".")) if str(s).strip() not in ("", "0", "-") else None
schools = {}   # код училище -> запис
YEARS = range(2022, 2027)
for kind in ("nvo-4", "nvo-7", "nvo-10", "dzi"):
    for y in YEARS:
        f = os.path.join(src, f"{kind}-{y}.csv")
        if not os.path.exists(f): continue
        raw = open(f, encoding="utf-8-sig").read()
        rows = list(csv.reader(raw.splitlines(), delimiter=";" if raw.count(";") > raw.count(",") else ","))
        h = next((r for r in rows if any("БЕЛ" in x for x in r)), rows[0])
        iname, iplace, ic = 3, 2, 4
        if kind == "dzi":
            ibn, ib, im, imn = 5, 6, None, None  # БЕЛ (ООП): брой, среден успех
        else:
            ibn, ib, imn, im = 5, 6, 7, 8
        for r in rows:
            if len(r) < 9 or not re.sub(r"\D", "", r[ic]) or not re.match(r"^[А-Я]", r[0] or ""): continue
            c = muni(r[0], r[1])
            if not c: continue
            sc = re.sub(r"\D", "", r[ic])
            s = schools.setdefault(sc, {"code": sc, "name": re.sub(r"\s+", " ", r[iname].replace('""', '"')).strip(), "place": r[iplace].title().replace("Гр.", "гр. ").replace("С.", "с. ").replace("  ", " "), "muni": c, "r": {}})
            s["name"] = re.sub(r"\s+", " ", r[iname]).strip()
            n = int(float(r[ibn] or 0)) if ibn is not None and r[ibn] else 0
            bel = num(r[ib]) if ib is not None else None
            mat = num(r[im]) if im is not None else None
            if not n and not bel: continue
            s["r"].setdefault(kind, {})[str(y)] = [bel, mat, n]
# средни по община и страна (претеглени с броя явили се)
def avg(items, idx):
    t = w = 0
    for v in items:
        if v and v[idx] is not None and v[2]: t += v[idx] * v[2]; w += v[2]
    return round(t / w, 2) if w else None
by = collections.defaultdict(list)
for s in schools.values(): by[s["muni"]].append(s)
nat = {k: {str(y): [avg([s["r"].get(k, {}).get(str(y)) for s in schools.values()], 0), avg([s["r"].get(k, {}).get(str(y)) for s in schools.values()], 1)] for y in YEARS} for k in ("nvo-4", "nvo-7", "nvo-10", "dzi")}
os.makedirs("data/schools", exist_ok=True)
for f in glob.glob("data/schools/*.json"): os.remove(f)
for c, ss in by.items():
    m = {k: {str(y): [avg([s["r"].get(k, {}).get(str(y)) for s in ss], 0), avg([s["r"].get(k, {}).get(str(y)) for s in ss], 1), sum((s["r"].get(k, {}).get(str(y)) or [0, 0, 0])[2] for s in ss)] for y in YEARS} for k in ("nvo-4", "nvo-7", "nvo-10", "dzi")}
    json.dump({"muni": c, "avg": m, "schools": sorted(ss, key=lambda s: s["name"])}, open(f"data/schools/{c}.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"source": "МОН – портал за отворени данни data.egov.bg (обработка: github.com/ivandavidov/nvo, MIT)", "years": list(YEARS), "national": nat, "munis": len(by), "schools": len(schools)}, open("data/schools/meta.json", "w"), ensure_ascii=False)
print(f"училища {len(schools)}, общини {len(by)}; несъвпаднали общини: {dict(miss.most_common(8))}")
