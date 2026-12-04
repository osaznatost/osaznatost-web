import Link from "next/link";
import { Suspense } from "react";
import { Page, Title } from "@/components/ui";
import { buyerUrl, firmUrl, fmtEur } from "@/lib/procurement";
import { type RankFilter, rankSearch } from "@/lib/rankings";

export const metadata = { title: "Класации: възложители и изпълнители" };
const PER = 100;
const sel = "rounded-sm ring-1 ring-rule px-2 py-2 text-[15px] bg-white w-full";
const th = "text-right px-2";
const pc = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

async function Content({ searchParams }: { searchParams: Promise<RankFilter> }) {
  const sp = await searchParams;
  const r = await rankSearch(sp);
  if (!r) return <p className="text-[15px]">Класациите се изчисляват при следващото сутрешно обновяване.</p>;
  const { R, firms, rows } = r;
  const page = Math.max(1, Number(sp.s) || 1);
  const shown = rows.slice((page - 1) * PER, page * PER);
  const qs = (extra: Record<string, string | number>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v)); return p.toString(); };
  const obls = [...new Set(R.buyers.map((b) => b[8]).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "bg"));
  return (
    <>
      <nav className="flex gap-2 mb-4 text-[15px]">
        {([["", `Възложители (${R.buyersTotal.toLocaleString("bg-BG")})`], ["firmi", `Изпълнители (${R.suppliersTotal.toLocaleString("bg-BG")})`]] as const).map(([k, l]) => (
          <Link key={k} href={`/porachki/klasacii${k ? `?t=${k}` : ""}`} className={`rounded-full px-3 py-1 no-underline ${(sp.t ?? "") === k ? "bg-ink text-white" : "ring-1 ring-rule text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <form action="/porachki/klasacii" className="bg-surface rounded-sm p-4 mb-6 grid grid-cols-2 lg:grid-cols-5 gap-2">
        {sp.t && <input type="hidden" name="t" value={sp.t} />}
        <input name="q" defaultValue={sp.q} placeholder="Име или ЕИК" className="col-span-2 rounded-sm ring-1 ring-rule px-3 py-2 text-[16px]" />
        {!firms && <select name="obl" defaultValue={sp.obl ?? ""} className={sel} aria-label="Област"><option value="">Всички области</option>{obls.map((o) => <option key={o} value={o}>{o}</option>)}</select>}
        <select name="red" defaultValue={sp.red ?? ""} className={sel} aria-label="Подредба">
          <option value="">По стойност</option><option value="broi">По брой договори</option><option value="edna">По дял с една оферта (мин. 20 договора)</option>
        </select>
        <button className="bg-red text-white px-5 py-2 rounded-sm font-semibold">Покажи</button>
        <a href={`/porachki/klasacii/csv?${qs({ s: "" })}`} className="text-center ring-1 ring-rule rounded-sm px-3 py-2 bg-white no-underline">Изтегли CSV</a>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-[15px] num">
        <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-2">#</th><th className="pr-3">{firms ? "Изпълнител" : "Възложител"}</th><th className={th}>Договори</th><th className={th}>Стойност</th><th className={th}>Една оферта</th><th className={th}>{firms ? "Възложители" : "Изпълнители"}</th><th className={th}>Последен</th></tr></thead>
        <tbody>{shown.map((x, i) => (
          <tr key={x[0]} className="border-b border-rule align-top">
            <td className="py-1.5 pr-2 text-muted">{(page - 1) * PER + i + 1}</td>
            <td className="pr-3"><Link href={firms ? firmUrl(x[0]) : buyerUrl(x[0])}>{x[1]}</Link>{x[7] && <span className="block text-xs text-muted">{x[7]}, {x[8]}</span>}</td>
            <td className={th}>{x[2].toLocaleString("bg-BG")}</td><td className={th}>{fmtEur(x[3])}</td><td className={th}>{pc(x[4])}</td><td className={th}>{x[5].toLocaleString("bg-BG")}</td><td className={th}>{x[6] ? x[6].split("-").reverse().join(".") : "–"}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {rows.length > PER && (
        <nav className="flex gap-3 justify-between mt-4 text-[15px]">
          {page > 1 ? <Link href={`/porachki/klasacii?${qs({ s: page - 1 })}`}>← По-предишни</Link> : <span />}
          <span className="text-muted">Страница {page} от {Math.ceil(rows.length / PER)}</span>
          {page * PER < rows.length ? <Link href={`/porachki/klasacii?${qs({ s: page + 1 })}`}>Следващи →</Link> : <span />}
        </nav>
      )}
      <p className="text-xs text-muted mt-6">Първите 3 000 по стойност от всички договори в ЦАИС ЕОП от 2020 г. Без рамковите споразумения, вероятно грешните и двойно публикуваните стойности. Обновено на {R.updated.split("-").reverse().join(".")}.</p>
    </>
  );
}

export default function Klasacii({ searchParams }: { searchParams: Promise<RankFilter> }) {
  return (
    <Page>
      <Title back={{ href: "/porachki", label: "Поръчки" }} lead="Кои институции възлагат най-много и кои фирми печелят най-много. С брой договори, дял с една оферта и CSV.">Класации</Title>
      <Suspense fallback={<p className="text-muted">Зареждане…</p>}><Content searchParams={searchParams} /></Suspense>
    </Page>
  );
}
