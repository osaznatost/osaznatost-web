#!/usr/bin/env python3
"""Решения и гласувания от протоколи, получени по ЗДОИ (PDF → текст).
Употреба: python3 scripts/import-zdoi-protocols.py TGV35 "Търговище" <папка с p01_2023-11-08.txt …> <източник>
Файловете се наричат pNN_YYYY-MM-DD.txt (pdftotext -layout)."""
import json, re, sys, glob, os, datetime

code, name, folder, source = sys.argv[1:5]
DEC = re.compile(r"^\s*(?:Р\s*Е\s*Ш\s*Е\s*Н\s*И\s*Е|РЕШЕНИЕ)\s*№\s*(\d+)\s*$", re.M)
NUM = r"(\d+)"

def tally(s):
    m = list(re.finditer(r"С\s+(\d+)\s+глас\w*\s+„?[Зз][Аа]", s))
    if not m: return None
    t = s[m[-1].start():m[-1].start() + 260]
    t = t.split("следно")[0]
    f = int(m[-1].group(1))
    def get(word):
        x = re.search(r"(\d+)\s+глас\w*\s+„?" + word, t, re.I) or re.search(word + r"[^\d]{0,14}?[-–]\s*(\d+)", t, re.I)
        return int(x.group(1)) if x else 0
    return {"for": f, "against": get("против"), "abstain": get("въздърж")}

ROW = re.compile(r"^\s*\d+\.\s+([А-ЯЁ][а-яё\-]+(?:\s+[А-ЯЁ][а-яё\-]+){1,3})(\s+.*)?$")
def named(s):
    i = s.rfind("поименното гласуване")
    if i < 0: return []
    lines = s[i:].split("\n")
    head = next((l for l in lines[:6] if "ПРОТИВ" in l), None)
    if not head: return []
    cols = {"for": head.find("ЗА"), "against": head.find("ПРОТИВ"), "abstain": head.find("ВЪЗДЪРЖ")}
    rows, miss = [], 0
    for l in lines[1:]:
        m = ROW.match(l)
        if not m:
            miss += 1
            if rows and miss > 6: break
            continue
        miss = 0
        rest = m.group(2) or ""
        if "отсъства" in rest or "Х" not in rest and "X" not in rest: continue
        pos = l.rfind("Х") if "Х" in l else l.rfind("X")
        rows.append((re.sub(r"\s+", " ", m.group(1)), pos))
    if not rows: return []
    # Заглавният ред е изместен спрямо редовете: подравняваме колона „ЗА“ към най-честата позиция на „Х“
    # (най-много гласове „за“), после всеки ред отива към най-близката колона.
    mode = max(set(p for _, p in rows), key=lambda x: sum(1 for _, q in rows if abs(q - x) <= 2))
    sh = mode - cols["for"]
    return [[n, min(cols, key=lambda c: abs(cols[c] + sh - p))] for n, p in rows]

def agenda(s):
    a = re.search(r"ДНЕВЕН\s+РЕД:?(.*?)(?:\n\s*(?:По\s+(?:първа|т\.)|ПЪРВА ТОЧКА|Тахир Тахиров:))", s, re.S | re.I)
    if not a: return []
    items = re.split(r"\n\s*(\d+)\s*\.\s*", "\n" + a.group(1))
    out = []
    for j in range(1, len(items) - 1, 2):
        txt = re.sub(r"Страница \d+ от \d+", "", items[j + 1])
        rap = re.search(r"докл\.?:\s*(.+)", txt)
        title = re.sub(r"\s+", " ", txt.split("докл.")[0]).strip(" .")
        out.append((title, rap.group(1).strip() if rap else None))
    return out

decisions = []
for f in sorted(glob.glob(os.path.join(folder, "p*_*.txt"))):
    pn, date = re.match(r"p(\d+)_(\d{4}-\d\d-\d\d)", os.path.basename(f)).groups()
    s = open(f, encoding="utf-8").read()
    s = re.sub(r"\n\s*Страница \d+ от \d+\s*\n", "\n", s)
    ag = agenda(s)
    ms = list(DEC.finditer(s))
    for i, m in enumerate(ms):
        before = s[(ms[i - 1].end() if i else 0):m.start()]
        after = s[m.end():(ms[i + 1].start() if i + 1 < len(ms) else len(s))]
        body = re.split(r"\n\s*(?:/Гласува се/|По\s+т\.\s*\d|ПО ТОЧКА|Тахир Тахиров:|[А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+:)", after)[0]
        body = re.sub(r"[ \t]+", " ", body).strip()
        n = int(m.group(1))
        t = tally(before[-1500:])
        v = named(before[-6000:]) if "поименното" in before[-6000:] else []
        if v and t:
            c = {k: sum(1 for x in v if x[1] == k) for k in ("for", "against", "abstain")}
            if any(abs(c[k] - t[k]) > 1 for k in c): v = []
        title, rap = (ag[n - 1] if len(ag) == len(ms) and n <= len(ag) else (None, None))
        if not title:
            x = re.sub(r"\s+", " ", body)
            k = re.search(rf"Общински\s+съвет\s*[–-]?\s*{name}", x)
            if k and k.start() < 700: x = x[k.end():]
            x = re.sub(r"^[\s,:;–-]*(?:реши\s*:?\s*)?(?:[IІVХ]+\.|\d+(?:\.\d+)*\.?)?\s*", "", x)
            x = re.sub(r"^(?:На основание[^:]{0,400}?(?:ЗМСМА|администрация|ЗОС|ЗУТ|Наредба[^,]{0,120})[^,]{0,60},?\s*(?:Общински\s+съвет\s*[–-]?\s*\S+\s*)?)", "", x)
            x = re.sub(r"\b([А-ЯA-Z])\.(?=\s*[А-ЯA-Z])", lambda q: q.group(1) + "\u2024", x)
            x = re.sub(r"\b(чл|ал|т|г|гр|с|ул|бул|№|пл|д-р|инж|изр|предл|ЕИК|кв|УПИ|ПИ)\.", lambda q: q.group(1) + "\u2024", x)
            title = re.split(r"[.;](?:\s|$)", x)[0][:220].replace("\u2024", ".").strip(" :,")
            title = title[:1].upper() + title[1:]
        decisions.append({
            "number": f"{int(pn)}-{n}", "date": date, "url": source,
            "title": title, "session": str(int(pn)), "rapporteur": ({"name": re.sub(r"^(?:д-р|инж\.|арх\.|проф\.|доц\.)\s*", "", rap).strip(" ."), "role": None} if rap else None), "proposedBy": None,
            "tally": ({**t, "method": "named" if v else "open"} if t else None),
            "result": "adopted", "tags": [], **({"votes": v} if v else {}),
            "text": body[:1200] + ("…" if len(body) > 1200 else ""),
        })

decisions.sort(key=lambda d: (d["date"], int(d["number"].split("-")[1])), reverse=True)
out = {"version": 2, "code": code, "name": name, "source": source, "via": "ЗДОИ",
       "updated": datetime.date.today().isoformat(), "files": {}, "done": {}, "votesFrom": {source: 0}, "complete": True, "decisions": decisions}
json.dump(out, open(f"data/council/{code}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
nt = sum(1 for d in decisions if d["tally"]); nv = sum(1 for d in decisions if d.get("votes"))
print(f"{code}: {len(decisions)} решения, с гласове {nt}, поименно {nv}, от {decisions[-1]['date']} до {decisions[0]['date']}")
