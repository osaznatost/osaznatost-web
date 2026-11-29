import { SectionTitle } from "@/components/ui";
import { buyerCancel, muniBuyerEik } from "@/lib/tenderCancel";

const pct = (x: number) => `${(x * 100).toLocaleString("bg-BG", { maximumFractionDigits: 1 })}%`;
const bgDate = (d: string | null) => (d ? d.split("-").reverse().join(".") : "–");

/** Прекратени процедури на възложителя (от обявленията в ЦАИС ЕОП). */
export async function TenderCancel({ eik, muni }: { eik?: string; muni?: string }) {
  const e = eik ?? (muni ? await muniBuyerEik(muni).catch(() => null) : null);
  const c = e ? await buyerCancel(e).catch(() => null) : null;
  if (!c || c.n < 3 || (!c.full && !c.part)) return null;
  const high = c.n >= 10 && c.median != null && c.rate >= Math.max(0.3, c.median * 2);
  return (
    <section id="prekrateni" className="mb-10 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Прекратени процедури</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-3 max-w-3xl">
        От {bgDate(c.from)} до {bgDate(c.to)} {muni ? "общинската администрация" : "възложителят"} е обявил{muni ? "а" : ""} {c.n} процедури в ЦАИС ЕОП. Изцяло прекратени без договор: {c.full} ({pct(c.rate)}){c.median != null && <> при обичайно {pct(c.median)} за възложителите с поне 10 процедури</>}; прекратени отчасти (някои обособени позиции): {c.part}.
        {" "}Процедура се прекратява и по законни причини (няма оферти, всички са над бюджета). Често прекратяване е повод за въпрос, не доказателство.
      </p>
      {high && <p className="text-[15px] mb-3 max-w-3xl ring-1 ring-[#e08a2e] rounded-sm p-3 bg-white">Делът на прекратените процедури е поне два пъти над обичайния.</p>}
      {c.recent.length > 0 && (
        <ul className="space-y-2 text-[15px]">{c.recent.map((r) => (
          <li key={r.id} className="ring-1 ring-rule rounded-sm p-3 bg-white">
            <span className="text-sm text-muted">Обявена {bgDate(r.published)} · {r.full ? "прекратена" : "прекратени позиции"} {bgDate(r.cancelled)} · № {r.id} в ЦАИС ЕОП</span><br />
            {r.title ?? "Без заглавие"}
          </li>
        ))}</ul>
      )}
    </section>
  );
}
