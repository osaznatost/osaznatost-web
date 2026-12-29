#!/usr/bin/env python3
"""Протоколи (docx → текст) по ЗДОИ, вид „ГЛАСУВА СЕ: “за” – N гласа; …  Р Е Ш Е Н И Е №N“ (Иваново и подобни).
Допълва гласуването и текста на вече внесените решения (по номер и дата на заседанието).
Употреба: python3 scripts/import-zdoi-ivanovo-protocols.py CODE <папка с pNN_YYYY-MM-DD.txt>"""
import json, re, sys, glob, os
code, folder = sys.argv[1:3]
path = f"data/council/{code}.json"; C = json.load(open(path))
by = {(d["number"], d["date"]): d for d in C["decisions"]}
num = lambda s: 0 if not s or re.match(r"\s*(няма|0)", s) else int(re.match(r"\s*(\d+)", s).group(1)) if re.match(r"\s*\d+", s) else 0
DEC = re.compile(r"Р\s*Е\s*Ш\s*Е\s*Н\s*И\s*Е\s*\n\s*№\s*(\d+)")
T = re.compile(r"[“\"„]за[”\"“]\s*[–-]\s*([^;]+);\s*[“\"„]против[”\"“]\s*[–-]\s*([^;]+);\s*[“\"„]въздържали се[”\"“]\s*[–-]\s*([^\n]+)")
upd = new = 0
for f in sorted(glob.glob(f"{folder}/p*_*.txt")):
    date = re.search(r"_(\d{4}-\d\d-\d\d)", f).group(1); sess = str(int(re.search(r"p(\d+)_", os.path.basename(f)).group(1)))
    tx = open(f).read()
    ms = list(DEC.finditer(tx))
    for i, m in enumerate(ms):
        n = m.group(1)
        before = tx[max(0, m.start() - 800):m.start()]
        ts = list(T.finditer(before))
        end = ms[i + 1].start() if i + 1 < len(ms) else len(tx)
        body = tx[m.end():end]
        body = re.split(r"\n\s*ПО\s+[А-Я]+\s+(?:И\s+[А-Я]+\s+)?ТОЧКА|\n\s*ГЛАСУВА СЕ", body)[0].strip()
        d = by.get((n, date))
        if not d: continue
        if ts:
            t = ts[-1]; d["tally"] = {"for": num(t.group(1)), "against": num(t.group(2)), "abstain": num(t.group(3)), "method": "open"}
        if body and not d.get("text"): d["text"] = re.sub(r"[ \t]+", " ", body)[:20000]
        d["url"] = d.get("url") or None; d["session"] = d.get("session") or sess
        upd += 1
C["files"]["zdoi:протоколи (Приложение 2)"] = upd
json.dump(C, open(path, "w"), ensure_ascii=False, indent=0)
print(f"{code}: допълнени {upd} решения с гласуване/текст")
