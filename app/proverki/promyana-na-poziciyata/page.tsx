import Link from "next/link";
import { connection } from "next/server";
import { Page, SectionTitle, Title } from "@/components/ui";
import { fmtDate, sayVote } from "@/lib/sayVote";

export const metadata = { title: "Промяна на позицията", description: "Депутати, които гласуват различно по един и същ закон на първо и на второ гласуване, и такива, които заявяват различна позиция в различни дни." };

export default async function PromyanaNaPoziciyata() {
  await connection();
  const D = await sayVote();
  const flips = [...D.flips].sort((a, b) => b.second.date.localeCompare(a.second.date));
  const people = flips.reduce((s, f) => s + f.mps.length, 0);
  return (
    <Page>
      <Title back={{ href: "/proverki/dumi-i-dela", label: "Думи и дела" }} kicker="Последователност във времето"
        lead={<>Един и същ закон се гласува два пъти: на първо и на второ четене. Тук са депутатите, които на първото гласуване са били „за“, а на второто „против“, или обратното. И тези, които от трибуната са заявили различна позиция по една и съща тема в различни дни. Обновено: {D.updatedAt ? fmtDate(D.updatedAt) : "—"}.</>}>
        Промяна на позицията
      </Title>

      <section className="grid grid-cols-2 gap-3 mb-8 max-w-xl">
        <div className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">Закони</p><p className="display num text-[2.4rem] leading-none mt-1">{flips.length}</p></div>
        <div className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">Промени на гласа</p><p className="display num text-[2.4rem] leading-none mt-1">{people}</p></div>
      </section>

      <details className="mb-8 max-w-4xl bg-surface rounded-sm p-4 text-[15px]">
        <summary className="cursor-pointer font-semibold">Как да се чете</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Промяната на позицията не е лъжа. Между първо и второ четене законът се променя, понякога съществено, и смяната на гласа може да е напълно обоснована.</li>
          <li>Сравняваме само гласуването на закона като цяло на първо четене с гласуването като цяло на второ четене. Гласуванията по отделни параграфи не се ползват.</li>
          <li>Въздържал се или отсъстващ не се брои за промяна.</li>
        </ul>
      </details>

      <SectionTitle>Различен глас на първо и на второ четене</SectionTitle>
      <ul className="space-y-4 max-w-5xl mb-12">
        {flips.map((f) => (
          <li key={f.second.id} className="ring-1 ring-rule rounded-sm bg-white p-4">
            <p className="font-semibold">{f.law}</p>
            <p className="text-sm text-muted mt-0.5">
              <Link href={`/parlament/glasuvane/${f.first.id}`}>първо гласуване, {fmtDate(f.first.date)}</Link> → <Link href={`/parlament/glasuvane/${f.second.id}`}>второ гласуване, {fmtDate(f.second.date)}</Link>
            </p>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {f.mps.map((m) => (
                <li key={m.mp} className="text-[15px] flex flex-wrap gap-x-2">
                  <Link href={`/parlament/deputat/${m.mp}`}>{m.name}</Link>
                  <span className="text-muted text-sm">{m.party}</span>
                  <span className="text-sm">{m.from} → <b>{m.to}</b></span>
                </li>
              ))}
            </ul>
          </li>
        ))}
        {flips.length === 0 && <p className="text-muted">Няма такива гласувания или данните още се събират.</p>}
      </ul>

      {D.shift.length > 0 && (
        <>
          <SectionTitle>Различна позиция от трибуната</SectionTitle>
          <ul className="space-y-4 max-w-5xl">
            {D.shift.map((s) => (
              <li key={s.mp + s.topic} className="ring-1 ring-rule rounded-sm bg-white p-4">
                <p><Link href={`/parlament/deputat/${s.mp}`} className="font-semibold">{s.name}</Link> <span className="text-sm text-muted">{s.party}</span></p>
                <p className="text-sm text-muted">{s.topic}</p>
                <ul className="mt-2 space-y-2">
                  {s.items.map((x) => <li key={x.url + x.text} className="text-[15px]"><a href={x.url} target="_blank" rel="noreferrer">{fmtDate(x.date)}</a>: „{x.text}“ <span className="text-sm text-muted">(каза {x.stance}, гласува {x.vote})</span></li>)}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
