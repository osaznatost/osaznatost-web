#!/usr/bin/env python3
"""Таблица с решения в .docx, получена по ЗДОИ: клетка с „Решение № N/DD.MM.YYYY г. Протокол № P“ и клетка „Относно“.
Употреба: python3 scripts/import-zdoi-docx-table.py CODE "Име" file.docx "бележка" """
import json, os, re, sys, docx
code, name, src, note = sys.argv[1:5]
path = f"data/council/{code}.json"
C = json.load(open(path)) if os.path.exists(path) else {"version": 2, "code": code, "name": name, "source": None, "updated": None, "files": {}, "done": {}, "complete": False, "decisions": []}
have = {(d["number"], d["date"]) for d in C["decisions"]}
clean = lambda s: re.sub(r"\s+", " ", s or "").strip()
out = []
for t in docx.Document(src).tables:
    for row in t.rows:
        cells = [clean(c.text) for c in row.cells]
        joined = " | ".join(cells)
        m = re.search(r"Решение\s*№\s*(\d+)\s*(?:/|от)\s*(\d\d)\.(\d\d)\.(\d{4})", joined)
        if not m and len(cells) >= 4 and re.fullmatch(r"\d+", cells[0]):
            # Колони: № | дата | протокол | относно
            m = re.match(r"(\d+) \| (\d\d)\.(\d\d)\.(\d{4})", f"{cells[0]} | {cells[1]}")
            if m:
                num, date = m.group(1), f"{m.group(4)}-{m.group(3)}-{m.group(2)}"
                if (num, date) not in {(d["number"], d["date"]) for d in out}:
                    out.append({"number": num, "date": date, "url": None, "title": cells[3][:600], "session": cells[2] if re.fullmatch(r"\d+", cells[2]) else None})
                continue
        if not m: continue
        num, date = m.group(1), f"{m.group(4)}-{m.group(3)}-{m.group(2)}"
        if not (1 <= int(m.group(3)) <= 12 and 1 <= int(m.group(2)) <= 31): continue
        p = re.search(r"Протокол\s*№\s*(\d+)", joined)
        title = next((c for c in cells if c and not re.search(r"Решение\s*№", c)), "")
        out.append({"number": num, "date": date, "url": None, "title": title[:600], "session": p.group(1) if p else None})
added = 0
for d in out:
    if (d["number"], d["date"]) in have: continue
    have.add((d["number"], d["date"]))
    C["decisions"].append({**d, "rapporteur": None, "proposedBy": None, "tally": None, "result": "adopted", "tags": [], "text": None, "via": "ЗДОИ"})
    added += 1
C["files"][f"zdoi:{note}"] = added
C["updated"] = __import__("datetime").date.today().isoformat()
json.dump(C, open(path, "w"), ensure_ascii=False, indent=0)
ds = sorted(d["date"] for d in C["decisions"])
print(f"{code}: +{added} от {len(out)}; общо {len(ds)} ({ds[0]} – {ds[-1]}); без заглавие {sum(1 for d in out if not d['title'])}")
