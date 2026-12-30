#!/usr/bin/env python3
"""Кубрат (RAZ16): списъкът „Решения от Протокол №N / дата“ на obskubrat.bg — номер и „относно“ на всяко решение.
Чете само мандат 2023–2027; щадящо (пауза 2 с), честен User-Agent. Употреба: python3 scripts/import-kubrat.py"""
import json, re, subprocess, time, html, os
UA = "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)"
BASE = "https://www.obskubrat.bg/"
get = lambda u: subprocess.run(["curl", "-sfL", "-A", UA, "--max-time", "60", u], capture_output=True).stdout.decode("utf-8", "replace")
path = "data/council/RAZ16.json"
C = json.load(open(path)) if os.path.exists(path) else {"version": 2, "code": "RAZ16", "name": "Кубрат", "source": BASE + "decision/decision.php", "files": {}, "decisions": []}
by = {(d["number"], d["date"]) for d in C["decisions"]}
idx = get(BASE + "decision/decision.php")
if "One moment, please" in idx: raise SystemExit("Кубрат: проверка срещу ботове — спираме")
sec = idx[idx.find('name="decree_2023"'):]
links = re.findall(r"window\.open\('\.\./(protocol/[^']+)'[^>]*>\s*Протокол\s*№\s*(\d+)\s*/\s*(\d\d)\.(\d\d)\.(\d{4})", sec)
added = 0
for rel, pn, dd, mm, yy in links:
    date = f"{yy}-{mm}-{dd}"
    if date < "2023-11-01": continue
    u = BASE + rel
    if C["files"].get(u): continue
    time.sleep(2)
    s = get(u)
    if "One moment, please" in s: print("проверка срещу ботове — спираме"); break
    n = 0
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", s, re.S):
        cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) < 2 or not re.fullmatch(r"\d+", cells[0]) or len(cells[1]) < 5: continue
        num = cells[0]
        if (num, date) in by: n += 1; continue
        C["decisions"].append({"number": num, "date": date, "url": u, "title": cells[1][:400], "session": f"Протокол № {pn}", "rapporteur": None, "proposedBy": None, "tally": None, "result": "adopted", "tags": [], "text": cells[1]})
        by.add((num, date)); n += 1; added += 1
    C["files"][u] = n
C["decisions"].sort(key=lambda d: (d["date"], int(re.sub(r"\D", "", d["number"]) or 0)), reverse=True)
C["updated"] = time.strftime("%Y-%m-%d")
json.dump(C, open(path, "w"), ensure_ascii=False)
print(f"Кубрат: {added} нови решения, общо {len(C['decisions'])} (протоколи: {len(links)})")
