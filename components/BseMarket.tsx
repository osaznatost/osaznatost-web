import { MultiLine } from "@/components/Charts";
import { SectionTitle } from "@/components/ui";
import { bseMarket } from "@/lib/bse";
import { fmt } from "@/lib/stats";

const ABOUT: Record<string, string> = {
  SOFIX: "15-те най-търгувани акции, претеглени с капитализацията",
  BGBX40: "40-те най-ликвидни акции",
  BGTR30: "30 акции с равни тегла, с дивидентите",
  BGREIT: "дружествата със специална инвестиционна цел (имоти)",
  "BGBX40 TR": "BGBX40 с реинвестирани дивиденти",
};
const pct = (v: number | null) => (v == null ? "–" : `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v * 100), 1)}%`);
const eur = (v: number) => (v >= 1e9 ? `${fmt(v / 1e9, 2)} млрд. €` : `${fmt(v / 1e6, 1)} млн. €`);

/** Българският пазар като цяло: индексите, капитализацията и оборота по седмици, плюс сравнение с другите борси. */
export async function BseMarket() {
  const M = await bseMarket();
  if (!M) return null;
  const names = Object.keys(M.last).filter((n) => M.last[n].v != null);
  const y = M.updated.slice(0, 4);
  const cap = M.cap.at(-1)?.[1] ?? null;
  const t = M.turnover.at(-1);
  const yTurn = M.turnover.filter(([w]) => w.startsWith(y)).reduce((s, r) => s + r[1], 0);
  const region = M.world.filter((w) => !["САЩ", "Япония", "Хонг Конг", "Индия", "Южна Корея", "Сингапур"].includes(w.country));
  const cmp = [{ name: "SOFIX", country: "България", ytd: M.last.SOFIX?.ytd ?? null }, ...region].sort((a, b) => (b.ytd ?? -9) - (a.ytd ?? -9));
  return (
    <section id="pazar" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Пазарът, седмица до {M.updated.split("-").reverse().join(".")}</SectionTitle>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5 mb-6">
        {names.map((n) => (
          <div key={n} className="bg-surface rounded-sm p-3">
            <p className="text-xs text-muted">{n}</p>
            <p className="num text-xl font-semibold leading-tight">{fmt(M.last[n].v!, 2)}</p>
            <p className={`num text-sm font-semibold ${(M.last[n].ytd ?? 0) >= 0 ? "text-[#2f7d57]" : "text-red"}`}>{pct(M.last[n].ytd)} от началото на {y}</p>
            <p className="text-xs text-muted mt-0.5">{ABOUT[n]}</p>
          </div>
        ))}
      </div>
      <div className="ring-1 ring-rule rounded-sm p-3 bg-white mb-2">
        <MultiLine data={["SOFIX", "BGBX40", "BGTR30", "BGREIT"].flatMap((n) => (M.indices[n] ?? []).map(([w, v]) => ({ series: n, x: w, value: v })))} />
      </div>
      <p className="text-xs text-muted mb-6">Стойностите са в края на всяка седмица. Индексите са в точки и не са сравними помежду си по ниво, а по посока.</p>

      <div className="grid gap-3 sm:grid-cols-3 mb-6">
        <div className="bg-surface rounded-sm p-3"><p className="text-xs text-muted">Пазарна капитализация (основен пазар)</p><p className="num text-xl font-semibold">{cap ? eur(cap) : "–"}</p></div>
        <div className="bg-surface rounded-sm p-3"><p className="text-xs text-muted">Оборот за седмицата</p><p className="num text-xl font-semibold">{t ? eur(t[1]) : "–"}</p><p className="text-xs text-muted">{t ? `${fmt(t[2], 0)} сделки` : ""}</p></div>
        <div className="bg-surface rounded-sm p-3"><p className="text-xs text-muted">Оборот от началото на {y}</p><p className="num text-xl font-semibold">{eur(yTurn)}</p></div>
      </div>

      <h3 className="font-semibold mb-2">Българският пазар спрямо съседите и Европа, от началото на {y}</h3>
      <ul className="divide-y divide-rule border-y border-rule text-[15px] mb-2">
        {cmp.map((r) => (
          <li key={r.name} className={`py-1.5 grid grid-cols-[1fr_auto] gap-x-4 ${r.country === "България" ? "font-semibold" : ""}`}>
            <span>{r.name} <span className="text-xs text-muted">{r.country}</span></span>
            <span className={`num ${(r.ytd ?? 0) >= 0 ? "text-[#2f7d57]" : "text-red"}`}>{pct(r.ytd)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Промяната е в местна валута, без дивиденти. Източник: {M.source}.</p>
    </section>
  );
}
