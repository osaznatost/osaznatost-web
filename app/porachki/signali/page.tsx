import Link from "next/link";
import { Page, SectionTitle, Title } from "@/components/ui";
import { signals } from "@/lib/signals";
import { buyerUrl, firmUrl, fmtEur } from "@/lib/procurement";

export const metadata = { title: "Сигнали за проверка" };

const pc = (x: number) => `${Math.round(x * 100)}%`;
const dt = (s: string) => s.split("-").reverse().join(".");
const VOTE: Record<string, string> = { for: "гласувал „за“", against: "гласувал „против“", abstain: "въздържал се" };

export default async function Signali() {
  const S = await signals();
  const clubs = S?.clubs ?? [], spv = S?.spv ?? [], prop = S?.property ?? [];
  const st = Object.values(S?.propertyStats ?? {});
  const disp = st.reduce((s, x) => s + x.disposals, 0), noBid = st.reduce((s, x) => s + x.noBid, 0);
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead="Три вида схеми, които се виждат само когато се съберат много договори и решения. Всеки сигнал е повод за въпрос, не доказателство за нарушение: има и законни причини за всеки от тях.">
        Сигнали за проверка
      </Title>

      <section id="krag" className="mb-12 scroll-mt-32 lg:scroll-mt-20 max-w-4xl">
        <SectionTitle>Затворен кръг от фирми</SectionTitle>
        <p className="text-[15px] mb-3">Група от поне три фирми, които при един възложител се явяват заедно в обединения и печелят и поотделно, и държат поне една четвърт от всичко, което той е възложил от 2020 г. насам. Така може да изглежда разпределяне на поръчките между „свои“ фирми, но и тесен пазар с малко изпълнители.</p>
        {!clubs.length ? <p className="text-[15px] text-muted">Изчислява се при следващото пълно обновяване на договорите.</p> : (
          <div className="space-y-4">
            {clubs.slice(0, 40).map((c) => (
              <div key={`${c.buyer}-${c.members[0]?.eik}`} className="ring-1 ring-rule rounded-sm p-3 bg-white">
                <p className="font-semibold"><Link href={buyerUrl(c.buyer)}>{c.buyerName}</Link></p>
                <p className="text-sm text-muted mb-2">{c.members.length} фирми · {c.contracts} договора за {fmtEur(c.value)} ({pc(c.share)} от {fmtEur(c.total)} на възложителя) · {c.consortia} в обединения · {c.single} с една оферта · {dt(c.from)}–{dt(c.to)}</p>
                <div className="overflow-x-auto"><table className="w-full text-sm num">
                  <thead><tr className="text-left text-muted border-b border-rule"><th className="py-1 pr-2">Фирма</th><th className="text-right px-2">Сама</th><th className="text-right px-2">В обединения</th></tr></thead>
                  <tbody>{c.members.map((m) => (
                    <tr key={m.eik} className="border-b border-rule"><td className="py-1 pr-2"><Link href={firmUrl(m.eik)}>{m.name}</Link></td><td className="text-right px-2">{m.solo ? `${m.solo} · ${fmtEur(m.soloValue)}` : "–"}</td><td className="text-right px-2">{m.cons ? `${m.cons} · ${fmtEur(m.consValue)}` : "–"}</td></tr>
                  ))}</tbody>
                </table></div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="obedinenia" className="mb-12 scroll-mt-32 lg:scroll-mt-20 max-w-4xl">
        <SectionTitle>Обединение за една поръчка</SectionTitle>
        <p className="text-[15px] mb-3">Обединения (ДЗЗД), които имат договори само с един възложител и само в рамките на четири месеца. Обединенията са законни и често нужни за големи обекти, но еднократното обединение скрива кой реално печели и не оставя история. Показваме и кои фирми стоят зад него.{S?.spvTotal ? ` Общо ${S.spvTotal.n.toLocaleString("bg-BG")} такива обединения за ${fmtEur(S.spvTotal.value)}.` : ""}</p>
        {!spv.length ? <p className="text-[15px] text-muted">Изчислява се при следващото пълно обновяване на договорите.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm num">
            <thead><tr className="text-left text-muted border-b border-rule"><th className="py-1 pr-2">Обединение и фирмите в него</th><th className="py-1 pr-2">Възложител</th><th className="text-right px-2">Стойност</th><th className="text-right px-2">Дата</th></tr></thead>
            <tbody>{spv.slice(0, 60).map((x) => (
              <tr key={x.eik} className="border-b border-rule align-top">
                <td className="py-1.5 pr-2"><span className="font-medium">{x.name}</span>{x.yearInName ? <span className="text-muted"> · годината е в името</span> : null}{x.single ? <span className="text-muted"> · една оферта</span> : null}<br /><span className="text-muted">{x.members.map((m, i) => <span key={m.eik}>{i ? ", " : ""}<Link href={firmUrl(m.eik)}>{m.name}</Link></span>)}</span></td>
                <td className="py-1.5 pr-2"><Link href={buyerUrl(x.buyer)}>{x.buyerName}</Link></td>
                <td className="text-right px-2">{fmtEur(x.value)}</td><td className="text-right px-2">{dt(x.from)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section id="imoti" className="mb-12 scroll-mt-32 lg:scroll-mt-20 max-w-4xl">
        <SectionTitle>Общински имоти към свързани лица</SectionTitle>
        <p className="text-[15px] mb-3">Решения на общинските съвети за продажба, наем, право на строеж или ползване на общински имот, при които фирмата (по Търговския регистър) или купувачът носи трите имена на общински съветник или длъжностно лице от същата община. Съвпадението е по имена: може да е съименник.{disp ? ` В прочетените решения на ${st.length} общини има ${disp.toLocaleString("bg-BG")} решения за разпореждане с имоти, от тях ${noBid.toLocaleString("bg-BG")} без търг или конкурс.` : ""}</p>
        {!prop.length ? <p className="text-[15px] text-muted">Засега няма съвпадения. Търговският регистър се допълва постепенно с фирмите от решенията.</p> : (
          <ul className="space-y-3">{prop.slice(0, 80).map((x) => (
            <li key={`${x.code}-${x.number}-${x.person}`} className="ring-1 ring-rule rounded-sm p-3 bg-white text-[15px]">
              <p className="text-sm text-muted">{x.muni} · {dt(x.date)} · решение № {x.number}{x.noBid ? " · без търг" : ""}</p>
              <p><a href={x.url}>{x.title}</a></p>
              <p className="text-sm">{x.firm ? <>Фирма: <Link href={firmUrl(x.eik!)}>{x.firm}</Link> · </> : null}{x.person} ({x.role}){x.voted ? ` · ${VOTE[x.voted] ?? x.voted}` : ""}</p>
            </li>
          ))}</ul>
        )}
      </section>
    </Page>
  );
}
