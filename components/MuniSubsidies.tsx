import Link from "next/link";
import { SectionTitle } from "@/components/ui";
import { data } from "@/lib/data";
import { personHref } from "@/lib/local";
import { firmUrl } from "@/lib/procurement";

type Y = { n: number; total: number; top: [string, number, number, number][] };
type F = { years: number[]; updated: string; munis: Record<string, Record<string, Y>>; links: { code: string; year: number; name: string; eur: number; eik: string; firm: string; person: string; slug: string; role: string }[] };
const eur = (n: number) => `${n.toLocaleString("bg-BG")} €`;

/** Земеделски субсидии (ДФЗ) за фирмите в общината, с възможни връзки с местната власт. */
export async function MuniSubsidies({ code }: { code: string }) {
  const f = await data<F>("dfz/munis.json").catch(() => null);
  const m = f?.munis[code];
  if (!f || !m) return null;
  const years = Object.keys(m).map(Number).sort((a, b) => b - a);
  const y = years[0], Y = m[y];
  const links = f.links.filter((l) => l.code === code);
  return (
    <section id="subsidii" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Земеделски субсидии</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-3 max-w-3xl">
        Изплатено от ДФ „Земеделие“ за финансова {y} г. (16 октомври – 15 октомври) на фирми и кооперации от общината с над 10 000 € общо. Физическите лица не показваме. ДФЗ не публикува ЕИК и реже имената до 35 знака.
      </p>
      <p className="text-[15px] mb-3">{Y.n} получатели, общо <b>{eur(Y.total)}</b>.{years.length > 1 && m[years[1]] && <> За {years[1]} г.: {m[years[1]].n} получатели, {eur(m[years[1]].total)}.</>}</p>
      {links.length > 0 && (
        <div className="ring-1 ring-[#e08a2e] rounded-sm p-3 bg-white mb-4 max-w-3xl text-[15px]">
          <p className="font-semibold mb-1">Възможно съвпадение по име с фирма на местната власт</p>
          <ul className="space-y-1">{links.map((l, i) => (
            <li key={i}>{l.name} — {eur(l.eur)} ({l.year} г.) · в Търговския регистър: <Link href={firmUrl(l.eik)}>{l.firm}</Link>, свързана с <Link href={personHref(l.slug)}>{l.person}</Link> ({l.role.toLowerCase()})</li>
          ))}</ul>
          <p className="text-sm text-muted mt-1">Съвпада името и общината, но без ЕИК не е сигурно, че е същата фирма. Повод за въпрос, не доказателство.</p>
        </div>
      )}
      <details className="text-[15px] max-w-3xl">
        <summary className="cursor-pointer font-semibold text-green">Получателите с най-много ({Math.min(Y.top.length, 40)})</summary>
        <table className="w-full num mt-2"><thead><tr className="text-sm text-muted text-left"><th>Получател</th><th className="text-right">Общо</th><th className="text-right">Директни плащания (ЕФГЗ)</th><th className="text-right">Развитие на селските райони и държавни помощи</th></tr></thead>
          <tbody>{Y.top.map(([n, t, a, b], i) => (
            <tr key={i} className="border-t border-rule"><td className="py-1">{n}</td><td className="text-right font-semibold">{eur(t)}</td><td className="text-right text-muted">{eur(a)}</td><td className="text-right text-muted">{eur(b)}</td></tr>
          ))}</tbody></table>
        <p className="text-sm text-muted mt-2">Източник: <a href="https://seu.dfz.bg/seu/f?p=727:8110" target="_blank" rel="noreferrer">ДФЗ, „Данни за изплатени субсидии“</a>. Суми в евро по фиксирания курс 1,95583.</p>
      </details>
    </section>
  );
}

/** Земеделски субсидии за фирми на това лице (по име и община, без ЕИК). */
export async function PersonSubsidies({ slug }: { slug: string }) {
  const f = await data<F>("dfz/munis.json").catch(() => null);
  const list = f?.links.filter((l) => l.slug === slug) ?? [];
  if (!list.length) return null;
  return (
    <section className="mb-10" id="subsidii">
      <SectionTitle>Земеделски субсидии за свързани фирми</SectionTitle>
      <ul className="space-y-1 text-[15px]">{list.map((l, i) => (
        <li key={i}><Link href={firmUrl(l.eik)}>{l.firm}</Link>: {eur(l.eur)} от ДФ „Земеделие“ за {l.year} г. (в справката: „{l.name}“)</li>
      ))}</ul>
      <p className="text-sm text-muted mt-2 max-w-3xl">ДФЗ не публикува ЕИК: съвпадат името на фирмата и общината. Възможно съвпадение по име, не доказателство.</p>
    </section>
  );
}
