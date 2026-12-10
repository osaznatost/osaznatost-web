// Дружествата, търгувани на Българска фондова борса.
// Списък на емисиите: свободните референтни данни на БФБ (rss.bse-sofia.bg/?page=ReferenceData, „Информация свободен достъп“).
// ЕИК по LEI: отворените данни на GLEIF (api.gleif.org, CC0) — полето registeredAs.
// Цени не се теглят: данните със закъснение са за абонати и чакаме писмен отговор от БФБ.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";

const UA = { "User-Agent": "osaznatost-bot/1.0 (+https://osaznatost.pavlin140.workers.dev)" };
const get = async (u, tries = 3) => {
  for (let i = 0; ; i++) {
    try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
    catch (e) { if (i + 1 >= tries) throw e; await new Promise((s) => setTimeout(s, 3000 * (i + 1))); }
  }
};
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

const xml = await get("http://rss.bse-sofia.bg/?page=ReferenceData");
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map((x) => [x[1], unesc(x[2])])));
if (items.length < 300) throw new Error(`ReferenceData: само ${items.length} емисии — вероятно грешка`);

// Само акции на български емитенти, които още се търгуват (без MTF International и без компенсаторни инструменти).
const SKIP = /International|EuroBridge|компенсаторни|борсово търгувани|облигации|държавни/i;
const shares = items.filter((x) => x.InstrumentType === "shares" && /^BG/.test(x.ISIN) && !x.LastTradingDate && !SKIP.test(x.MarketSegmentBG));

// ЕИК от GLEIF, на порции по 100 LEI.
const leis = [...new Set(shares.map((x) => x.LEI).filter(Boolean))];
const lei2 = {};
for (let i = 0; i < leis.length; i += 100) {
  const part = leis.slice(i, i + 100);
  const j = JSON.parse(await get(`https://api.gleif.org/api/v1/lei-records?filter[lei]=${part.join(",")}&page[size]=100`));
  for (const r of j.data ?? []) {
    const e = r.attributes.entity;
    lei2[r.id] = { eik: (e.registeredAs ?? "").replace(/\D/g, "") || null, status: e.status, legalForm: e.legalForm?.other ?? null };
  }
}

const seg = (s) => s.replace(/^Сегмент /, "").replace(/^акции /, "").replace(/^за /, "");
const companies = shares.map((x) => ({
  ticker: x.Ticker, isin: x.ISIN, lei: x.LEI || null, eik: lei2[x.LEI]?.eik ?? null,
  name: x.IssuerNameBG.replace(/\s+/g, " "), nameEn: x.IssuerNameEN || null,
  segment: x.MarketSegmentBG, segmentShort: seg(x.MarketSegmentBG), market: x.MIC,
  shares: Number(x.Volume) || null, nominal: Number(x.FaceValueInstrument) || null, nominalCurrency: x.FaceValueCurrency || null,
  currency: x.TradeCurrency || null, since: x.FirstTradingDate || null,
  liquidation: /ликвидация|несъстоятелност/i.test(x.IssuerNameBG),
})).sort((a, b) => a.name.localeCompare(b.name, "bg"));

// Някои дружества имат повече от една емисия акции (напр. привилегировани) — оставяме ги, но ги броим веднъж.
const byEik = new Set(companies.map((c) => c.eik).filter(Boolean));
mkdirSync("data/bse", { recursive: true });
const out = {
  source: "Българска фондова борса — референтни данни (свободен достъп), rss.bse-sofia.bg",
  sourceUrl: "http://rss.bse-sofia.bg/?page=ReferenceData",
  eikSource: "GLEIF — Global LEI Index (CC0), api.gleif.org",
  updated: new Date().toISOString().slice(0, 10),
  issues: companies.length, withEik: companies.filter((c) => c.eik).length, issuers: byEik.size,
  companies,
};
const prev = existsSync("data/bse/companies.json") ? JSON.parse(readFileSync("data/bse/companies.json", "utf8")) : null;
writeFileSync("data/bse/companies.json", JSON.stringify(out));
console.log(`БФБ: ${items.length} емисии общо; акции на БГ емитенти: ${companies.length}; с ЕИК: ${out.withEik}; емитенти: ${byEik.size}${prev ? ` (преди: ${prev.issues})` : ""}`);
