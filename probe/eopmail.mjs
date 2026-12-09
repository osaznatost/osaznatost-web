// Официалните имейли на общините от ЦАИС ЕОП (OCDS, buyer.contactPoint.email)
const W = "Банско, Кресна, Разлог, Симитли, Хаджидимово, Руен, Сунгурларе, Бяла, Долни чифлик, Елена, Златарица, Лясковец, Павликени, Стражица, Сухиндол, Белоградчик, Грамада, Кула, Козлодуй, Криводол, Оряхово, Хайредин, Тервел, Бобов дол, Бобошево, Вълчедръм, Якимово, Батак, Брацигово, Пещера, Ракитово, Стрелча, Ковачевци, Трън, Долни Дъбник, Кнежа, Левски, Пордим, Брезово, Калояново, Перущица, Раковски, Сопот, Стамболийски, Две могили, Алфатар, Главиница, Кайнарджа, Ситово, Тутракан, Баните, Борино, Девин, Доспат, Долна баня, Златица, Челопеч, Братя Даскалови, Гълъбово, Маджарово, Симеоновград, Каспичан, Нови пазар, Смядово".split(", ");
const norm = (s) => s.toUpperCase().replace(/["„“”]/g, "").replace(/\s+/g, " ").trim();
const want = new Map(W.map((w) => [norm("ОБЩИНА " + w), w]));
const key = (d) => { const [y, m, dd] = d.split("-"); return `Автоматично генерирани данни за обявления, публикувани в ЦАИС ЕОП на ${dd}.${m}.${y} г., съгласно стандарт OCDS.json`; };
const found = {};
const day = (t) => new Date(t).toISOString().slice(0, 10);
for (let i = 1; i <= 240; i++) {
  const d = day(Date.now() - i * 864e5);
  let rel = [];
  try { const r = await fetch(`https://storage.eop.bg/open-data-${d}/${encodeURIComponent(key(d))}`); if (!r.ok) continue; rel = JSON.parse((await r.text()).replace(/^﻿/, "")).releases ?? []; } catch { continue; }
  for (const r of rel) for (const p of [r.buyer, ...(r.parties ?? []).filter((x) => x.roles?.includes("buyer"))]) {
    if (!p?.name) continue;
    const w = want.get(norm(p.name)); if (!w) continue;
    const e = (p.contactPoint?.email || "").trim().toLowerCase(); if (!e) continue;
    const loc = p.address?.locality || "";
    (found[w] ??= {})[`${e} | ${loc}`] = ((found[w] ?? {})[`${e} | ${loc}`] ?? 0) + 1;
  }
}
for (const w of W) console.log("MAIL", w, "=>", JSON.stringify(found[w] ?? {}));
