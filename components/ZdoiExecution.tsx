import zdoi from "@/content/zdoi-contracts.json";
import { fmtEur } from "@/lib/procurement";

type Pay = { date: string; eur: number; note?: string };
type Comm = { order: string; signedBy: string; chair: string; members: string[]; reserves: string[] };
type Entry = { source: string; contract: string; payments: Pay[]; acceptance: string; guarantee: string | null; annexes: string; commission?: Comm };
type Src = { org: string; doc: string; date: string; signed: string; access: string };

const d = (s: string) => s.split("-").reverse().join(".");

/** Плащания, приемане и комисия по договора — от официален отговор по ЗДОИ (тези данни ги няма в отворените данни). */
export function ZdoiExecution({ unp, value }: { unp: string | null | undefined; value: number }) {
  const e = unp ? (zdoi.byUnp as Record<string, Entry>)[unp] : undefined;
  if (!e) return null;
  const s = (zdoi.sources as Record<string, Src>)[e.source];
  const paid = e.payments.reduce((a, p) => a + p.eur, 0);
  return (
    <section id="izpalnenie" className="mb-10 scroll-mt-32 lg:scroll-mt-20">
      <h2 className="display text-[2rem] leading-none mb-2">Плащания и приемане</h2>
      <p className="text-[15px] text-muted mb-4 max-w-3xl">Тези данни не са в отворените данни на ЦАИС ЕОП. Получихме ги по Закона за достъп до обществена информация.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ring-1 ring-rule rounded-sm p-5 bg-white">
          <h3 className="font-semibold mb-2">Платено</h3>
          {e.payments.length ? (
            <>
              <p className="display num text-[2rem] leading-none">{fmtEur(paid)}</p>
              {value > 0 && <p className="text-sm text-muted mt-1">{Math.round((paid / value) * 100)}% от договорената стойност</p>}
              <ul className="mt-3 text-[15px] space-y-1">{e.payments.map((p) => <li key={p.date + p.eur}><span className="num">{fmtEur(p.eur)}</span> на {d(p.date)}{p.note && <span className="text-muted"> ({p.note})</span>}</li>)}</ul>
            </>
          ) : <p className="text-[15px]">Към датата на отговора няма извършени плащания.</p>}
        </div>
        <div className="ring-1 ring-rule rounded-sm p-5 bg-white text-[15px] space-y-2">
          <h3 className="font-semibold">Приемане, гаранция, анекси</h3>
          <p>{e.acceptance}</p>
          {e.guarantee && <p>{e.guarantee}</p>}
          <p>{e.annexes}</p>
        </div>
        {e.commission && (
          <div className="ring-1 ring-rule rounded-sm p-5 bg-white text-[15px] lg:col-span-2">
            <h3 className="font-semibold mb-1">Комисия за оценка на офертите</h3>
            <p className="text-sm text-muted mb-2">{e.commission.order}, подписана от {e.commission.signedBy}</p>
            <p><span className="text-muted">Председател:</span> {e.commission.chair}</p>
            <p><span className="text-muted">Членове:</span> {e.commission.members.join("; ")}</p>
            <p><span className="text-muted">Резервни членове:</span> {e.commission.reserves.join("; ")}</p>
          </div>
        )}
      </div>
      <p className="text-xs text-muted mt-3 max-w-3xl">Източник: {s.org}, {s.doc} от {d(s.date)} ({s.access}), подписано от {s.signed}. Договор {e.contract}. Данните са към датата на отговора.</p>
    </section>
  );
}
