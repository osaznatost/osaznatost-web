// Анализи върху всички договори (scripts/build-analytics.mjs): качество на стойността, HHI, сектор, области.
import { data } from "@/lib/data";

export type Quality = { n: number; value: number };
export type PlaceAgg = { n: number; value: number; single: number | null; direct: number | null; buyers?: number };
export type HhiRow = { eik: string; name: string; n: number; value: number; suppliers: number; hhi: number; top: { eik: string; name: string; share: number }; muni: string | null; oblast: string | null };
export type Analytics = {
  updated: string; from3: string; contracts: number;
  quality: { framework: Quality; bad: Quality; dup: Quality };
  national: PlaceAgg; hhiHigh: HhiRow[]; hhiCounted: number; hhiHighCount: number;
  cpvPct: Record<string, { n: number; p: number[] }>;
  oblasts: (PlaceAgg & { oblast: string })[]; munis: Record<string, PlaceAgg & { name: string; oblast: string }>;
  singleValueShare?: number | null;
  years?: { k: string; n: number; value: number; singleV: number | null }[];
  months?: { k: string; n: number; value: number; singleV: number | null }[];
  flows?: { b: string; bn: string; d: string; s: string; sn: string; n: number; v: number }[];
};

export const analytics = () => data<Analytics>("proc/analytics.json");

export const VALUE_FLAG: Record<string, string> = {
  f: "Рамково споразумение: стойността е таван за бъдещи заявки, не реална покупка. Не я броим в сумите.",
  "b:huge": "Вероятно грешна стойност: над 2 млрд. €. Не я броим в сумите.",
  "b:over": "Вероятно грешна стойност: над 20 пъти над прогнозната (често е объркана запетая или е въведена обща сума за години). Не я броим в сумите.",
  "b:unit": "Вероятно единична цена, не обща стойност: под 1/500 от прогнозата. Не я броим в сумите.",
  d: "Същият договор е публикуван повече от веднъж. Броим го само веднъж.",
};

/** Бележка за стойността на договора (рамково, вероятно грешна, двойно публикуван); null, ако е наред. */
export async function valueFlag(id: string): Promise<string | null> {
  const n = Number(String(id).split("|")[0]) || 0;
  const shard = await data<Record<string, string>>(`proc/value-flags/${String(n % 20).padStart(2, "0")}.json`);
  return shard?.[id] ?? null;
}

/** Къде е стойността спрямо другите договори в същия CPV раздел: процентил 1–99 и броят договори в раздела. */
export async function cpvPercentile(cpv: string | null | undefined, value: number | null | undefined) {
  const d = String(cpv ?? "").slice(0, 2);
  if (!value || value <= 0 || !/^\d\d$/.test(d)) return null;
  const s = (await analytics())?.cpvPct[d];
  if (!s) return null;
  let i = 0; while (i < s.p.length && s.p[i] < value) i++;
  return { pct: Math.max(1, i), n: s.n, median: s.p[49], division: d };
}

type HhiFile = { updated: string; from: string; buyers: Record<string, [number, number, number, string, string, number, number]> };
/** Концентрация при възложителя за последните 3 години (всички договори, чисти стойности). */
export async function buyerHhi(eik: string) {
  const f = await data<HhiFile>("proc/buyer-hhi.json");
  const r = f?.buyers[eik];
  if (!r) return null;
  const [h, n, top, topEik, topName, total, suppliers] = r;
  return { hhi: h / 1000, n, topShare: top / 1000, topEik, topName, total, suppliers, from: f!.from };
}

// Имена на разделите на CPV (първите 2 цифри).
export const CPV_DIV: Record<string, string> = {
  "03": "Селскостопански продукти", "09": "Горива и енергия", "14": "Минни продукти", "15": "Храни и напитки", "16": "Селскостопанска техника", "18": "Облекло", "19": "Кожи и текстил", "22": "Печатни материали", "24": "Химически продукти", "30": "Офис и компютърна техника", "31": "Електрически машини", "32": "Радио, телевизия, комуникации", "33": "Медицинско оборудване и лекарства", "34": "Транспортно оборудване", "35": "Охрана, отбрана", "37": "Музикални и спортни стоки", "38": "Лабораторно оборудване", "39": "Обзавеждане", "41": "Вода", "42": "Промишлени машини", "43": "Минна и строителна техника", "44": "Строителни материали", "45": "Строителство", "48": "Софтуер", "50": "Ремонт и поддръжка", "51": "Монтаж", "55": "Хотели и ресторанти", "60": "Транспорт", "63": "Спомагателни транспортни услуги", "64": "Пощи и телекомуникации", "65": "Комунални услуги", "66": "Финансови услуги", "70": "Недвижими имоти", "71": "Архитектура и инженеринг", "72": "ИТ услуги", "73": "Научни изследвания", "75": "Държавно управление", "76": "Нефт и газ (услуги)", "77": "Земеделие и горско стопанство (услуги)", "79": "Бизнес услуги", "80": "Образование", "85": "Здравеопазване и социални услуги", "90": "Отпадъци и почистване", "92": "Култура и спорт", "98": "Други услуги",
};
