import Link from "next/link";
import { SectionTitle } from "@/components/ui";
import { data } from "@/lib/data";
import { localIndex } from "@/lib/local";

/** Какво още не е пълно: с живи числа, където ги има, и честно — какво няма никъде в отворени данни. */
export async function Coverage() {
  const [IX, dfz, places] = await Promise.all([
    localIndex().catch(() => null),
    data<{ years: number[]; munis: Record<string, unknown> }>("dfz/munis.json").catch(() => null),
    data<{ oblasts: { municipalities: unknown[] }[] }>("places.json").catch(() => null),
  ]);
  const muniTotal = places?.oblasts.reduce((a, o) => a + o.municipalities.length, 0) ?? 265;
  const councils = IX ? Object.values(IX.munis).filter((m) => m.resolutions > 0).length : null;
  const dfzMunis = dfz ? Object.keys(dfz.munis).length : 0;
  const rows: [string, React.ReactNode][] = [
    ["Решения на общинските съвети", <>{councils ?? "–"} от {muniTotal} общини. Много съвети не публикуват решенията си по начин, който може да се чете автоматично, а някои сайтове отказват достъп; за тях пускаме заявления по ЗДОИ. <Link href="/vlast/obshtinski-savet">Кои общини са покрити</Link>.</>],
    ["Земеделски субсидии (ДФ „Земеделие“)", <>{dfzMunis ? `${dfzMunis} от ${muniTotal} общини` : "Още се изтеглят"}. Справката на фонда е бавна, затова се чете постепенно, на всеки 6 часа, до пълното ѝ изчитане (2024 и 2025 г.).</>],
    ["Собственици и управители на фирмите", <>Търговският регистър се чете постепенно (една заявка на няколко секунди, за да не го натоварваме). Фирмите с договори и свързаните с властта са приоритет.</>],
    ["Реално изплатени суми (СЕБРА)", <>До юни 2026 г. — по-новите още не са публикувани на портала за отворени данни.</>],
    ["Единични цени и загубилите участници", <>Не се публикуват в отворените данни на ЦАИС ЕОП (там е само броят на офертите). Затова не можем да сравняваме цени на единица или да проверяваме дали едни и същи фирми се редуват да печелят.</>],
    ["Плащания и приемане по договор", <>Няма отворен източник: кога и колко е платено по конкретен договор и дали работата е приета, се знае само от възложителя. Ще ги искаме по ЗДОИ.</>],
    ["Евросредства по населени места", <>Има ги по общини; по населени места засега няма отворен източник.</>],
  ];
  return (
    <section className="mt-12" id="lipsva">
      <SectionTitle>Какво още не е пълно</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-4">Казваме го открито, за да не се прави извод от липсата на данни: ако нещо липсва тук, това не значи, че няма нарушения.</p>
      <dl className="divide-y divide-rule border-y border-rule text-[15px]">
        {rows.map(([t, d]) => (
          <div key={t} className="py-3 grid sm:grid-cols-[16rem_1fr] gap-x-4"><dt className="font-semibold">{t}</dt><dd className="text-muted">{d}</dd></div>
        ))}
      </dl>
    </section>
  );
}
