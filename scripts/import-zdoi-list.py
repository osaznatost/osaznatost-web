#!/usr/bin/env python3
"""Справки за решенията на общински съвет, получени по ЗДОИ (таблици в PDF).
Добавя към data/council/<код>.json само решенията, които ги няма (по номер и дата).
Употреба: python3 scripts/import-zdoi-list.py KNL48 "<бележка за източника>" файл1.pdf файл2.pdf …"""
import json, re, sys, pdfplumber

code, note, files = sys.argv[1], sys.argv[2], sys.argv[3:]
path = f"data/council/{code}.json"
C = json.load(open(path))
have = {(d["number"], d["date"]) for d in C["decisions"]}
clean = lambda s: re.sub(r"\s+", " ", s or "").strip()
added = 0
for f in files:
    with pdfplumber.open(f) as pdf:
        for page in pdf.pages:
            for t in page.extract_tables():
                for row in t:
                    if len(row) < 4: continue
                    m = re.search(r"Решение\s*№\s*(\d+)\s*/\s*(\d\d)\.(\d\d)\.(\d{4})", clean(row[2]))
                    if not m: continue
                    num, date = m.group(1), f"{m.group(4)}-{m.group(3)}-{m.group(2)}"
                    if (num, date) in have: continue
                    title = clean(row[1])
                    rap = re.sub(r"^.*?г\.\s*[-–]\s*", "", clean(row[0]))
                    name = re.split(r"\s+[–-]\s+", rap)[0] if rap else None
                    role = re.split(r"\s+[–-]\s+", rap)[1] if rap and len(re.split(r"\s+[–-]\s+", rap)) > 1 else None
                    prot = re.search(r"Протокол\s*№\s*(\d+)", clean(row[3]))
                    C["decisions"].append({
                        "number": num, "date": date, "url": C.get("source") or "",
                        "title": title[:400], "session": prot.group(1) if prot else None,
                        "rapporteur": {"name": re.sub(r"^(?:инж\.|д-р|арх\.)\s*", "", name), "role": role} if name else None,
                        "proposedBy": None, "tally": None, "result": "adopted", "tags": [], "text": None, "via": "ЗДОИ"})
                    have.add((num, date)); added += 1
C["files"][f"zdoi:{note}"] = added
json.dump(C, open(path, "w"), ensure_ascii=False, indent=0)
ds = sorted(d["date"] for d in C["decisions"])
print(f"{code}: +{added} решения от справката; общо {len(ds)} ({ds[0]} – {ds[-1]})")
