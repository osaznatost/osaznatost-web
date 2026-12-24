// Всички дарения за предизборни кампании от ЕРИК: по избори, по участници (партии, коалиции, инициативни комитети).
import { Page, SectionTitle, Title } from "@/components/ui";
import { DonorList } from "@/components/DonorList";
import { donorFirms, erik } from "@/lib/erik";

export const metadata = { title: "Дарения за предизборни кампании" };

const e = (v: number) => `${Math.round(v).toLocaleString("bg-BG")} €`;
const d = (s: string) => s.split("-").reverse().join(".");

export default async function Dareniya() {
  const [E, DF] = await Promise.all([erik().catch(() => null), donorFirms().catch(() => null)]);
  const els = (E?.elections ?? []).filter((x) => x.total > 0);
  const matches = DF ? Object.keys(DF.items).length : 0;
  return (
    <Page>
      <Title back={{ href: "/parlament", label: "Парламент" }} lead="Кой колко е събрал за кампаниите и кои са големите дарители — по данните, които партиите, коалициите и инициативните комитети подават в Сметната палата.">
        Дарения за предизборни кампании
      </Title>
      {!E ? <p className="text-[15px]">Данните от Сметната палата още не са заредени.</p> : (
        <>
          {DF && matches > 0 && (
            <p className="text-[15px] max-w-3xl mb-8 border-l-4 border-[#e08a2e] pl-3">При {matches} от дарителите над {e(DF.min)} човек със същите собствено и фамилно име е управител или собственик на фирма с обществени поръчки. ЕРИК не публикува бащино име, затова това е само възможно съвпадение — повод за проверка, не доказана връзка. Отбелязани са под съответното дарение.</p>
          )}
          <div className="space-y-12">
            {els.map((el) => (
              <section key={el.id} id={`izbori-${el.id}`} className="scroll-mt-32 lg:scroll-mt-20">
                <SectionTitle>{el.name}</SectionTitle>
                <p className="text-[15px] text-muted -mt-3 mb-4">Общо {e(el.total)} от {el.n.toLocaleString("bg-BG")} дарения.</p>
                <ul className="space-y-3 max-w-4xl">
                  {[...el.participants].sort((a, b) => b.eur - a.eur).slice(0, 25).map((p) => (
                    <li key={p.name} className="text-[15px]">
                      <span className="font-semibold">{p.name}</span>
                      <span className="text-muted"> · <span className="num whitespace-nowrap">{e(p.eur)}</span> от {p.n} дарения{p.inKind ? ` (непарични: ${e(p.inKind)})` : ""}</span>
                      {p.big.length > 0 && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-green font-semibold text-sm">Дарения от {e(E.bigFrom)} нагоре ({p.big.length}){DF && p.big.some((b) => b[1] >= DF.min && DF.items[b[0]]) ? " · има възможни съвпадения с фирми" : ""}</summary>
                          <DonorList big={p.big} DF={DF} />
                        </details>
                      )}
                    </li>
                  ))}
                  {el.participants.length > 25 && <li className="text-sm text-muted">и още {el.participants.length - 25} участници с по-малко дарения</li>}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-xs text-muted mt-10 max-w-3xl">Източник: {E.source}, данни към {d(E.fetched)}. Регистърът пази данните само до следващите избори от същия вид. Имената на дарителите са публикувани по Изборния кодекс; показваме ги само за даренията от {e(E.bigFrom)} нагоре, по-малките са в сбора. Съвпаденията с фирми: собствено и фамилно име срещу управители, съдружници и собственици на фирми с обществени поръчки по Търговския регистър; имената, които се срещат при повече от трима такива души, пропускаме.</p>
        </>
      )}
    </Page>
  );
}
