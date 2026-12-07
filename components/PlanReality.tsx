import Link from "next/link";
import { data } from "@/lib/data";
import { buyerUrl, fmtEur } from "@/lib/procurement";

type Row = { unp: string; tid: number | null; eik: string; buyer: string; title: string; value: number | null; pub: string; proc: string; st: "match" | "over" | "missing" | "noplan"; plan?: { no: number | null; title: string; value: number | null; open: string | null }; ratio?: number | null };
type PM = { year: number; from: string; updated: string; counts: { total: number; inPlan: number; over: number; notInPlan: number; noPlanBuyer: number }; rows: Row[] };
const dt = (s: string) => s.split("-").reverse().join(".");

/** План ↔ реалност: обявените процедури спрямо плана за годината. */
export async function PlanReality() {
  const pm = await data<PM>("proc/plan-match.json");
  if (!pm) return null;
  const c = pm.counts;
  if (!c.total) return (
    <section id="realnost" className="mt-10 max-w-4xl scroll-mt-32 lg:scroll-mt-20">
      <h2 className="display text-[1.6rem] mb-2">План ↔ реалност</h2>
      <p className="text-[15px]">От {dt(pm.from)} тук ще се вижда всеки ден кои обявени процедури са в плана, кои са над планираната стойност и кои не намираме в плана.</p>
    </section>
  );
  const List = ({ rows }: { rows: Row[] }) => (
    <ul className="divide-y divide-rule border-y border-rule text-[15px]">{rows.map((r) => (
      <li key={r.unp} className="py-2 grid sm:grid-cols-[1fr_auto] gap-x-4">
        <span>{r.tid ? <a href={`https://app.eop.bg/today/${r.tid}`} target="_blank" rel="noopener">{r.title}</a> : r.title}
          <span className="block text-sm text-muted"><Link href={buyerUrl(r.eik)}>{r.buyer}</Link> · обявена {dt(r.pub)} · {r.proc}{r.plan && <> · в плана: „{r.plan.title.slice(0, 90)}“ за {fmtEur(r.plan.value)}</>}</span></span>
        <span className="num whitespace-nowrap"><b>{fmtEur(r.value)}</b>{r.ratio && r.ratio > 1.2 && <span className="block text-sm text-red">×{r.ratio.toLocaleString("bg-BG")} спрямо плана</span>}</span>
      </li>
    ))}</ul>
  );
  const over = pm.rows.filter((r) => r.st === "over").slice(0, 15);
  const missing = pm.rows.filter((r) => r.st === "missing").slice(0, 15);
  return (
    <section id="realnost" className="mt-10 max-w-4xl scroll-mt-32 lg:scroll-mt-20">
      <h2 className="display text-[1.6rem] mb-2">План ↔ реалност</h2>
      <p className="text-[15px] mb-3">Процедурите, обявени от {dt(pm.from)}, сравнени с плана на същия възложител (същият ЕИК и близък предмет или същата група по CPV). Обновява се всеки ден.</p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[["Обявени", c.total], ["Намерени в плана", c.inPlan], ["С над 20% над плана", c.over], ["Не са намерени в плана", c.notInPlan]].map(([l, v]) => (
          <div key={l as string} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{l}</p><p className="display num text-[1.6rem] leading-none mt-1">{(v as number).toLocaleString("bg-BG")}</p></div>
        ))}
      </div>
      <p className="text-sm text-muted mb-4">Още {c.noPlanBuyer.toLocaleString("bg-BG")} процедури са на възложители без публикуван план за {pm.year} г. Съвпадението е приблизително: „не е намерена в плана“ може да значи и различно описан предмет, а договор за няколко години може да е по-голям от годишния план. Повод за въпрос, не доказателство.</p>
      {over.length > 0 && <><p className="font-semibold mb-2">Най-големите обявени с над 20% над плана</p><List rows={over} /></>}
      {missing.length > 0 && <><p className="font-semibold mt-6 mb-2">Най-големите обявени, които не намираме в плана</p><List rows={missing} /></>}
    </section>
  );
}
