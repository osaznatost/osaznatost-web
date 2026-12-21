import Link from "next/link";
import { connection } from "next/server";
import { Page, Title } from "@/components/ui";
import { MATCH, fmtDate, sayVote } from "@/lib/sayVote";

export const metadata = { title: "Казал срещу гласувал", description: "Какво депутатът заявява от трибуната и как гласува след това: автоматично, от стенограмите и поименните гласувания." };

export default async function KazalGlasuval() {
  await connection();
  const D = await sayVote();
  const order = { "различно": 0, "частично": 1, "отсъства": 2, "съвпада": 3 } as const;
  const items = [...D.items].sort((a, b) => order[a.match] - order[b.match] || b.date.localeCompare(a.date));
  const count = (m: keyof typeof MATCH) => D.items.filter((x) => x.match === m).length;
  return (
    <Page>
      <Title back={{ href: "/proverki/dumi-i-dela", label: "Думи и дела" }} kicker="Автоматична сверка"
        lead={<>Всяка нощ програмата чете стенограмите на парламента и намира изреченията, в които депутат казва как ще гласува: „ще подкрепим“, „няма да подкрепим“, „ще гласуваме против“. После проверява как е гласувал самият той по същата точка. Без изкуствен интелект, само правило. Обновено: {D.updatedAt ? fmtDate(D.updatedAt) : "—"}.</>}>
        Казал срещу гласувал
      </Title>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8 max-w-4xl">
        {(["различно", "частично", "отсъства", "съвпада"] as const).map((m) => (
          <div key={m} className="bg-surface rounded-sm p-4">
            <p className={`text-xs font-semibold rounded-full px-2 py-0.5 w-fit ${MATCH[m].cls}`}>{MATCH[m].label}</p>
            <p className="display num text-[2rem] sm:text-[2.6rem] leading-none mt-2">{count(m)}</p>
          </div>
        ))}
      </section>

      <details className="mb-8 max-w-4xl bg-surface rounded-sm p-4 text-[15px]">
        <summary className="cursor-pointer font-semibold">Как работи и какво не прави</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li>Темата на изказването е точката, обявена от председателя на заседанието преди него. Гласуването е в същия ден (или до два дни след това), със същото заглавие.</li>
          <li>Сравняват се само гласувания на първо четене и цели решения. На второ четене се гласува по параграфи и изказването рядко може да се свърже с точния параграф, затова те не се ползват.</li>
          <li>Пропускат се условни изречения („ако…“, „между първо и второ четене“), изказвания за отделни предложения и членове и думи за други („ще подкрепят“).</li>
          <li>„Ние ще подкрепим“ често е позицията на групата. Тук показваме как е гласувал самият говорещ.</li>
          <li><b>Разминаването е повод за въпрос, не доказателство.</b> Позицията може да се е променила след разискванията, а програмата може да е свързала изказването с грешна точка. Затова винаги има линк към стенограмата и към гласуването.</li>
          <li>Позициите на групите, проверени ръчно, са в <Link href="/parlament/zayaveno">„Заявено и гласувано“</Link>.</li>
        </ul>
      </details>

      <ul className="space-y-3 max-w-5xl">
        {items.map((o) => (
          <li key={o.id} className="ring-1 ring-rule rounded-sm bg-white p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`text-xs font-semibold rounded-full px-2.5 py-0.5 ${MATCH[o.match].cls}`}>{MATCH[o.match].label}</span>
              <Link href={`/parlament/deputat/${o.mp}`} className="font-semibold">{o.name}</Link>
              <span className="text-sm text-muted">{o.party}</span>
              <a href={o.url} target="_blank" rel="noreferrer" className="text-sm ml-auto">стенограма, {fmtDate(o.date)}</a>
            </div>
            <p className="text-[15px] mt-2">„{o.text}“</p>
            <p className="text-sm mt-2"><b>Каза:</b> {o.stance}. <b>Гласува:</b> {o.vote === "отсъства" ? "не гласува" : o.vote}, {fmtDate(o.voteDate)}, <Link href={`/parlament/glasuvane/${o.voteId}`}>{o.voteTitle}</Link>.</p>
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="text-muted">Данните се събират. Първата сверка ще се появи след нощното обновяване.</p>}
    </Page>
  );
}
