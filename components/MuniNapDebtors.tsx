import Link from "next/link";
import { SectionTitle } from "@/components/ui";
import { data } from "@/lib/data";
import { firmUrl } from "@/lib/procurement";

type M = { n: number; sum: number; max: number; over100k: number; top5: number; top: [string, string, string, number, string | null][] };
type F = { asOf: string | null; total: number; located: number; munis: Record<string, M> };
const eur = (n: number) => `${Math.round(n).toLocaleString("bg-BG")} €`;
const mln = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("bg-BG", { maximumFractionDigits: 1 })} млн. €` : eur(n));
const d = (s: string | null) => (s ? s.split("-").reverse().join(".") : "—");

/** Фирмите със седалище в общината от публичния списък на длъжниците към НАП (чл. 182, ал. 3, т. 2 от ДОПК). */
export async function MuniNapDebtors({ code, name }: { code: string; name: string }) {
  const f = await data<F>("proc/nap-debtors/by-muni.json").catch(() => null);
  if (!f) return null;
  const m = f.munis[code];
  const part = f.located < f.total;
  return (
    <section id="nap" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Фирми с дългове към НАП</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-3 max-w-3xl">
        Фирми и търговци със седалище в община {name}, които НАП публикува като длъжници (неплатени данъци и осигуровки над 2 556 €), към {d(f.asOf)}. Част от тях може вече да са платили след тази дата.
      </p>
      {m ? (
        <>
          <p className="text-[15px] mb-3 max-w-3xl">
            <b>{m.n}</b> фирми дължат общо <b>{mln(m.sum)}</b>, средно {eur(m.sum / m.n)} на фирма. Най-големият дълг е {eur(m.max)}{m.over100k ? <>, а {m.over100k} фирми дължат над 100 000 €</> : null}.
            {m.n > 5 && <> Петте най-големи длъжника са {Math.round((m.top5 / m.sum) * 100)}% от сумата.</>}
          </p>
          <details className="text-[15px] max-w-3xl">
            <summary className="cursor-pointer font-semibold text-green">Длъжниците с най-голям дълг ({m.top.length})</summary>
            <table className="w-full num mt-2"><thead><tr className="text-sm text-muted text-left"><th>Фирма</th><th className="text-right">Дълг</th><th className="text-right">В списъка от</th></tr></thead>
              <tbody>{m.top.map(([eik, n, form, s, since]) => (
                <tr key={eik} className="border-t border-rule"><td className="py-1"><Link href={firmUrl(eik)}>{n}</Link> <span className="text-muted text-sm">{form}</span></td><td className="text-right font-semibold">{eur(s)}</td><td className="text-right text-muted">{d(since)}</td></tr>
              ))}</tbody></table>
          </details>
        </>
      ) : (
        <p className="text-[15px] mb-3">Още не сме открили длъжници със седалище тук.</p>
      )}
      {part && <p className="text-sm text-muted mt-2 max-w-3xl">Седалищата се четат от Търговския регистър постепенно: засега са известни за {f.located.toLocaleString("bg-BG")} от {f.total.toLocaleString("bg-BG")} длъжници в страната, първо за най-големите. Бройката и сумата тук ще растат, докато не бъдат прочетени всички.</p>}
      <p className="text-sm text-muted mt-2">Източник: НАП, списък на длъжниците по чл. 182, ал. 3, т. 2 от ДОПК; седалище — Търговски регистър. Дългът не е нарушение сам по себе си: може да е разсрочен или обжалван.</p>
    </section>
  );
}
