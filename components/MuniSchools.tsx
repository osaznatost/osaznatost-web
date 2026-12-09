import { SectionTitle } from "@/components/ui";
import { data } from "@/lib/data";

type R = [number | null, number | null, number]; // БЕЛ, МАТ, явили се
type School = { code: string; name: string; place: string; r: Record<string, Record<string, R>> };
type Muni = { muni: string; avg: Record<string, Record<string, R>>; schools: School[] };
type Meta = { source: string; years: number[]; national: Record<string, Record<string, [number | null, number | null]>> };

const KINDS: [string, string, string][] = [
  ["nvo-4", "4. клас (НВО)", "точки от 100"],
  ["nvo-7", "7. клас (НВО)", "точки от 100"],
  ["nvo-10", "10. клас (НВО)", "точки от 100"],
  ["dzi", "Матура по БЕЛ (ДЗИ)", "оценка от 2 до 6"],
];
const f = (v: number | null | undefined, d = 1) => (v == null ? "–" : v.toLocaleString("bg-BG", { minimumFractionDigits: d, maximumFractionDigits: d }));

/** Резултатите на училищата в общината на националните външни оценявания и матурите, спрямо средното за страната. */
export async function MuniSchools({ code }: { code: string }) {
  const [M, meta] = await Promise.all([data<Muni>(`schools/${code}.json`), data<Meta>("schools/meta.json")]);
  if (!M || !meta) return null;
  const y = String(meta.years[meta.years.length - 1]);
  const rows = KINDS.filter(([k]) => M.avg[k]?.[y]?.[2]);
  const s7 = M.schools.filter((s) => s.r["nvo-7"]?.[y]?.[2]).sort((a, b) => (b.r["nvo-7"][y][1] ?? 0) - (a.r["nvo-7"][y][1] ?? 0));
  return (
    <section id="uchilishta" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Училищата</SectionTitle>
      <p className="text-[15px] -mt-2 mb-4 max-w-3xl">Средните резултати на учениците от общината на изпитите през {y} г. спрямо средното за страната. Резултатът зависи и от състава на учениците, не само от училището, затова това е повод за въпрос, а не оценка на учителите.</p>
      <div className="overflow-x-auto mb-6">
        <table data-nostack className="w-full text-[15px] border-collapse num">
          <thead><tr className="text-left border-b border-rule"><th className="py-1 pr-3">Изпит</th><th className="py-1 px-2 text-right">Явили се</th><th className="py-1 px-2 text-right">БЕЛ</th><th className="py-1 px-2 text-right">Страната</th><th className="py-1 px-2 text-right">Математика</th><th className="py-1 pl-2 text-right">Страната</th></tr></thead>
          <tbody>{rows.map(([k, label, unit]) => {
            const a = M.avg[k][y], n = meta.national[k]?.[y] ?? [null, null], d = k === "dzi" ? 2 : 1;
            return (
              <tr key={k} className="border-b border-rule">
                <td className="py-1 pr-3">{label} <span className="text-xs text-muted">({unit})</span></td>
                <td className="py-1 px-2 text-right">{a[2]}</td>
                <td className={`py-1 px-2 text-right ${a[0] != null && n[0] != null && a[0] < n[0] ? "font-semibold" : ""}`}>{f(a[0], d)}</td>
                <td className="py-1 px-2 text-right text-muted">{f(n[0], d)}</td>
                <td className={`py-1 px-2 text-right ${a[1] != null && n[1] != null && a[1] < n[1] ? "font-semibold" : ""}`}>{f(a[1], d)}</td>
                <td className="py-1 pl-2 text-right text-muted">{f(n[1], d)}</td>
              </tr>
            );
          })}</tbody>
        </table>
        <p className="text-xs text-muted mt-1">С по-тъмно е резултат под средния за страната.</p>
      </div>
      {s7.length > 0 && (
        <>
          <h3 className="font-semibold mb-2">Училищата след 7. клас, {y} г.</h3>
          <ul className="divide-y divide-rule border-y border-rule text-[15px]">{s7.map((s) => {
            const r = s.r["nvo-7"], prev = r[String(Number(y) - 1)];
            return (
              <li key={s.code} className="py-1.5 grid grid-cols-[1fr_auto] gap-x-4">
                <span>{s.name}<span className="block text-xs text-muted">{s.place} · {r[y][2]} ученици</span></span>
                <span className="num text-right">БЕЛ {f(r[y][0])} · МАТ {f(r[y][1])}{prev?.[1] != null && r[y][1] != null ? <span className="block text-xs text-muted">МАТ {prev[1] <= r[y][1] ? "+" : "−"}{f(Math.abs(r[y][1] - prev[1]))} спрямо {Number(y) - 1} г.</span> : null}</span>
              </li>
            );
          })}</ul>
        </>
      )}
      <p className="text-xs text-muted mt-2">Източник: {meta.source}.</p>
    </section>
  );
}
