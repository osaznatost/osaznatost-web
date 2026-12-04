import Link from "next/link";
import { Suspense } from "react";
import { Page, Title } from "@/components/ui";
import { CPV_DIV } from "@/lib/analytics";
import { type ListFilter, contractList } from "@/lib/contractList";
import { buyerUrl, contractUrl, firmUrl, fmtDate, fmtEur } from "@/lib/procurement";

export const metadata = { title: "Всички договори" };
const PER = 50;
const sel = "rounded-sm ring-1 ring-rule px-2 py-2 text-[15px] bg-white w-full";
const YEARS = Array.from({ length: new Date().getFullYear() - 2019 }, (_, i) => String(new Date().getFullYear() - i));

async function Content({ searchParams }: { searchParams: Promise<ListFilter> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.s) || 1);
  const rows = await contractList(sp, PER + 1, (page - 1) * PER);
  const more = rows.length > PER;
  const qs = (extra: Record<string, string | number>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v)); return p.toString(); };
  return (
    <>
      <form action="/porachki/dogovori" className="bg-surface rounded-sm p-4 mb-6 grid grid-cols-2 lg:grid-cols-6 gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Дума от предмета" className="col-span-2 rounded-sm ring-1 ring-rule px-3 py-2 text-[16px]" />
        <select name="god" defaultValue={sp.god ?? ""} className={sel} aria-label="Година"><option value="">Всички години</option>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        <select name="cpv" defaultValue={sp.cpv ?? ""} className={sel} aria-label="Сектор"><option value="">Всички сектори</option>{Object.entries(CPV_DIV).map(([k, l]) => <option key={k} value={k}>{k} {l}</option>)}</select>
        <select name="min" defaultValue={sp.min ?? ""} className={sel} aria-label="Стойност"><option value="">Всяка стойност</option><option value="70000">над 70 000 €</option><option value="500000">над 500 000 €</option><option value="5000000">над 5 млн. €</option></select>
        <select name="red" defaultValue={sp.red ?? ""} className={sel} aria-label="Подредба"><option value="">Най-нови</option><option value="stoinost">Най-голяма стойност</option></select>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="edna" value="1" defaultChecked={sp.edna === "1"} /> Само с една оферта</label>
        <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="bez" value="1" defaultChecked={sp.bez === "1"} /> Само без открит конкурс</label>
        <button className="bg-red text-white px-5 py-2 rounded-sm font-semibold">Покажи</button>
        <a href={`/porachki/dogovori/csv?${qs({ s: "" })}`} className="text-center ring-1 ring-rule rounded-sm px-3 py-2 bg-white no-underline">CSV (до 2 000)</a>
      </form>
      {sp.q && sp.red !== "stoinost" && rows.length > 0 && <p className="text-sm text-muted mb-2">При търсене по дума договорите не са подредени по дата. За по-точно търсене (място, тема, фирма) ползвайте <Link href={`/tarsene?q=${encodeURIComponent(sp.q)}`}>умното търсене</Link>.</p>}
      {!rows.length ? <p className="text-[15px] bg-surface rounded-sm p-4">Няма договори по тези условия (или търсенето отне твърде дълго — опитайте с година или сектор).</p> : (
        <ul className="divide-y divide-rule border-y border-rule text-[15px]">{rows.slice(0, PER).map((c) => (
          <li key={c.id} className="py-2 grid sm:grid-cols-[1fr_auto] gap-x-4">
            <span><Link href={contractUrl(c.id)}>{(c.tender_name ?? "").replace(/^[„"]|[“"]$/g, "").slice(0, 220)}</Link>
              <span className="block text-sm text-muted">{fmtDate(c.contract_date)} · <Link href={buyerUrl(c.buyer_eik)}>{c.buyer_name}</Link> → {c.supplier_eiks.map((e, i) => <span key={e + i}>{i > 0 && ", "}<Link href={firmUrl(e)}>{c.supplier_names[i] ?? e}</Link></span>)}{c.offers_count === 1 ? " · една оферта" : c.offers_count ? ` · ${c.offers_count} оферти` : ""}{c.is_framework ? " · рамково споразумение" : ""}</span></span>
            <span className="num font-semibold">{fmtEur(c.contract_value_eur)}</span>
          </li>
        ))}</ul>
      )}
      {(page > 1 || more) && (
        <nav className="flex gap-3 justify-between mt-4 text-[15px]">
          {page > 1 ? <Link href={`/porachki/dogovori?${qs({ s: page - 1 })}`}>← По-предишни</Link> : <span />}
          <span className="text-muted">Страница {page}</span>
          {more ? <Link href={`/porachki/dogovori?${qs({ s: page + 1 })}`}>Следващи →</Link> : <span />}
        </nav>
      )}
    </>
  );
}

export default function Dogovori({ searchParams }: { searchParams: Promise<ListFilter> }) {
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead="Всички договори от ЦАИС ЕОП от 2020 г. с филтри: само с една оферта, без конкурс, по година, сектор и стойност.">Всички договори</Title>
      <Suspense fallback={<p className="text-muted">Зареждане…</p>}><Content searchParams={searchParams} /></Suspense>
    </Page>
  );
}
