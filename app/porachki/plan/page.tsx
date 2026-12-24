import Link from "next/link";
import { Suspense } from "react";
import { Page, SectionTitle, Title } from "@/components/ui";
import { CPV_DIV } from "@/lib/analytics";
import { KIND_NAME, PLAN_YEAR, type PlanFilter, SRC_NAME, planMeta, planSearch } from "@/lib/plan";
import { buyerUrl, fmtEur, fmtEurShort } from "@/lib/procurement";
import { PlanReality } from "@/components/PlanReality";

export const metadata = { title: `План за поръчките ${PLAN_YEAR}` };

const PER = 50;
type SP = PlanFilter & { s?: string };
const sel = "rounded-sm ring-1 ring-rule px-2 py-2 text-[15px] bg-white w-full";
const dt = (s: string | null) => (s ? s.split("-").reverse().join(".") : "–");
const MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];

async function Content({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const r = await planSearch(sp);
  if (!r) return <p className="text-[15px]">Планът още не е зареден.</p>;
  const { meta, rows } = r;
  const page = Math.max(1, Number(sp.s) || 1);
  const shown = rows.slice((page - 1) * PER, page * PER);
  const qs = (extra: Record<string, string | number>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v)); return p.toString(); };
  const sum = rows.reduce((s, t) => s + (t.value ?? 0), 0);
  const filtered = Object.keys(sp).some((k) => k !== "s" && (sp as Record<string, string>)[k]);
  const missing = ["С", "Д", "У"].filter((k) => !meta.kinds[k]);
  return (
    <>
      {missing.length > 0 && <p className="text-[15px] bg-surface rounded-sm p-3 mb-4">Засега е зареден планът само за: <b>{Object.keys(meta.kinds).map((k) => KIND_NAME[k]).join(", ")}</b>. Добавяме {missing.map((k) => KIND_NAME[k].toLowerCase()).join(" и ")}.</p>}
      {!filtered && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          {[["Планирани поръчки", meta.total.n.toLocaleString("bg-BG")], ["Прогнозна стойност", fmtEurShort(meta.total.value), fmtEur(meta.total.value)], ["С пари от ЕС", fmtEurShort(meta.eu.value), fmtEur(meta.eu.value)], ["Без осигурено финансиране", fmtEurShort(meta.unfunded.value), fmtEur(meta.unfunded.value)]].map(([l, v, full]) => (
            <div key={l} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{l}</p><p className="display num text-[1.5rem] sm:text-[2rem] leading-none mt-1" title={full}>{v}</p>{full && <p className="text-xs text-muted mt-1 num">{full}</p>}</div>
          ))}
        </section>
      )}
      <form action="/porachki/plan" className="bg-surface rounded-sm p-4 mb-6 grid grid-cols-2 lg:grid-cols-6 gap-2">
        {sp.eik && <input type="hidden" name="eik" value={sp.eik} />}
        <input name="q" defaultValue={sp.q} placeholder="Предмет, възложител, ЕИК или CPV" className="col-span-2 rounded-sm ring-1 ring-rule px-3 py-2 text-[16px]" />
        <select name="vid" defaultValue={sp.vid ?? ""} className={sel} aria-label="Вид">
          <option value="">Всички видове</option>
          {Object.entries(meta.kinds).map(([k, v]) => <option key={k} value={k}>{KIND_NAME[k]} ({v.n.toLocaleString("bg-BG")})</option>)}
        </select>
        <select name="cpv" defaultValue={sp.cpv ?? ""} className={sel} aria-label="Сектор">
          <option value="">Всички сектори</option>
          {Object.keys(meta.shards).sort().map((k) => <option key={k} value={k}>{k} {CPV_DIV[k] ?? ""} ({meta.shards[k].toLocaleString("bg-BG")})</option>)}
        </select>
        <select name="proc" defaultValue={sp.proc ?? ""} className={sel} aria-label="Ред за възлагане">
          <option value="">Всеки ред за възлагане</option>
          {Object.entries(meta.procCount).map(([k, n]) => <option key={k} value={k}>{k} ({n.toLocaleString("bg-BG")})</option>)}
        </select>
        <select name="mes" defaultValue={sp.mes ?? ""} className={sel} aria-label="Месец на откриване">
          <option value="">Всеки месец</option>
          {Object.keys(meta.months).filter((m) => m.startsWith(String(meta.year))).map((m) => <option key={m} value={m}>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</option>)}
        </select>
        <select name="min" defaultValue={sp.min ?? ""} className={sel} aria-label="От стойност">
          <option value="">От всяка стойност</option><option value="70000">над 70 000 €</option><option value="500000">над 500 000 €</option><option value="5000000">над 5 млн. €</option>
        </select>
        <select name="max" defaultValue={sp.max ?? ""} className={sel} aria-label="До стойност">
          <option value="">Без горна граница</option><option value="30000">до 30 000 €</option><option value="70000">до 70 000 €</option><option value="500000">до 500 000 €</option>
        </select>
        <select name="red" defaultValue={sp.red ?? ""} className={sel} aria-label="Подредба">
          <option value="">Най-голяма стойност</option><option value="data">Най-скоро откриване</option>
        </select>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="es" value="1" defaultChecked={sp.es === "1"} /> С пари от ЕС</label>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="nf" value="1" defaultChecked={sp.nf === "1"} /> Без осигурено финансиране</label>
        <button className="bg-red text-white px-5 py-2 rounded-sm font-semibold">Покажи</button>
        <a href={`/porachki/plan/csv?${qs({ s: "" })}`} className="text-center ring-1 ring-rule rounded-sm px-3 py-2 bg-white no-underline">Изтегли CSV</a>
      </form>
      {sp.eik && <p className="text-[15px] mb-2">Само възложител {meta.buyers.find((b) => b[1] === sp.eik)?.[0] ?? sp.eik}. <Link href={`/porachki/plan?${qs({ eik: "", s: "" })}`}>Покажи всички</Link></p>}
      <p className="text-[15px] mb-4"><b>{rows.length.toLocaleString("bg-BG")}</b> планирани поръчки за общо <b>{fmtEur(sum)}</b>.</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {shown.map((t, i) => (
          <li key={`${t.eik}-${t.no}-${i}`} className="py-3">
            <div className="flex flex-wrap gap-x-3 gap-y-1 items-baseline justify-between">
              <p className="font-semibold text-[16px] max-w-3xl">{t.title ?? "–"}</p>
              <p className="num font-semibold">{fmtEur(t.value)}</p>
            </div>
            <p className="text-[14px] text-muted">
              {t.eik ? <Link href={`/porachki/plan?${qs({ eik: t.eik, s: "" })}`}>{t.buyer}</Link> : t.buyer}{t.eik && <> · <Link href={buyerUrl(t.eik)}>досегашни поръчки</Link></>} · {KIND_NAME[t.kind] ?? t.kind} · {t.proc}{t.cpv && <> · CPV {t.cpv}</>}
            </p>
            <p className="text-[14px]">
              Откриване: <b>{dt(t.open)}</b> · договор: {dt(t.sign)}{t.dur && <> · срок {t.dur}</>} · {SRC_NAME[t.src]}{!t.funded && <span className="text-red"> · без осигурено финансиране</span>}{t.ver > 1 && <> · версия {t.ver} на плана</>}{t.rel && <> · свързана с УНП {t.rel}</>}
            </p>
          </li>
        ))}
      </ul>
      {rows.length > PER && (
        <nav className="flex gap-3 justify-between mt-4 text-[15px]">
          {page > 1 ? <Link href={`/porachki/plan?${qs({ s: page - 1 })}`}>← По-предишни</Link> : <span />}
          <span className="text-muted">Страница {page} от {Math.ceil(rows.length / PER)}</span>
          {page * PER < rows.length ? <Link href={`/porachki/plan?${qs({ s: page + 1 })}`}>Следващи →</Link> : <span />}
        </nav>
      )}
      {!filtered && (
        <section className="mt-10 max-w-4xl">
          <SectionTitle>Кой планира най-много</SectionTitle>
          <ul className="divide-y divide-rule border-y border-rule">
            {meta.topBuyers.slice(0, 20).map((b) => { const [name, eik] = meta.buyers[b.i]; return (
              <li key={eik + b.i} className="py-2 flex justify-between gap-4 text-[15px]"><Link href={`/porachki/plan?eik=${eik}`}>{name}</Link><span className="num"><b>{fmtEur(b.value)}</b> <span className="text-muted text-sm">· {b.n} поръчки</span></span></li>
            ); })}
          </ul>
        </section>
      )}
      {!filtered && <PlanReality />}
      <p className="text-xs text-muted mt-6">Източник: ЦАИС ЕОП, „Индикативен план-график за възлагане“ ({meta.files.reduce((a, f) => a + f.rows, 0).toLocaleString("bg-BG")} реда в експорта; изтеглено на {dt(meta.updated)}). Показана е последната версия на плана на всеки възложител.</p>
    </>
  );
}

export default async function Plan({ searchParams }: { searchParams: Promise<SP> }) {
  const meta = await planMeta();
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead={`Какво институциите смятат да поръчат през ${PLAN_YEAR} г.: кой, какво, за колко и кога. Сравнете с това, което после наистина обявят.`}>
        План за поръчките {meta?.year ?? PLAN_YEAR}
      </Title>
      <Suspense fallback={<p className="text-muted">Зареждане…</p>}><Content searchParams={searchParams} /></Suspense>
      <section className="max-w-3xl text-[15px] mt-8">
        <SectionTitle>Как да четем плана</SectionTitle>
        <ul className="list-disc pl-5 space-y-1">
          <li>Планът е <b>намерение</b>, не поръчка. Възложителят може да го промени (нова версия), да не обяви поръчката или да я обяви с друга стойност.</li>
          <li><b>Без осигурено финансиране</b> значи, че парите още не са сигурни.</li>
          <li>„Обществени поръчки на стойност по чл. 20, ал. 4, 6 и 8 от ЗОП“ са малки поръчки, които може да се възложат пряко, без процедура.</li>
        </ul>
      </section>
    </Page>
  );
}
