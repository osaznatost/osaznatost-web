# Разходите на общините по функции (касово изпълнение), 2016 – 09.2026.
# Източник: Министерството на финансите, отговор по ЗДОИ № У-ЗДОИ-137/23.11.2026 (Excel, вграден в решението).
# Изход: data/muni-functions.json — по наш код на общината: {година: [9 функции + подгрупи] в евро}.
import json, re, openpyxl

SRC = "data/raw/minfin-obshtini-funkcii-2016-2026Q3.xlsx"
EUR = 1.95583
FUN = ["Общи държавни служби", "Отбрана и сигурност", "Образование", "Здравеопазване", "Социално осигуряване, подпомагане и грижи",
       "Благоустройство, комунални услуги и околна среда", "Култура, спорт и почивно дело", "Икономически дейности и услуги", "Некласифицирани"]
SUB = {2: "Изпълнителни и законодателни органи (администрация)", 6: "Полиция, вътрешен ред и сигурност", 15: "Жилищно строителство, благоустройство, комунално стопанство",
       16: "Опазване на околната среда", 18: "Физическа култура и спорт", 19: "Култура", 23: "Транспорт и съобщения", 25: "Туризъм"}

places = json.load(open("data/places.json"))["oblasts"]
norm = lambda s: re.sub(r"\s+", " ", re.sub(r"^(Община|Столична община)\s*", "", str(s))).strip().lower()
byname = {}
for o in places:
    for m in o["municipalities"]:
        byname.setdefault(norm(m["name"]), []).append((o["name"], m["code"]))
byname["столична"] = [("София (столица)", "SOF46")]
# различно изписване в МФ
for a, b in {"вълчидол": "вълчи дол", "добричка": "добрич-селска", "бобовдол": "бобов дол", "лесичево": "лесичово", "": "столична"}.items():
    if b in byname: byname[a] = byname[b]

wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
out, prefix_obl, unmatched, partial = {}, {}, set(), {}
sheets = []
for ws in wb.worksheets:
    m = re.match(r"(\d{4})", ws.title)
    if not m: continue
    year = int(m.group(1)); rows = list(ws.iter_rows(values_only=True))
    euro = "EURO" in ws.title.upper() or any("евро" in str(c or "") for r in rows[:7] for c in r)
    quarter = str(rows[2][1] or "")
    if "декември" not in quarter: partial[year] = quarter.strip()
    sheets.append((year, rows, euro))
# първо: ЕБК-префикс → област от еднозначните имена
for year, rows, euro in sheets:
    for r in rows[8:]:
        if not r[0] or not str(r[0]).isdigit(): continue
        c = byname.get(norm(r[1]), [])
        if len(c) == 1: prefix_obl.setdefault(str(r[0])[:2], c[0][0])
for year, rows, euro in sheets:
    k = 1 if euro else 1 / EUR
    for r in rows[8:]:
        if not r[0] or not str(r[0]).isdigit(): continue
        c = byname.get(norm(r[1]), [])
        if len(c) > 1: c = [x for x in c if x[0] == prefix_obl.get(str(r[0])[:2])]
        if len(c) != 1: unmatched.add(f"{r[0]} {r[1]}"); continue
        code = c[0][1]
        v = lambda i: round((r[i] or 0) * k) if i < len(r) and isinstance(r[i], (int, float)) else 0
        out.setdefault(code, {})[str(year)] = {"f": [v(i) for i in range(28, 37)], "s": {str(i): v(i) for i in SUB}}

json.dump({"source": "Министерство на финансите, отговор по ЗДОИ № У-ЗДОИ-137/23.11.2026 (касово изпълнение на бюджетите на общините)",
           "currency": "EUR", "rate": EUR, "partial": partial, "functions": FUN, "sub": {str(k): v for k, v in SUB.items()}, "munis": out},
          open("data/muni-functions.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("общини:", len(out), "непознати:", sorted(unmatched)[:10], "непълни години:", partial)
