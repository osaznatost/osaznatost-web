// Земеделски субсидии: публичната справка на ДФ „Земеделие“ „Данни за изплатени субсидии за финансова година“
// (seu.dfz.bg, по чл. 98 от Регламент (ЕС) 2021/2116). Справката е формуляр (Oracle APEX) с по 50 реда на страница,
// затова се обхожда с браузър (Playwright) по области, бавно и с нашия User-Agent. Не заобикаля защити (няма такива).
// Пазим само юридическите лица (за физическите лица колоната „Фамилно име“ е попълнена) и само реда „ОБЩО“ за всеки бенефициент.
// Имената в справката са отрязани от ДФЗ до 35 знака; ЕИК не се публикува.
//   node scripts/fetch-dfz.mjs [години, напр. 2024,2025] [мин. сума в лв.]
// Изход: data/dfz/subsidies-<година>.json — { year, minLv, fetched, rows: [[име, област, община, ЕФГЗ, ЕЗФРСР, НБ, общо]] } (в лева, както е в справката)
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";

const YEARS = (process.argv[2] ?? "2024,2025").split(",");
const MIN = process.argv[3] ?? "20000";
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
const MINUTES = Number(process.env.MINUTES ?? 300);
const T0 = Date.now();
const URL0 = "https://seu.dfz.bg/seu/f?p=727:8110:::NO:::";
mkdirSync("data/dfz", { recursive: true });

const num = (s) => { const v = Number(String(s ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
async function retry(fn, n = 5) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= n) throw e; await new Promise((r) => setTimeout(r, 1500)); } } }
const browser = await chromium.launch();
const page = await browser.newPage({ userAgent: "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" });

for (const year of YEARS) {
  const f = `data/dfz/subsidies-${year}.json`;
  const prev = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
  const done = new Set(prev?.minLv === MIN ? prev.oblasti ?? [] : []);
  const rows = new Map((prev?.minLv === MIN ? prev.rows : []).map((r) => [r.slice(0, 3).join("\u0001"), r]));
  await page.goto(URL0, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
  const oblasti = (await page.$$eval("#P8110_OBLAST option", (os) => os.map((o) => o.value))).filter(Boolean);
  if (process.env.DEBUG) console.log("DBG области:", JSON.stringify(await page.$$eval("#P8110_OBLAST option", (os) => os.map((o) => [o.value, o.textContent.trim()]))));
  // Справка за цяла област е твърде тежка за сървъра на ДФЗ (над 5 мин.) — питаме по общини.
  const units = [];
  for (const ob of oblasti) {
    if (ONLY && !ONLY.has(ob)) continue;
    if (done.has(ob)) continue; // старият запис по области
    await retry(() => page.evaluate((o) => apex.item("P8110_OBLAST").setValue(o), ob));
    let ms = [];
    for (let k = 0; k < 40 && ms.length === 0; k++) { await page.waitForTimeout(500); ms = (await page.$$eval("#P8110_OBSHTINA option", (os) => os.map((o) => o.value))).filter(Boolean); }
    for (const m of ms) units.push([ob, m]);
  }
  console.log(`${year}: ${units.length} общини за справка, ${units.filter(([o, m]) => done.has(`${o}|${m}`)).length} вече готови`);
  let fails = 0, longPauses = 0;
  for (const [ob, mun] of units) {
    const key = `${ob}|${mun}`;
    if (done.has(key)) continue;
    try {
    if ((Date.now() - T0) / 60e3 > MINUTES) break;
    await page.goto(URL0, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await retry(() => page.evaluate(([y, o, m]) => { apex.item("P8110_FORYEAR").setValue(y); apex.item("P8110_OBLAST").setValue(o); apex.item("P8110_AMOUNT_FUND").setValue("TOTAL"); apex.item("P8110_AMOUNT_FTYPE").setValue("GT"); apex.item("P8110_AMOUNT_FILTER").setValue(m); }, [year, ob, MIN]));
    for (let k = 0; k < 40; k++) { if (await page.$(`#P8110_OBSHTINA option[value="${mun}"]`)) break; await page.waitForTimeout(500); }
    await retry(() => page.evaluate((m) => apex.item("P8110_OBSHTINA").setValue(m), mun));
    await page.waitForTimeout(1500);
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle", timeout: 300000 }).catch(() => {}), page.click("button:has-text('Покажи')")]);
    // Сървърът на ДФЗ отговаря бавно (1–3 мин.): чакаме таблицата с резултатите, а не просто мрежата.
    // Малките общини често нямат нито едно лице над прага: тогава няма страници, а съобщение „няма данни“.
    const loaded = await page.waitForSelector(".a-IRR-pagination-label, .a-IRR-noDataMsg, table.a-IRR-table", { timeout: 300000 }).then(() => true).catch(() => false);
    if (!loaded) throw new Error(`${key}: справката не се зареди`); // броим го като грешка → почивка при няколко поредни
    if (await page.$(".a-IRR-noDataMsg").then((e) => e && e.isVisible()).catch(() => false)) {
      done.add(key);
      console.log(`${year} ${key}: няма лица над прага`);
      writeFileSync(f, JSON.stringify({ year, minLv: MIN, fetched: new Date().toISOString().slice(0, 10), oblasti: [...done], complete: units.every(([o, m]) => done.has(`${o}|${m}`) || done.has(o)), rows: [...rows.values()] }));
      continue;
    }
    await page.waitForTimeout(2000);
    // Интерактивният отчет дава по 50 реда. Хващаме заявката на бутона „Напред“ и я повтаряме по 500 реда.
    let post = null;
    const onReq = (r) => { if (/wwv_flow\.ajax/.test(r.url()) && /p_widget_action=PAGE/.test(r.postData() || "")) post = r.postData(); };
    page.on("request", onReq);
    const nextBtn = await retry(() => page.$("button.a-IRR-button--pagination[title='Next']"));
    if (nextBtn) { await nextBtn.click().catch(() => {}); for (let k = 0; k < 240 && !post; k++) await page.waitForTimeout(250); }
    page.off("request", onReq);
    if (!post && nextBtn) { console.log(`${year} ${key}: не хванах заявката за следващата страница, ще опитам пак`); continue; }
    if (post) {
      // По 500 реда на заявка (по-големите сървърът прекъсва)
      let start = 1, total = 0, kept = 0, ok = true;
      for (;;) {
        const body = post.replace(/p_widget_action_mod=[^&]*/, "p_widget_action_mod=" + encodeURIComponent(`pgR_min_row=${start}max_rows=500rows_fetched=500`)).replace(/p_widget_num_return=\d+/, "p_widget_num_return=500");
        let html = null;
        for (let k = 0; k < 4 && html === null; k++) {
          try { const r = await page.request.post("https://seu.dfz.bg/seu/wwv_flow.ajax", { data: body, headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" }, timeout: 300000 }); html = r.ok() ? await r.text() : null; }
          catch { await page.waitForTimeout(5000 * (k + 1)); }
        }
        if (html === null) { ok = false; break; }
        const got = await page.evaluate((h) => { const d = new DOMParser().parseFromString(`<table>${h}</table>`, "text/html"); return [...d.querySelectorAll("tr")].map((tr) => [...tr.cells].map((c) => c.textContent.trim())).filter((r) => r.length >= 18 && r[0] !== "Име или код на бенефициент"); }, html);
        for (const r of got) {
          if (r[6] !== "ОБЩО") continue;
          if (r[1] && r[1] !== "-") continue;
          rows.set([r[0], r[3], r[4]].join("\u0001"), [r[0], r[3], r[4], num(r[11]), num(r[13]), num(r[15]), num(r[17])]);
          kept++;
        }
        total += got.length;
        if (process.env.DEBUG && start === 1) console.log("DBG chunk", html.length, got.length, JSON.stringify(got[0]).slice(0, 200));
        if (got.length < 500) break;
        start += 500;
        await page.waitForTimeout(1000);
      }
      if (ok) {
        done.add(key);
        console.log(`${year} ${key}: ${total} реда, ${kept} юридически лица`);
        await page.waitForTimeout(20000); // щадим сървъра на ДФЗ: след няколко поредни справки спира да отговаря
        writeFileSync(f, JSON.stringify({ year, minLv: MIN, fetched: new Date().toISOString().slice(0, 10), oblasti: [...done], complete: units.every(([o, m]) => done.has(`${o}|${m}`) || done.has(o)), rows: [...rows.values()] }));
        continue;
      }
    }
    console.log(`${year} ${ob}: заявката за всички редове не мина, по страници`);
    let pages = 0, kept = 0;
    for (;;) {
      await page.waitForTimeout(800);
      let got = [];
      for (let k = 0; k < 5; k++) {
        try { got = await page.$$eval("table tr", (trs) => trs.map((tr) => [...tr.cells].map((c) => c.textContent.trim())).filter((r) => r.length >= 18)); break; }
        catch { await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(1500); }
      }
      for (const r of got) {
        if (r[6] !== "ОБЩО") continue; // само обобщението по бенефициент
        if (r[1] && r[1] !== "-") continue; // физическо лице (има фамилия) — не пазим
        rows.set([r[0], r[3], r[4]].join("\u0001"), [r[0], r[3], r[4], num(r[11]), num(r[13]), num(r[15]), num(r[17])]);
        kept++;
      }
      if (pages % 20 === 0) console.log(`  … ${ob}: страница ${pages + 1}, ${rows.size} общо`);
      pages++;
      const next = await page.$("button.a-IRR-button--pagination[title='Next'], button.a-IRR-button--pagination[aria-label='Next'], button.a-IRR-button--pagination[title='Следващ']");
      if (process.env.DEBUG && pages === 1) console.log("DBG", got.length, JSON.stringify(await page.$$eval("button.a-IRR-button--pagination, .a-IRR-pagination-label", (bs) => bs.map((b) => b.outerHTML.slice(0, 160)))), [...new Set(got.map((r) => r[4]))].join(","));
      if (!next || (await next.isDisabled().catch(() => true))) break;
      const before = got.map((r) => r.join("|")).join("\n"); // заглавният ред е еднакъв на всяка страница: сравняваме цялата таблица
      await next.click();
      // страницирането е с AJAX или с презареждане: чакаме таблицата да се смени
      let changed = false;
      for (let k = 0; k < 30; k++) { await page.waitForTimeout(500); const first = await page.$$eval("table tr", (trs) => trs.map((tr) => [...tr.cells].map((c) => c.textContent.trim())).filter((r) => r.length >= 18).map((r) => r.join("|")).join("\n")).catch(() => null); if (first && first !== before) { changed = true; break; } }
      if (!changed || pages > 2000) break; // последната страница или нещо се е объркало
    }
    // Само ако резултатите са на една страница (няма бутон „Напред“) — тогава са пълни.
    if (pages === 1 && !nextBtn) { done.add(key); console.log(`${year} ${key}: 1 стр., ${kept} юридически лица`); }
    writeFileSync(f, JSON.stringify({ year, minLv: MIN, fetched: new Date().toISOString().slice(0, 10), oblasti: [...done], complete: units.every(([o, m]) => done.has(`${o}|${m}`) || done.has(o)), rows: [...rows.values()] }));
      fails = 0;
    } catch (e) {
      console.log(`${year} ${ob}: грешка ${e.name}: ${String(e.message).slice(0, 120)}`);
      // Сървърът на ДФЗ е бавен и при натоварване спира да отговаря: почивка, а след 3 поредни грешки спираме до следващото пускане.
      // След няколко поредни справки сървърът на ДФЗ спира да отговаря за известно време: дълга почивка и продължаваме.
      if (++fails >= 3) {
        if (++longPauses > 3 || (Date.now() - T0) / 60e3 > MINUTES - 15) { console.log("ДФЗ не отговаря — спирам до следващото пускане"); break; }
        console.log("ДФЗ не отговаря — почивка 12 мин.");
        fails = 0;
        await page.waitForTimeout(12 * 60000);
        continue;
      }
      await page.waitForTimeout(90000);
    }
  }
}
await browser.close();
