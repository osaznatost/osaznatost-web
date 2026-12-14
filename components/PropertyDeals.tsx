// Решения на общинския съвет за общинско имущество в полза на фирма, свързана с длъжностно лице — в профила на лицето и на фирмата.
import Link from "next/link";
import { propertyDeals, type Deal, type DealFirm } from "@/lib/propertyDeals";
const tc = (s: string) => s.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
import { powerLinks, trFor } from "@/lib/tr";
import { firmUrl } from "@/lib/procurement";

function Box({ deals, lead }: { deals: Deal[]; lead: React.ReactNode }) {
  return (
    <section id="imushtestvo" className="mb-10 border-2 border-red rounded-sm p-4 sm:p-5 scroll-mt-32 lg:scroll-mt-20">
      <p className="text-sm font-semibold text-red">Общинско имущество към свързана фирма</p>
      <p className="text-[15px] mt-1">{lead}</p>
      <ul className="mt-2 space-y-2 text-[15px]">{deals.map((d) => (
        <li key={`${d.code}-${d.number}`}>
          <Link href={firmUrl(d.firm.eik)} className="font-semibold">{d.firm.name}</Link>
          {" — "}{d.firm.via ? <>фирма на <b>{d.firm.via}</b>, бивш или настоящ съдружник на </> : <>фирма на </>}<Link href={`/lica/${d.firm.slug}#svarzani`}>{d.firm.who}</Link>.
          {" "}Решение № {d.number} от {d.date.split("-").reverse().join(".")}: {d.title.slice(0, 160)}{d.url ? <> · <a href={d.url} target="_blank" rel="noreferrer">текстът на решението</a></> : null}
        </li>
      ))}</ul>
      <p className="text-xs text-muted mt-2">Продажба, наем, право на строеж, концесия и др. Връзката е по Търговския регистър; фирмата е намерена по името ѝ в текста на решението. Сигнал е повод за въпрос, не доказателство.</p>
    </section>
  );
}

/** В профила на длъжностното лице: решенията в неговата община за имущество към негови или на съдружниците му фирми. */
export async function PersonDeals({ code, slug }: { code: string; slug: string }) {
  const deals = await propertyDeals(code, undefined, slug).catch(() => []);
  if (!deals.length) return null;
  return <Box deals={deals} lead={<>Общинският съвет е взел {deals.length} решени{deals.length > 1 ? "я" : "е"} за общинско имущество, в {deals.length > 1 ? "които" : "което"} се споменава фирма, свързана с това лице.</>} />;
}

/** В профила на фирмата: решенията в общините на свързаните с нея длъжностни лица. */
export async function firmDeals(eik: string) {
  const e = eik.slice(0, 9);
  // Само името на тази фирма във всяка община, без целия списък с фирмите на длъжностните лица (tr-links/<код>.json):
  // при фирми, свързани с лица в много общини (напр. Софарма), той надхвърляше паметта на Worker-а.
  const [hits, me] = await Promise.all([powerLinks(eik).catch(() => []), trFor(eik).catch(() => null)]);
  if (!me?.name || !hits.length) return [];
  const by = new Map<string, DealFirm[]>();
  for (const h of hits) {
    if (!h.code || h.code === "MP" || h.code === "GOV") continue;
    const via = (h as { k?: string; partner?: string }).k === "partner" ? tc((h as { partner?: string }).partner ?? "") : null;
    by.set(h.code, [...(by.get(h.code) ?? []), { eik: e, name: me.name, slug: h.s, who: tc(h.name), via }]);
  }
  const all: Deal[] = [];
  for (const [code, firms] of by) all.push(...(await propertyDeals(code, firms.slice(0, 1)).catch(() => [])).map((d) => ({ ...d, firm: { ...d.firm } })));
  return [...new Map(all.map((d) => [`${d.code}-${d.number}`, d])).values()];
}
export async function FirmDeals({ eik }: { eik: string }) {
  const deals = await firmDeals(eik).catch(() => []);
  if (!deals.length) return null;
  return <Box deals={deals} lead={<>Фирмата се споменава в {deals.length} решени{deals.length > 1 ? "я" : "е"} на общински съвет за общинско имущество, а е свързана с длъжностно лице в същата община.</>} />;
}
