#!/usr/bin/env python3
"""Списък с решения, получен по ЗДОИ като текст (PDF с текст), във вида:
  Заседание на Общински съвет № N от DD.MM.YYYY г.
  Решение № N от DD.MM.YYYY г.
  Относно: ...
  https://.../N.pdf
Употреба: python3 scripts/import-zdoi-text-list.py CODE "Име" file.pdf "бележка" """
import json, os, re, subprocess, sys
code, name, src, note = sys.argv[1:5]
tx = subprocess.run(["pdftotext", "-layout", src, "-"], capture_output=True, text=True).stdout
path = f"data/council/{code}.json"
C = json.load(open(path)) if os.path.exists(path) else {"version": 2, "code": code, "name": name, "source": None, "updated": None, "files": {}, "done": {}, "complete": False, "decisions": []}
have = {(d["number"], d["date"]) for d in C["decisions"]}
iso = lambda d, m, y: f"{y}-{m}-{d}"
session = None; cur = None; out = []
for raw in tx.splitlines():
    l = raw.strip()
    if not l or l.startswith("Протокол и резултати"): continue
    m = re.match(r"Заседание на Общински съвет № ?(\d+) от (\d\d)\.(\d\d)\.(\d{4})", l)
    if m: session = m.group(1); continue
    m = re.match(r"Решение № ?(\d+) от (\d\d)\.(\d\d)\.(\d{4})", l)
    if m:
        cur = {"number": m.group(1), "date": iso(m.group(2), m.group(3), m.group(4)), "url": None, "title": "", "session": session}
        out.append(cur); continue
    if cur is None: continue
    if re.match(r"https?://", l):
        if not cur["url"]: cur["url"] = l.split()[0]
        continue
    if l.startswith("Относно:"): cur["title"] = l[len("Относно:"):].strip(); continue
    if cur["title"] and not cur["url"] and not re.match(r"(Брой|Номера|Справката|\d{4} Г\.)", l): cur["title"] += " " + l
added = 0
for d in out:
    if (d["number"], d["date"]) in have: continue
    have.add((d["number"], d["date"]))
    C["decisions"].append({**d, "title": re.sub(r"\s+", " ", d["title"]).strip(), "rapporteur": None, "proposedBy": None, "tally": None, "result": "adopted", "tags": [], "text": None, "via": "ЗДОИ"})
    added += 1
C["files"][f"zdoi:{note}"] = added
C["source"] = C["source"] or next((d["url"] for d in out if d["url"]), None)
C["updated"] = "2026-12-10"
json.dump(C, open(path, "w"), ensure_ascii=False, indent=0)
ds = sorted(d["date"] for d in C["decisions"])
print(f"{code}: +{added} от {len(out)}; общо {len(ds)} ({ds[0]} – {ds[-1]}); без заглавие {sum(1 for d in out if not d['title'])}, без връзка {sum(1 for d in out if not d['url'])}")
