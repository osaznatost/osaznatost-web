#!/usr/bin/env python3
"""Годишни планове за възлагане (индикативен план-график) от ЦАИС ЕОП.

Вход: един или повече Excel файла от ЦАИС ЕОП → Справки → Разширено търсене →
„Индикативен план-график за възлагане“ → Експорт → Excel (напр. по отделно за
строителство, доставки и услуги). Ползва се последната версия на плана на всеки възложител.
Изход: data/proc/plan-<година>.json

Употреба: python3 scripts/import-plans.py файл1.xlsx [файл2.xlsx ...]
"""
import json, re, sys, datetime
import openpyxl

def d(s):
    if not s: return None
    if isinstance(s, datetime.datetime): return s.date().isoformat()
    m = re.match(r"(\d{2})\.(\d{2})\.(\d{4})", str(s))
    return f"{m[3]}-{m[2]}-{m[1]}" if m else None

def num(v):
    if v is None or v == "": return None
    try: return round(float(str(v).replace(" ", "").replace(",", ".")), 2)
    except ValueError: return None

def txt(v):
    if v is None: return None
    s = re.sub(r"\s+", " ", str(v)).strip()
    return s if s and s != "-" else None

rows, files = [], []
for f in sys.argv[1:]:
    ws = openpyxl.load_workbook(f, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    hdr = [str(h).strip() for h in next(it)]
    ix = {h: i for i, h in enumerate(hdr)}
    def g(r, name):
        for h, i in ix.items():
            if h.startswith(name): return r[i]
    n = 0
    for r in it:
        if not r or r[0] is None: continue
        n += 1
        rows.append({
            "y": int(g(r, "Година")), "buyer": txt(g(r, "Наименование на възложителя")), "eik": txt(g(r, "ЕИК")),
            "part": g(r, "Партида"), "ver": int(g(r, "Версия") or 1), "approved": d(g(r, "Дата на утвърждаване")),
            "no": g(r, "Пореден номер"), "title": txt(g(r, "Предмет")), "kind": txt(g(r, "Обект")),
            "cpv": txt(g(r, "Основен CPV")), "value": num(g(r, "Прогнозна стойност")),
            "src": txt(g(r, "Източник на финансиране")), "funded": txt(g(r, "Осигурено финансиране")) == "Да",
            "proc": txt(g(r, "Ред за възлагане")), "open": d(g(r, "Планирана дата за откриване")),
            "sign": d(g(r, "Планирана дата за сключване")), "start": d(g(r, "Планирана дата за начало")),
            "dur": txt(g(r, "Планиран срок")), "note": txt(g(r, "Допълнителна информация")),
            "unit": txt(g(r, "Административна информация")), "rel": txt(g(r, "Свързани поръчки")),
        })
    files.append({"file": f.split("/")[-1], "rows": n})

# само последната версия на плана на всеки възложител (партида + година + вид; експортите са по вид)
last = {}
for r in rows:
    k = (r["part"], r["y"], r["kind"])
    last[k] = max(last.get(k, 0), r["ver"])
seen, out = set(), []
for r in rows:
    if r["ver"] != last[(r["part"], r["y"], r["kind"])]: continue
    k = (r["part"], r["y"], r["no"], r["kind"], r["title"])
    if k in seen: continue
    seen.add(k)
    if r["src"] and r["src"].startswith("Поръчки, финансирани изцяло или частично със средства от европейски"): r["src"] = "ЕС"
    elif r["src"] and r["src"].startswith("Поръчки, финансирани с национални"): r["src"] = "национални"
    out.append(r)

# Компактен запис по раздели на CPV (първите 2 цифри), за да се чете само нужното.
# ред: [възложител (индекс), пореден №, предмет, вид (С/Д/У), CPV, стойност, източник (Е/Н/Д), осигурено (0/1),
#       ред за възлагане (индекс), планирано откриване, планирано сключване, срок, версия, свързана поръчка]
import os, collections
KIND = {"Строителство": "С", "Доставки": "Д", "Услуги": "У"}
SRC = {"ЕС": "Е", "национални": "Н"}
years = sorted({r["y"] for r in out})
for y in years:
    part = [r for r in out if r["y"] == y]
    buyers, bidx, procs, pidx = [], {}, [], {}
    shards = collections.defaultdict(list)
    for r in sorted(part, key=lambda r: -(r["value"] or 0)):
        bk = (r["eik"], r["buyer"])
        if bk not in bidx: bidx[bk] = len(buyers); buyers.append([r["buyer"], r["eik"]])
        if r["proc"] not in pidx: pidx[r["proc"]] = len(procs); procs.append(r["proc"])
        div = (r["cpv"] or "")[:2] if re.match(r"^\d\d", r["cpv"] or "") else "xx"
        shards[div].append([bidx[bk], r["no"], r["title"], KIND.get(r["kind"], "?"), r["cpv"], r["value"], SRC.get(r["src"], "Д"),
                            1 if r["funded"] else 0, pidx[r["proc"]], r["open"], r["sign"], r["dur"], r["ver"], r["rel"]])
    d0 = f"data/proc/plan-{y}"
    os.makedirs(d0, exist_ok=True)
    for f in os.listdir(d0): os.remove(f"{d0}/{f}")
    for div, items in shards.items():
        json.dump(items, open(f"{d0}/{div}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    # обобщения
    tot = collections.Counter(); cnt = collections.Counter(); byb = collections.Counter(); bybn = collections.Counter()
    bym = collections.Counter(); byproc = collections.Counter(); eu = [0, 0]; unfunded = [0, 0]
    for div, items in shards.items():
        for it in items:
            v = it[5] or 0
            tot[it[3]] += v; cnt[it[3]] += 1; byb[it[0]] += v; bybn[it[0]] += 1
            if it[9]: bym[it[9][:7]] += v
            byproc[it[8]] += 1
            if it[6] == "Е": eu[0] += 1; eu[1] += v
            if not it[7]: unfunded[0] += 1; unfunded[1] += v
    meta = {"year": y, "updated": datetime.date.today().isoformat(), "files": files, "buyers": buyers, "procs": procs,
            "shards": {k: len(v) for k, v in shards.items()},
            "kinds": {k: {"n": cnt[k], "value": round(tot[k])} for k in cnt},
            "total": {"n": sum(cnt.values()), "value": round(sum(tot.values()))},
            "topBuyers": [{"i": i, "value": round(v), "n": bybn[i]} for i, v in byb.most_common(100)],
            "months": dict(sorted((k, round(v)) for k, v in bym.items())),
            "procCount": {procs[k]: v for k, v in byproc.most_common()},
            "eu": {"n": eu[0], "value": round(eu[1])}, "unfunded": {"n": unfunded[0], "value": round(unfunded[1])}}
    json.dump(meta, open(f"{d0}/meta.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(y, meta["total"], meta["kinds"], {k: len(v) for k, v in sorted(shards.items(), key=lambda x: -len(x[1]))[:5]})
