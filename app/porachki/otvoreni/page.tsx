import Link from "next/link";
import { Suspense } from "react";
import { Page, SectionTitle, Title } from "@/components/ui";
import { buyerUrl, fmtEur } from "@/lib/procurement";
import { OBL_CODES, type OpenFilter, STATUS, eopUrl, openTenders, placeName } from "@/lib/openTenders";
import { CPV_DIV } from "@/lib/analytics";
import { GEO } from "@/lib/stats";

export const metadata = { title: "Текущи поръчки" };

const PER = 50;
type SP = OpenFilter & { s?: string };
const sel = "rounded-sm ring-1 ring-rule px-2 py-2 text-[15px] bg-white w-full";
const dt = (s: string | null) => { if (!s) return "–"; return dtx(s); };
const dtx = (s: string) => { const [d, t] = s.split("T"); return `${d.split("-").reverse().join(".")}${t && t !== "23:59" ? ` ${t}` : ""}`; };
const daysLeft = (s: string | null) => !s ? 0 : Math.ceil((new Date(s.slice(0, 10)).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 864e5);

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const r = await openTenders(sp);
  const page = Math.max(1, Number(sp.s) || 1);
  const shown = r.rows.slice((page - 1) * PER, page * PER);
  const qs = (extra: Record<string, string | number>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v)); return p.toString(); };
  const sum = r.rows.reduce((s, t) => s + (t.value ?? 0), 0);
  if (!r.total) return <p className="text-[15px]">Списъкът се изгражда при следващото обновяване на данните.</p>;
  return (
    <>
      <nav className="flex flex-wrap gap-2 mb-4 text-[15px]" aria-label="Състояние">
        {([["open", "Отворени"], ["suspended", "Спрени"], ["closed", "Затворени"], ["mixed", "Сложни"], ["all", "Всички"]] as const).map(([k, l]) => {
          const n = k === "all" ? (r.count ? Object.values(r.count).reduce((a, b) => a + b, 0) : null) : r.count?.[k];
          const on = (sp.st ?? "open") === k;
          return <Link key={k} href={`/porachki/otvoreni?${qs({ st: k === "open" ? "" : k, s: "" })}`} className={`rounded-full px-3 py-1 no-underline ${on ? "bg-ink text-white" : "ring-1 ring-rule text-ink"}`}>{l}{n != null && ` (${n.toLocaleString("bg-BG")})`}</Link>;
        })}
      </nav>
      <form action="/porachki/otvoreni" className="bg-surface rounded-sm p-4 mb-6 grid grid-cols-2 lg:grid-cols-6 gap-2">
        {sp.st && <input type="hidden" name="st" value={sp.st} />}
        <input name="q" defaultValue={sp.q} placeholder="Предмет, възложител, ЕИК или CPV" className="col-span-2 rounded-sm ring-1 ring-rule px-3 py-2 text-[16px]" />
        <select name="obl" defaultValue={sp.obl ?? ""} className={sel} aria-label="Място">
          <option value="">Всички места</option>
          <option value="BG">Цялата страна (без област)</option>
          {OBL_CODES.sort((a, b) => GEO[a].localeCompare(GEO[b], "bg")).map((c) => <option key={c} value={c}>{GEO[c]}</option>)}
        </select>
        <select name="vid" defaultValue={sp.vid ?? ""} className={sel} aria-label="Вид">
          <option value="">Всички видове</option>
          {r.kinds.map(([k, n]) => <option key={k} value={k}>{k} ({n})</option>)}
        </select>
        <select name="proc" defaultValue={sp.proc ?? ""} className={sel} aria-label="Процедура">
          <option value="">Всички процедури</option>
          {r.procs.map(([k, n]) => <option key={k} value={k}>{k} ({n})</option>)}
        </select>
        <select name="cpv" defaultValue={sp.cpv ?? ""} className={sel} aria-label="Сектор">
          <option value="">Всички сектори</option>
          {Object.entries(CPV_DIV).map(([k, l]) => <option key={k} value={k}>{k} {l}</option>)}
        </select>
        <select name="max" defaultValue={sp.max ?? ""} className={sel} aria-label="До стойност">
          <option value="">Без горна граница</option>
          <option value="70000">до 70 000 €</option>
          <option value="500000">до 500 000 €</option>
          <option value="2500000">до 2,5 млн. €</option>
        </select>
        <select name="min" defaultValue={sp.min ?? ""} className={sel} aria-label="Стойност">
          <option value="">Всяка стойност</option>
          <option value="70000">над 70 000 €</option>
          <option value="500000">над 500 000 €</option>
          <option value="2500000">над 2,5 млн. €</option>
        </select>
        <select name="red" defaultValue={sp.red ?? ""} className={sel} aria-label="Подредба">
          <option value="">{(sp.st ?? "open") === "open" || sp.st === "suspended" ? "Най-скоро изтичащ срок" : "Най-скоро изтекъл срок"}</option>
          <option value="stoinost">Най-голяма стойност</option>
          <option value="novi">Най-нови</option>
        </select>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="es" value="1" defaultChecked={sp.es === "1"} /> Само с пари от ЕС</label>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="kzk" value="1" defaultChecked={sp.kzk === "1"} /> Само обжалвани в КЗК</label>
        <button className="bg-red text-white px-5 py-2 rounded-sm font-semibold">Покажи</button>
        <a href={`/porachki/otvoreni/csv?${qs({ s: "" })}`} className="text-center ring-1 ring-rule rounded-sm px-3 py-2 bg-white no-underline">Изтегли CSV</a>
      </form>
      <p className="text-[15px] mb-4"><b>{r.rows.length.toLocaleString("bg-BG")}</b> поръчки за общо <b>{fmtEur(sum)}</b> прогнозна стойност{r.rows.length !== r.total && <> (от {r.total.toLocaleString("bg-BG")} в тази група)</>}.</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {shown.map((t) => {
          const left = daysLeft(t.deadline), url = eopUrl(t);
          return (
            <li key={t.unp} className="py-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1 items-baseline justify-between">
                <p className="font-semibold text-[16px] max-w-3xl">{url ? <a href={url} target="_blank" rel="noopener">{t.title ?? t.unp}</a> : t.title ?? t.unp}</p>
                <p className="num font-semibold">{fmtEur(t.value)}</p>
              </div>
              <p className="text-[14px] text-muted">
                {t.buyerEik ? <Link href={buyerUrl(t.buyerEik)}>{t.buyer}</Link> : t.buyer} · {placeName(t.nuts)} · {t.kind ?? "–"} · {t.proc ?? "–"}
                {t.cpvD && <> · {t.cpvD}</>}
              </p>
              <p className="text-[14px]">
                {t.st && t.st !== "open" && <span className={`inline-block rounded-full px-2 mr-2 text-[12px] font-semibold text-white ${t.st === "suspended" ? "bg-red" : "bg-[#6b7280]"}`}>{STATUS[t.st].split(" (")[0]}</span>}
                Срок за оферти: <b className={t.st === "open" && left <= 3 ? "text-red" : ""}>{dt(t.deadline)}</b> {t.deadline && left >= 0 ? <> ({left === 0 ? "днес" : `${left} дни`})</> : null} · УНП {t.unp}
                {t.nLots ? <> · {t.nLots} обособени позиции</> : t.lots && <> · {t.lots.length} обособени позиции</>}{t.kzk && <> · обжалвана в КЗК</>}{t.eu && <> · средства от ЕС</>}{t.fw && <> · рамково споразумение</>}{t.changes > 0 && <> · {t.changes} промени в условията</>}
              </p>
              {t.lots && t.lots.length > 1 && (
                <details className="text-[14px] mt-1"><summary className="cursor-pointer text-muted">Позиции</summary>
                  <ul className="pl-4 list-disc">{t.lots.map((l) => <li key={l.id}>{l.title ?? l.id} — {fmtEur(l.value)}</li>)}</ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {r.rows.length > PER && (
        <nav className="flex gap-3 justify-between mt-4 text-[15px]">
          {page > 1 ? <Link href={`/porachki/otvoreni?${qs({ s: page - 1 })}`}>← По-предишни</Link> : <span />}
          <span className="text-muted">Страница {page} от {Math.ceil(r.rows.length / PER)}</span>
          {page * PER < r.rows.length ? <Link href={`/porachki/otvoreni?${qs({ s: page + 1 })}`}>Следващи →</Link> : <span />}
        </nav>
      )}
      <p className="text-xs text-muted mt-6">Обновено на {r.updated?.split("-").reverse().join(".")} от отворените данни на ЦАИС ЕОП (обявленията и договорите за последните {r.back} дни, жалбите в КЗК и прекратяванията). Отворена: срокът за оферти не е изтекъл. Спряна: има висяща жалба в КЗК. Затворена: срокът е изтекъл до {r.closedDays} дни назад, още няма договор и не е прекратена (тече оценка или договорът още не е публикуван). Сложна: обособените позиции са в различно състояние. Прекратените и приключените с договор са махнати.</p>
    </>
  );
}

export default function Otvoreni({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead="Поръчки, за които още може да се подаде оферта, и тези, които още не са приключили с договор. Кой какво ще купува, за колко и до кога. С филтри и CSV за изтегляне.">
        Текущи поръчки
      </Title>
      <Suspense fallback={<p className="text-muted">Зареждане…</p>}><Content searchParams={searchParams} /></Suspense>
      <section className="max-w-3xl text-[15px] mt-8">
        <SectionTitle>Как да четем списъка</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Прогнозна стойност</b> е колкото възложителят очаква да плати, без ДДС. Сумите в лева са превърнати в евро по курс 1,95583.</li>
          <li>„Цялата страна“ значи, че възложителят не е посочил конкретна област.</li>
          <li>Документацията и подаването на оферти са в ЦАИС ЕОП: заглавието води към поръчката там.</li>
        </ul>
      </section>
    </Page>
  );
}
