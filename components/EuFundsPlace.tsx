import Link from "next/link";
import { data } from "@/lib/data";
import { firmUrl, fmtEur } from "@/lib/procurement";

type Row = [string, string, string | null, string | null, number, number, string, string | null];
type Place = { n: number; ben: number; total: number; paid: number; progs: [string, number, number][]; top: Row[] };
type Meta = { updated: string; source: string; url: string };

/** Евросредства (ИСУН 2020) за проекти с място на изпълнение в населеното място. */
export async function EuFundsPlace({ ekatte, name }: { ekatte: string; name: string }) {
  const [shard, meta] = await Promise.all([data<Record<string, Place>>(`funds/ekatte/${ekatte.slice(0, 2)}.json`), data<Meta>("funds/ekatte/meta.json")]);
  const p = shard?.[ekatte];
  if (!meta) return <p className="text-[15px]">Данните се зареждат при следващото обновяване.</p>;
  if (!p) return <p className="text-[15px]">В ИСУН няма проекти с евросредства, посочени с място на изпълнение {name}. Проекти за цялата община или област не са тук.</p>;
  return (
    <>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[["Проекти", p.n.toLocaleString("bg-BG")], ["Бенефициенти", p.ben.toLocaleString("bg-BG")], ["Обща стойност", fmtEur(p.total)], ["Изплатено", `${fmtEur(p.paid)} (${p.total ? Math.round((p.paid / p.total) * 100) : 0}%)`]].map(([l, v]) => (
          <div key={l} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{l}</p><p className="display num text-[1.4rem] sm:text-[1.8rem] leading-none mt-1 break-words">{v}</p></div>
        ))}
      </section>
      <p className="text-[15px] mb-3"><b>По програми:</b> {p.progs.map(([n, c, t]) => `${n} (${c}, ${fmtEur(t)})`).join("; ")}.</p>
      <ul className="divide-y divide-rule border-y border-rule text-[15px]">{p.top.map((c) => (
        <li key={c[0]} className="py-2 grid sm:grid-cols-[1fr_auto] gap-x-4">
          <span>{c[1]}<span className="block text-sm text-muted">{c[2] && /^\d{9,13}$/.test(c[2]) ? <Link href={firmUrl(c[2])}>{c[3]}</Link> : c[3]} · {c[6]} · {c[7]} · {c[0]}</span></span>
          <span className="num whitespace-nowrap"><b>{fmtEur(c[4])}</b><span className="block text-sm text-muted">изплатено {fmtEur(c[5])}</span></span>
        </li>
      ))}</ul>
      {p.n > p.top.length && <p className="text-sm text-muted mt-2">Показани са {p.top.length}-те най-големи от {p.n} проекта.</p>}
      <p className="text-xs text-muted mt-3">Източник: {meta.source}; <a href={meta.url}>naiasno.bg/funds</a>. Обновено на {meta.updated.split("-").reverse().join(".")}. Бенефициентите са организации и фирми; данните за физически лица не се показват.</p>
    </>
  );
}
