// „За какво харчи общината“: касовото изпълнение по функции (МФ), спрямо средното за страната.
import { MultiLine } from "@/components/Charts";
import { SectionTitle } from "@/components/ui";
import { muniFunctions } from "@/lib/muniFunctions";

const mn = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("bg-BG", { maximumFractionDigits: 1 })} млн. €` : `${Math.round(v / 1e3).toLocaleString("bg-BG")} хил. €`);
const pc = (a: number, b: number) => (b ? `${((a / b) * 100).toLocaleString("bg-BG", { maximumFractionDigits: 1 })}%` : "–");

export async function MuniFunctions({ code, population }: { code: string; population?: number | null }) {
  const D = await muniFunctions().catch(() => null);
  const M = D?.munis[code];
  if (!D || !M) return null;
  const years = Object.keys(M).sort();
  const full = years.filter((y) => !D.partial[y]);
  const y = full.at(-1);
  if (!y) return null;
  const cur = M[y], tot = cur.f.reduce((s, v) => s + v, 0);
  // средният дял за страната (сбор на всички общини без Столична, за да не я изкривява)
  const nat = D.functions.map((_, i) => Object.entries(D.munis).filter(([c]) => c !== "SOF46").reduce((s, [, x]) => s + (x[y]?.f[i] ?? 0), 0));
  const natTot = nat.reduce((s, v) => s + v, 0);
  const order = D.functions.map((n, i) => ({ n, i, v: cur.f[i] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const main = order.slice(0, 5).map((x) => x.i);
  const series = main.flatMap((i) => years.filter((yy) => !D.partial[yy]).map((yy) => ({ series: D.functions[i], x: yy, value: Math.round((M[yy]?.f[i] ?? 0) / 1e4) / 100 })));
  const admin = cur.s["2"] ?? 0;
  const natAdmin = Object.entries(D.munis).filter(([c]) => c !== "SOF46").reduce((s, [, x]) => s + (x[y]?.s["2"] ?? 0), 0);
  return (
    <section id="razhodi" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>За какво харчи общината</SectionTitle>
      <p className="text-[15px] -mt-2 mb-4 max-w-3xl">През {y} г. общината е похарчила <b>{mn(tot)}</b>{population ? <> ({Math.round(tot / population).toLocaleString("bg-BG")} € на жител)</> : null}. Делът за администрацията (кмет, общински съвет, служители) е <b>{pc(admin, tot)}</b> при средно {pc(natAdmin, natTot)} за общините в страната.</p>
      <div className="overflow-x-auto max-w-4xl"><table className="w-full text-[15px] num">
        <thead><tr className="text-left border-b border-rule text-sm text-muted"><th className="py-2 pr-3">Функция</th><th className="text-right px-2">{y} г.</th><th className="text-right px-2">Дял</th><th className="text-right px-2">Средно за общините</th></tr></thead>
        <tbody>{order.map(({ n, i, v }) => (
          <tr key={i} className="border-b border-rule"><td className="py-1.5 pr-3">{n}</td><td className="text-right px-2">{mn(v)}</td><td className="text-right px-2 font-semibold">{pc(v, tot)}</td><td className="text-right px-2 text-muted">{pc(nat[i], natTot)}</td></tr>
        ))}</tbody>
      </table></div>
      <p className="text-sm mt-3 max-w-3xl">В това число: {Object.entries(D.sub).filter(([k]) => k !== "2" && (cur.s[k] ?? 0) > 0).map(([k, l]) => `${l.toLowerCase()} ${mn(cur.s[k])}`).join(" · ")}.</p>
      {full.length > 2 && <div className="ring-1 ring-rule rounded-sm p-4 bg-white mt-4 max-w-4xl"><MultiLine data={series} yLabel="млн. €" height={280} /></div>}
      <p className="text-xs text-muted mt-2 max-w-3xl">Източник: {D.source}. Касови разходи (реално платени) по функции на Единната бюджетна класификация, до {years.at(-1)} г.{Object.keys(D.partial).length ? ` (${Object.entries(D.partial).map(([k, v]) => `${k} г. — ${v.toLowerCase()}`).join("; ")})` : ""}. Сумите до 2025 г. са превърнати от лева в евро по фиксирания курс 1,95583.</p>
    </section>
  );
}
