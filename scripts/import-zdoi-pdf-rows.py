#!/usr/bin/env python3
"""PDF таблица по ЗДОИ с колони: № по ред | решение | протокол | дата | текст (Бяла, Русе).
Добавя липсващите решения (по номер и дата); на съществуващите без текст — допълва текста.
Употреба: python3 scripts/import-zdoi-pdf-rows.py CODE "бележка" файл1.pdf …"""
import json, re, sys, pdfplumber
code, note, files = sys.argv[1], sys.argv[2], sys.argv[3:]
path = f"data/council/{code}.json"; C = json.load(open(path))
by = {(d["number"], d["date"]): d for d in C["decisions"]}
clean = lambda s: re.sub(r"[ \t]+", " ", s or "").strip()
added = filled = 0; seen = 0
for f in files:
    with pdfplumber.open(f) as pdf:
        last = None
        for page in pdf.pages:
            for t in page.extract_tables():
                for row in t:
                    if len(row) < 5: continue
                    m = re.match(r"(\d\d)\.(\d\d)\.(\d{4})", clean(row[3]))
                    if not (m and re.fullmatch(r"\d+", clean(row[1]))):
                        # продължение на редa от предишната страница
                        if last is not None and not any(clean(c) for c in row[:4]) and row[4]: last["text"] = (last.get("text") or "") + "\n" + clean(row[4])
                        continue
                    seen += 1
                    num, date, text = clean(row[1]), f"{m.group(3)}-{m.group(2)}-{m.group(1)}", "\n".join(clean(x) for x in (row[4] or "").split("\n"))
                    body = re.split(r"Р\s*Е\s*Ш\s*И\s*:?", text, maxsplit=1)
                    title = clean((body[1] if len(body) > 1 else text).replace("\n", " "))[:400]
                    d = by.get((num, date))
                    if d:
                        if not d.get("text"): d["text"] = text; filled += 1
                        last = d; continue
                    d = {"number": num, "date": date, "url": C.get("source") or "", "title": title, "session": clean(row[2]) or None, "rapporteur": None, "proposedBy": None, "tally": None, "result": "adopted", "tags": [], "text": text, "via": "ЗДОИ"}
                    C["decisions"].append(d); by[(num, date)] = d; last = d; added += 1
C["files"][f"zdoi:{note}"] = added
json.dump(C, open(path, "w"), ensure_ascii=False, indent=0)
ds = sorted(d["date"] for d in C["decisions"])
print(f"{code}: в справката {seen}; +{added} нови, +{filled} с текст; общо {len(ds)} ({ds[0]} – {ds[-1]})")
