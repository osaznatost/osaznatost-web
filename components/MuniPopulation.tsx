import Link from "next/link";
import { MultiLine } from "@/components/Charts";
import { SectionTitle } from "@/components/ui";
import { data } from "@/lib/data";
import { placeHref } from "@/lib/regions";

type Pop = { years: number[]; perm: (number | null)[]; curr: (number | null)[]; settlements: Record<string, { perm: (number | null)[]; curr: (number | null)[] }> };
const fmt = (n: number) => n.toLocaleString("bg-BG");
const pct = (a: number, b: number) => `${b >= a ? "+" : "−"}${Math.abs(((b - a) / a) * 100).toLocaleString("bg-BG", { maximumFractionDigits: 1 })}%`;

/** Динамика на населението по адресна регистрация (ГРАО), с населените места. */
export async function MuniPopulation({ code, name, settlements, census }: { code: string; name: string; settlements: [string, string, number][]; census?: number | null }) {
  const p = await data<Pop>(`population/${code}.json`).catch(() => null);
  if (!p) return null;
  const idx = p.years.map((y, i) => [y, p.curr[i]] as const).filter(([, v]) => v != null);
  if (idx.length < 3) return null;
  const [y0, v0] = idx[0], [y1, v1] = idx[idx.length - 1];
  const i10 = idx.find(([y]) => y === y1 - 10);
  const series = p.years.flatMap((y, i) => [
    ...(p.curr[i] != null ? [{ series: "по настоящ адрес", x: y, value: p.curr[i]! }] : []),
    ...(p.perm[i] != null ? [{ series: "по постоянен адрес", x: y, value: p.perm[i]! }] : []),
  ]);
  const nameOf = new Map(settlements.map(([ek, n, k]) => [ek, `${k === 0 ? "гр." : "с."} ${n}`]));
  const last = p.years.indexOf(y1), ten = i10 ? p.years.indexOf(i10[0]) : -1;
  const rows = Object.entries(p.settlements)
    .map(([ek, s]) => ({ ek, now: s.curr[last], before: ten >= 0 ? s.curr[ten] : null }))
    .filter((r) => r.now != null)
    .sort((a, b) => (b.now ?? 0) - (a.now ?? 0));
  const empty = rows.filter((r) => r.now === 0).length;
  return (
    <section id="naselenie" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Как се променя населението</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-3 max-w-3xl">
        По адресна регистрация (ГРАО), към 31 декември на всяка година. Хората, заминали в чужбина, често остават с адрес тук, затова числата са по-високи от преброяването{census ? <> (2021 г.: {fmt(census)} души)</> : null}. Посоката на промяната е надеждна, точният брой не е.
      </p>
      <p className="text-[15px] mb-3 max-w-3xl">
        Регистрирани по настоящ адрес в община {name}: <b>{fmt(v1!)}</b> в {y1} г. Спрямо {y0} г.: <b>{pct(v0!, v1!)}</b>{i10 && <>; за последните 10 години: <b>{pct(i10[1]!, v1!)}</b></>}.
        {empty > 0 && <> Населени места без нито един жител по настоящ адрес: {empty}.</>}
      </p>
      <div className="ring-1 ring-rule rounded-sm p-4 bg-white max-w-4xl"><MultiLine data={series} yLabel="души" height={260} /></div>
      {rows.length > 1 && (
        <details className="mt-4 text-[15px] max-w-3xl">
          <summary className="cursor-pointer font-semibold text-green">Населените места ({rows.length})</summary>
          <table className="w-full num mt-2"><thead><tr className="text-sm text-muted text-left"><th></th><th className="text-right">{y1} г.</th>{ten >= 0 && <th className="text-right">{i10![0]} г.</th>}{ten >= 0 && <th className="text-right">Промяна</th>}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.ek} className="border-t border-rule">
                <td className="py-1"><Link href={placeHref.settlement(code, r.ek)}>{nameOf.get(r.ek) ?? r.ek}</Link></td>
                <td className="text-right font-semibold">{fmt(r.now!)}</td>
                {ten >= 0 && <td className="text-right text-muted">{r.before != null ? fmt(r.before) : "–"}</td>}
                {ten >= 0 && <td className="text-right">{r.before ? pct(r.before, r.now!) : "–"}</td>}
              </tr>
            ))}</tbody></table>
        </details>
      )}
    </section>
  );
}

/** Населението на едно населено място по адресна регистрация (ГРАО). */
export async function SettlementPopulation({ code, ekatte, label }: { code: string; ekatte: string; label: string }) {
  const p = await data<Pop>(`population/${code}.json`).catch(() => null);
  const st = p?.settlements[ekatte];
  if (!p || !st) return null;
  const pts = p.years.map((y, i) => [y, st.curr[i]] as const).filter(([, v]) => v != null);
  if (pts.length < 3) return null;
  const [y0, v0] = pts[0], [y1, v1] = pts[pts.length - 1];
  const i10 = pts.find(([y]) => y === y1 - 10);
  const series = p.years.flatMap((y, i) => [
    ...(st.curr[i] != null ? [{ series: "по настоящ адрес", x: y, value: st.curr[i]! }] : []),
    ...(st.perm[i] != null ? [{ series: "по постоянен адрес", x: y, value: st.perm[i]! }] : []),
  ]);
  return (
    <section id="naselenie" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Как се променя населението</SectionTitle>
      <p className="text-[15px] mb-3 max-w-3xl">
        Регистрирани по настоящ адрес в {label}: <b>{fmt(v1!)}</b> в {y1} г.{v0 ? <> Спрямо {y0} г.: <b>{pct(v0, v1!)}</b></> : null}{i10?.[1] ? <>; за последните 10 години: <b>{pct(i10[1], v1!)}</b></> : null}.
      </p>
      <p className="text-sm text-muted -mt-1 mb-3 max-w-3xl">По адресна регистрация (ГРАО), към 31 декември. Заминалите в чужбина често остават с адрес тук, затова броят е по-висок от реалния; посоката на промяната е надеждна.</p>
      <div className="ring-1 ring-rule rounded-sm p-4 bg-white max-w-4xl"><MultiLine data={series} yLabel="души" height={220} /></div>
    </section>
  );
}
