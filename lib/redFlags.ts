import type { Annex, Contract } from "@/lib/procurement";
import { THRESHOLDS } from "@/lib/buyerAnalysis";
import { buyerContracts, politicalLinks, supplierContracts } from "@/lib/procurement";
import { foundedDate, sharedPeople, trHitsMany, trMany, type TrHit } from "@/lib/tr";
import { kzkByUnp } from "@/lib/kzk";
import { napDebtsMany } from "@/lib/napDebtors";
import { data } from "@/lib/data";
import { legalException } from "@/lib/legalException.mjs";

import { politicalStrength } from "@/lib/politicalFlag.mjs";
import { signalFlags, tenderSignal } from "@/lib/tenderSignal";
/** Сила на личния интерес на политик във фирмата: 2 силна, 1 възможна (само по имена), 0 няма (вкл. държавни и общински дружества). */
export const personalLink = (eik: string): number => politicalStrength(politicalLinks(eik));
export const strongestLink = (eiks: string[]) => Math.max(0, ...eiks.map(personalLink));
/** Същото, но и по Търговския регистър с историята (кметове, съветници, депутати, министри):
 *  лицето е вписано във фирмата → 2; фирмата е на негов бивш или настоящ съдружник → 1. */
export async function linkStrength(eiks: string[]) {
  try { return await linkInner(eiks); } catch { return strongestLink(eiks); }
}
/** Силата на връзката за всяка фирма поотделно (2 = собствена или депутат/декларация, 1 = през съдружник или съименник). */
export async function linkMap(eiks: string[]): Promise<Map<string, number>> {
  const M = await trHitsMany(eiks).catch(() => new Map<string, TrHit[]>());
  return new Map(eiks.map((e) => [e, Math.max(strongestLink([e]), ...((M.get(e) ?? M.get(e.slice(0, 9)) ?? []) as TrHit[]).map((h) => (h.k === "own" ? 2 : 1)), 0)]));
}
async function linkInner(eiks: string[]) {
  const M = await trHitsMany(eiks);
  const tr = Math.max(0, ...[...M.values()].flat().map((h) => (h.k === "own" ? 2 : 1)));
  return Math.max(strongestLink(eiks), tr);
}

/** Червени флагове по образеца на Европейската служба за борба с измамите (OLAF) и инструмента на ЕК за ранно предупреждение.
 *  Всеки флаг е повод за въпрос, не доказателство. Индексът е сума от теглата, най-много 100. */
export type Flag = { id: string; label: string; why: string; weight: number };

const NO_COMPETITION = /договаряне без|пряко договаряне|без предварително обявление|без публикуване/i;

/** Контекст за договора: зависимост на фирмата от този възложител, дял на фирмата при възложителя
 *  и фирми с общи хора сред другите изпълнители на възложителя (симулирана конкуренция). Тежко: само на страницата на договора. */
export type Ctx = { depShare: number; depTotal: number; buyerShare: number; buyerTotal: number; shared: { name: string; firms: string[] }[] };
export async function contractContext(c: Contract): Promise<Ctx | null> {
  try { return await ctxInner(c); } catch { return null; }
}
async function ctxInner(c: Contract): Promise<Ctx | null> {
  const e = c.supplier_eiks[0];
  if (!e) return null;
  const [sc, bc] = await Promise.all([supplierContracts(e, 400).catch(() => []), buyerContracts(c.buyer_eik, 400).catch(() => [])]);
  const sum = (xs: Contract[]) => xs.reduce((a, x) => a + (x.contract_value_eur ?? 0), 0);
  const depTotal = sum(sc), withBuyer = sum(sc.filter((x) => x.buyer_eik === c.buyer_eik));
  const buyerTotal = sum(bc), mine = sum(bc.filter((x) => x.supplier_eiks.includes(e)));
  const others = [...new Set(bc.flatMap((x) => x.supplier_eiks))].slice(0, 25);
  const shared = (await sharedPeople(others).catch(() => [])).filter((x) => x.firms.includes(e.slice(0, 9)));
  return { depShare: depTotal ? withBuyer / depTotal : 0, depTotal, buyerShare: buyerTotal ? mine / buyerTotal : 0, buyerTotal, shared };
}

export async function contractFlags(c: Contract, annexes: Annex[] = [], political: number | boolean = 0, ctx: Ctx | null = null): Promise<Flag[]> {
  const f: Flag[] = [];
  const v = c.contract_value_eur ?? 0, est = c.estimated_value_eur ?? 0;
  const ex = legalException(c.tender_name);
  if (c.offers_count === 1) f.push({ id: "single", label: "Само една оферта", why: "Няма с кого да се сравни цената.", weight: ex ? 5 : 25 });
  if (c.procedure_type && NO_COMPETITION.test(c.procedure_type)) f.push({ id: "direct", label: "Без открит конкурс", why: `Процедура: ${c.procedure_type.toLowerCase()}.`, weight: ex ? 5 : 20 });
  if (ex && f.length) f.push({ id: "legal", label: "Законово обяснение", why: `${ex.why} Затова горните флагове тежат по-малко.`, weight: 0 });
  if (est > 0 && v > est * 1.05) f.push({ id: "over", label: "Над прогнозната стойност", why: `Договорът е с ${Math.round((v / est - 1) * 100)}% над очакваното от възложителя.`, weight: 10 });
  // При договаряне без обявление прогнозата често се определя след преговорите, затова там флагът не носи информация.
  if (est > 0 && c.offers_count === 1 && v >= est * 0.97 && v <= est * 1.0001 && !(c.procedure_type && NO_COMPETITION.test(c.procedure_type))) f.push({ id: "exact", label: "Цена почти равна на прогнозата", why: "Единственият участник предлага почти точно колкото възложителят е очаквал.", weight: 10 });
  const added = annexes.reduce((s, a) => s + Math.max(0, a.value_difference_eur ?? 0), 0);
  if (v > 0 && added / v > 0.1) f.push({ id: "annex", label: "Оскъпяване с анекси", why: `Анексите добавят ${Math.round((added / v) * 100)}% към цената.`, weight: added / v > 0.3 ? 20 : 12 });
  if ((c.disqualified_offers_count ?? 0) > 0 && (c.offers_count ?? 0) - (c.disqualified_offers_count ?? 0) <= 1) f.push({ id: "disq", label: "Отстранени конкуренти", why: `Отстранени ${c.disqualified_offers_count} оферти и остава един кандидат.`, weight: 15 });
  const works = /строител|works/i.test(c.contract_type ?? "");
  const th = works ? THRESHOLDS.works : THRESHOLDS.other;
  if (v > th * 0.9 && v < th) f.push({ id: "threshold", label: "Точно под прага", why: "Стойността е малко под прага, над който е нужна по-строга процедура.", weight: 10 });
  const pol = political === true ? 2 : Number(political) || 0;
  if (pol === 2) f.push({ id: "political", label: "Връзка с политик", why: "Изпълнителят е свързан с депутат или фирмата е посочена в декларацията на длъжностно лице.", weight: 20 });
  if (pol === 1) f.push({ id: "political_name", label: "Възможна връзка с длъжностно лице", why: "По Търговския регистър фирмата е на човек, който е бил съдружник или управител заедно с длъжностно лице, или собственикът е със същите три имена. Може да е съименник: проверете.", weight: 10 });
  if (c.has_subcontractors && Number(String(c.subcontracting_percent ?? "").replace(",", ".")) >= 50) f.push({ id: "sub", label: "Голям дял на подизпълнители", why: `Подизпълнителите поемат ${c.subcontracting_percent}% от работата.`, weight: 8 });
  const young = c.contract_date ? (await (async () => { const tr = await trMany(c.supplier_eiks); return c.supplier_eiks.map((e) => ({ e, d: foundedDate(tr.get(e.slice(0, 9)) ?? null) })); })()).find(({ d }) => d && Date.parse(c.contract_date!) >= Date.parse(d) && Date.parse(c.contract_date!) - Date.parse(d) < 365 * 864e5) : undefined;
  if (young) f.push({ id: "new", label: "Нова фирма", why: `Изпълнителят е създаден по-малко от година преди договора (${young.d!.endsWith("-01-01") ? `${young.d!.slice(0, 4)} г.` : young.d!.split("-").reverse().join(".")}, по Търговския регистър).`, weight: 15 });
  // Длъжник към НАП: включен в публичния списък преди датата на договора (по ЗОП това е основание за отстраняване, чл. 54, ал. 1, т. 3).
  if (c.contract_date) {
    const debts = await napDebtsMany(c.supplier_eiks ?? []).catch(() => new Map());
    const d = [...debts.values()].find((x) => x.since && x.since <= c.contract_date!);
    if (d) f.push({ id: "debtor", label: "Длъжник към държавата", why: `Изпълнителят е в публичния списък на НАП за неплатени данъци и осигуровки от ${d.since!.split("-").reverse().join(".")} (сега ${Math.round(d.eur).toLocaleString("bg-BG")} €), т.е. преди договора. По закон такива задължения са основание за отстраняване от поръчка, освен ако са под 1% от оборота.`, weight: 10 });
  }
  // КЗК е отменила решение на възложителя по същата поръчка (по УНП)
  const kz = (await kzkByUnp(c.unp).catch(() => [])).filter((x) => x.outcome === "отменено");
  // Възможно разделяне на поръчка (scripts/build-risk.mjs → data/proc/split.json): [брой, сума €, от, до, праг €]
  const sp = (await data<Record<string, [number, number, string, string, number]>>("proc/split.json").catch(() => null))?.[c.id];
  if (sp) f.push({ id: "split", label: "Възможно разделяне на поръчка", why: `Същият възложител е възложил на тази фирма ${sp[0]} отделни поръчки от същия вид (по CPV) за ${Math.round((Date.parse(sp[3]) - Date.parse(sp[2])) / 864e5) + 1} дни (${sp[2].split("-").reverse().join(".")} – ${sp[3].split("-").reverse().join(".")}), всеки под прага от ${sp[4].toLocaleString("bg-BG")} €, а заедно ${sp[1].toLocaleString("bg-BG")} €. Разделянето на поръчка, за да се избегне по-строга процедура, е забранено (чл. 21, ал. 4 от ЗОП), но може и да има законно обяснение.`, weight: 15 });
  if (kz.length) f.push({ id: "kzk", label: "Отменено от КЗК", why: `Комисията за защита на конкуренцията е отменила решение на възложителя по тази поръчка като незаконосъобразно (${kz.map((x) => x.no ?? x.id).join(", ")}).`, weight: 15 });
  if (ctx) {
    if (ctx.depTotal >= 100000 && ctx.depShare >= 0.8) f.push({ id: "dependent", label: "Зависима от един възложител", why: `${Math.round(ctx.depShare * 100)}% от всички поръчки на фирмата са от този възложител.`, weight: 10 });
    if (ctx.buyerTotal >= 1e6 && ctx.buyerShare >= 0.2) f.push({ id: "concentration", label: "Голям дял при възложителя", why: `Фирмата е получила ${Math.round(ctx.buyerShare * 100)}% от парите по поръчките на този възложител.`, weight: ctx.buyerShare >= 0.35 ? 12 : 8 });
    if (ctx.shared.length) f.push({ id: "shared", label: "Общи хора с други изпълнители", why: `${ctx.shared.slice(0, 2).map((x) => x.name).join(", ")} ${ctx.shared.length > 1 ? "са" : "е"} и в друга фирма, която печели поръчки от същия възложител. Конкуренцията може да е привидна.`, weight: 12 });
  }
  const LABEL: Record<string, string> = { short: "Кратък срок за оферти", changes: "Чести промени в условията" };
  for (const [id, w, why] of signalFlags(await tenderSignal(c.tender_id)) as [string, number, string][]) f.push({ id, label: LABEL[id], why, weight: w });
  return f;
}
export const riskScore = (flags: Flag[]) => Math.min(100, flags.reduce((s, x) => s + x.weight, 0));
export const riskLabel = (s: number) => (s >= 45 ? { t: "висок", cls: "bg-red text-white" } : s >= 20 ? { t: "среден", cls: "bg-[#e08a2e] text-white" } : s > 0 ? { t: "нисък", cls: "bg-surface" } : { t: "няма флагове", cls: "bg-surface text-muted" });
