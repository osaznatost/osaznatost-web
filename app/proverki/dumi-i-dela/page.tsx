import Link from "next/link";
import { connection } from "next/server";
import { Page, Title } from "@/components/ui";
import { autoChecks } from "@/lib/autoChecks";
import { CLAIMS } from "@/lib/checks";
import { data } from "@/lib/data";
import { BAD, GOOD, data as promises } from "@/lib/promises";
import { sayVote } from "@/lib/sayVote";

export const metadata = { title: "Думи и дела", description: "Пет проверки, които сравняват казаното от политиците с документите: числа, гласувания, обещания, промени на позицията и декларации." };

export default async function DumiIDela() {
  await connection();
  const [auto, sv, und] = await Promise.all([autoChecks(), sayVote(), data<{ items: Record<string, { decl: unknown; firms: unknown[] }> }>("declarations/undeclared.json")]);
  const prom = promises.parties.filter((g) => g.term === "current").flatMap((g) => g.promises);
  const undRows = Object.values(und?.items ?? {});
  const cards = [
    { href: "/proverki/chisla", title: "Твърдение срещу данни", lead: "Числата, казани от трибуната (инфлация, безработица, дълг, дефицит, растеж, минимална заплата), сравнени всяка нощ с Евростат. Плюс ръчните проверки на публични твърдения.",
      stats: [[auto.checks.length, "автоматични сверки"], [auto.checks.filter((c) => c.verdict === "off").length, "се разминават"], [CLAIMS.filter((c) => c.verdict !== "Мнение").length, "ръчни проверки"]] },
    { href: "/proverki/kazal-glasuval", title: "Казал срещу гласувал", lead: "Депутатът казва в залата „ще подкрепим“ или „няма да подкрепим“. Проверяваме как е гласувал самият той по същата точка.",
      stats: [[sv.total, "свързани с гласуване"], [sv.items.filter((x) => x.match === "различно").length, "гласува обратното"], [sv.items.filter((x) => x.match === "частично").length, "въздържал се"]] },
    { href: "/obeshtaniya", title: "Обещание срещу изпълнение", lead: "Обещанията от програмата на управляващите, всяко с първоизточник, и докъде е стигнало по документите: закон, решение, бюджет.",
      stats: [[prom.length, "обещания на сегашното управление"], [prom.filter((p) => GOOD.includes(p.status)).length, "изпълнени"], [prom.filter((p) => BAD.includes(p.status)).length, "неизпълнени"]] },
    { href: "/proverki/promyana-na-poziciyata", title: "Промяна на позицията", lead: "Един и същ закон, два гласа: „за“ на първо четене и „против“ на второ, или обратното. И различна позиция от трибуната в различни дни.",
      stats: [[sv.flips.length, "закона"], [sv.flips.reduce((s, f) => s + f.mps.length, 0), "промени на гласа"]] },
    { href: "/parlament/firmi-deklaracii", title: "Декларация срещу регистър", lead: "Депутати, които по Търговския регистър са управители, собственици или съдружници във фирма, но не я намираме в декларацията им за интереси.",
      stats: [[undRows.length, "депутати"], [undRows.reduce((s, r) => s + r.firms.length, 0), "фирми, които не намираме"], [undRows.filter((r) => !r.decl).length, "без открита декларация"]] },
  ] as const;
  return (
    <Page>
      <Title back={{ href: "/proverki", label: "Проверки" }} kicker="Проверка с документи, не с лице"
        lead="Тук не гадаем по погледа или гласа кой лъже. Сравняваме казаното с документ, който всеки може да отвори: официалните данни, поименното гласуване, програмата на правителството, Търговския регистър. Разминаването е повод за въпрос, не присъда.">
        Думи и дела
      </Title>
      <ul className="grid gap-4 md:grid-cols-2 max-w-6xl">
        {cards.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="block h-full ring-1 ring-rule rounded-sm p-5 bg-white no-underline text-ink hover:ring-2 hover:ring-green">
              <p className="font-semibold text-xl">{c.title} →</p>
              <p className="text-[15px] text-muted mt-1">{c.lead}</p>
              <dl className="flex flex-wrap gap-x-6 gap-y-2 mt-4">
                {c.stats.map(([n, l]) => (
                  <div key={l}><dt className="display num text-[1.9rem] leading-none">{Number(n).toLocaleString("bg-BG")}</dt><dd className="text-sm text-muted">{l}</dd></div>
                ))}
              </dl>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted mt-8 max-w-3xl">Всичко се обновява автоматично от първоизточниците. Правилата за всяка проверка са описани на страницата ѝ. Ако забележиш грешка, кажи ни: поправките се записват публично в <Link href="/metodologiya">методологията</Link>.</p>
    </Page>
  );
}
