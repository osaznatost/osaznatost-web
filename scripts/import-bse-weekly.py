#!/usr/bin/env python3
"""Седмичната статистика на БФБ (публичните файлове в download.bse-sofia.bg/Weekly_statistics, без регистрация):
индексите SOFIX, BGBX40, BGTR30, BGREIT, BGBX40 TR и чуждите индекси, оборот и капитализация по сегменти.
Пише data/bse/market.json. Тегли само файловете, които още нямаме (кеш в data/bse/weekly-raw.json)."""
import json, os, re, sys, urllib.parse, urllib.request, io
import xlrd

UA = {"User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"}
BASE = "https://download.bse-sofia.bg/Weekly_statistics/"
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()

idx = get(BASE).decode("windows-1251", "replace")
files = sorted({urllib.parse.unquote(m) for m in re.findall(r'href="([^"?]+_BG\.xls)"', idx)})
RAW = "data/bse/weekly-raw.json"
raw = json.load(open(RAW)) if os.path.exists(RAW) else {}
num = lambda v: float(v) if isinstance(v, (int, float)) else None
short = lambda s: re.sub(r"^Сегмент\s+(?:акции\s+)?", "", s.strip()).strip()

new = 0
for f in files:
    m = re.search(r"_(\d\d)\.(\d\d)_(\d\d)\.(\d\d)\.(\d{4})_BG", f)
    if not m: continue
    end = f"{m.group(5)}-{m.group(4)}-{m.group(3)}"
    if end in raw: continue
    try:
        b = xlrd.open_workbook(file_contents=get(BASE + urllib.parse.quote(f)))
    except Exception as e:
        print("пропуснат", f, e); continue
    w = {"file": f, "idx": {}, "world": {}, "cap": {}, "turnover": {}}
    names = [s.name for s in b.sheets()]
    if "Индекси" in names:
        s = b.sheet_by_name("Индекси")
        for i in range(s.nrows):
            r = s.row_values(i)
            if len(r) < 3 or num(r[2]) is None or not str(r[0]).strip(): continue
            name = str(r[0]).strip(); country = str(r[1]).strip()
            (w["idx"] if country == "България" else w["world"])[name] = {"v": num(r[2]), "country": country}
    if "Седмичен оборот" in names:
        s = b.sheet_by_name("Седмичен оборот")
        hdr = None
        for i in range(s.nrows):  # първата таблица е текущата седмица
            r = [str(x) for x in s.row_values(i)]
            if r[0].startswith("Пазарен сегмент"):
                if hdr is not None: break
                hdr = [h.replace("\n", " ") for h in r]; continue
            if hdr and r[0].strip():
                ie = next((j for j, h in enumerate(hdr) if "Оборот" in h and "евро" in h), None)
                it = next((j for j, h in enumerate(hdr) if "сделки" in h.lower()), None)
                eur = num(s.row_values(i)[ie]) if ie is not None else None
                if eur is not None: w["turnover"][short(r[0])] = {"eur": eur, "trades": num(s.row_values(i)[it]) if it is not None else None}
    if "Пазарна капитализация" in names:
        s = b.sheet_by_name("Пазарна капитализация")
        for i in range(s.nrows):
            r = s.row_values(i)
            if str(r[0]).strip() and num(r[1]) is not None: w["cap"][short(str(r[0]))] = num(r[1])
    raw[end] = w; new += 1

json.dump(raw, open(RAW, "w"), ensure_ascii=False, separators=(",", ":"))
weeks = sorted(raw)
if not weeks: sys.exit("няма седмици")
BG = ["SOFIX", "BGBX40", "BGTR30", "BGREIT", "BGBX40 TR"]
last = raw[weeks[-1]]
def ytd(name, table="idx"):
    y = weeks[-1][:4]; first = next((w for w in weeks if w[:4] == y and name in raw[w][table]), None)
    prev = [w for w in weeks if w[:4] < y and name in raw[w][table]]
    base = raw[prev[-1]][table][name]["v"] if prev else (raw[first][table][name]["v"] if first else None)
    v = last[table].get(name, {}).get("v")
    return (v / base - 1) if v and base else None
out = {
    "source": "Българска фондова борса — седмична статистика (download.bse-sofia.bg/Weekly_statistics), свободен достъп",
    "updated": weeks[-1],
    "indices": {n: [[w, raw[w]["idx"][n]["v"]] for w in weeks if n in raw[w]["idx"]] for n in BG},
    "last": {n: {"v": last["idx"].get(n, {}).get("v"), "ytd": ytd(n)} for n in BG},
    "world": sorted([{"name": n, "country": x["country"], "v": x["v"], "ytd": ytd(n, "world")} for n, x in last["world"].items()], key=lambda r: -(r["ytd"] or -9)),
    "cap": [[w, raw[w]["cap"].get("ОБЩО")] for w in weeks if raw[w]["cap"].get("ОБЩО")],
    "capBySegment": {k: v for k, v in last["cap"].items() if k != "ОБЩО"},
    "turnover": [[w, sum(v["eur"] for k, v in raw[w]["turnover"].items() if not k.startswith("ОБЩО")), sum((v["trades"] or 0) for k, v in raw[w]["turnover"].items() if not k.startswith("ОБЩО"))] for w in weeks],
    "turnoverBySegment": {k: v for k, v in last["turnover"].items() if not k.startswith("ОБЩО") and v["eur"]},
}
json.dump(out, open("data/bse/market.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(f"седмици: {len(weeks)} (нови {new}), последна {weeks[-1]}; SOFIX {out['last']['SOFIX']}")
