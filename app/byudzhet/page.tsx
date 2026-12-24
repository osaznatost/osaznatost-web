import Link from "next/link";
import { LawAnalysis } from "@/components/LawAnalysis";
import { MoneyFlow, type FlowLink, type FlowNode } from "@/components/MoneyFlow";
import { TallyBar } from "@/components/parliament";
import { Page, SectionTitle, Title } from "@/components/ui";
import raw from "@/data/budget.json";
import { allBills, type Bill } from "@/lib/bills";
import { data } from "@/lib/data";
import { getLaw } from "@/lib/laws";
import { PARTIES, VOTES, formatDate, getVote, partyBreakdown, partyName, partyPosition } from "@/lib/parliament";

export const metadata = { title: `Държавният бюджет ${(raw as { year: number }).year}` };

type Line = { code: string; label: string; eur: number | null; lines: Line[] };
type TLine = { code: string; depth: number; labelBg: string; plannedEur: number };
const B = raw as unknown as {
  source: string; year: number; revenue: { total: number; lines: Line[] }; expenditure: { total: number; lines: Line[] };
  euContribution: number; transfers: { lines: TLine[]; totalEur: number }; balance: number;
  ministries: { name: string; planned: number }[];
  execution: { throughMonth: number | null; revenue: { ytdEur: number; annualisedEur: number; lowEur: number; highEur: number }; expenditure: { ytdEur: number; annualisedEur: number; lowEur: number; highEur: number } };
  history: { year: number; revenue: number; expenditure: number; transfers: number | null; balance: number | null }[];
  prev: Record<string, { revenue: Record<string, number | null>; expenditure: Record<string, number | null>; transfers: Record<string, number>; ministries: Record<string, number> }>;
};
const PREV_Y = String(B.year - 1);
const PY = Object.keys(B.prev ?? {}).sort();
/** Стойност на ред по код в предходна година (законът за бюджета). */
const prevByCode = (y: string, kind: "revenue" | "expenditure" | "transfers", code: string) => {
  const m = B.prev?.[y]?.[kind] ?? {};
  const k = Object.keys(m).find((x) => x.split("|")[0] === code);
  return k ? m[k] ?? undefined : undefined;
};
function Delta({ now, before, year = PREV_Y }: { now: number; before?: number | null; year?: string }) {
  if (before == null || !before) return <span className="text-xs text-muted">няма ред за {year} г.</span>;
  const d = Math.round(((now - before) / Math.abs(before)) * 1000) / 10 || 0;
  const cls = Math.abs(d) < 1 ? "text-ink" : d > 0 ? "text-green" : "text-red";
  return <span className={`text-xs ${cls}`}>{year} г.: {mn(before)} · {d > 0 ? "+" : ""}{d.toLocaleString("bg-BG", { maximumFractionDigits: 1 })}% ({d > 0 ? "+" : "−"}{mn(Math.abs(now - before))})</span>;
}

const bn = (n: number, d = 2) => `${(n / 1e9).toLocaleString("bg-BG", { maximumFractionDigits: d, minimumFractionDigits: d })} млрд. €`;
const mn = (n: number) => `${Math.round(n / 1e6).toLocaleString("bg-BG")} млн. €`;
const POS: Record<string, string> = { y: "За", n: "Против", a: "Въздържал се", split: "Разделени", absent: "Отсъства" };
const MONTHS = ["", "януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];

function Bars({ items, color = "#1F4D3A" }: { items: { label: string; value: number; note?: string; prev?: number | null }[]; color?: string }) {
  const max = Math.max(...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="flex justify-between gap-3 text-[15px]"><span>{i.label}</span><b className="num whitespace-nowrap">{mn(i.value)}</b></div>
          <div className="h-2.5 bg-surface rounded-sm mt-1"><div className="h-full rounded-sm" style={{ width: `${(i.value / max) * 100}%`, background: color }} /></div>
          {i.prev !== undefined && <p className="mt-0.5"><Delta now={i.value} before={i.prev} /></p>}
          {i.note && <p className="text-xs text-muted mt-0.5">{i.note}</p>}
        </li>
      ))}
    </ul>
  );
}

function VoteCard({ id, label }: { id: string; label: string }) {
  const v = getVote(id);
  if (!v) return null;
  const br = partyBreakdown(v);
  return (
    <div className="ring-1 ring-rule rounded-sm p-4">
      <p className="font-semibold"><Link href={`/parlament/glasuvane/${v.id}`}>{label}</Link></p>
      <p className="text-sm text-muted mb-3">{formatDate(v.date)} · за {v.tally.yes}, против {v.tally.no}, въздържал се {v.tally.abstain}</p>
      <ul className="space-y-1.5 text-sm">
        {PARTIES.filter((p) => br[p]).map((p) => (
          <li key={p} className="grid grid-cols-[150px_1fr_90px] gap-2 items-center">
            <span className="truncate">{partyName(p)}</span>
            <TallyBar c={br[p]} height={8} />
            <span className="text-right font-semibold">{POS[partyPosition(br[p])]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Редовете са плосък списък: децата на „1“ са „1.1“, „1.2“ и т.н. */
const kids = (all: Line[], code: string) => all.filter((l) => new RegExp(`^${code.replace(".", "\\.")}\\.\\d+$`).test(l.code));

// Бюджетът за следващата година, докато е в Народното събрание: законопроектите (държавен бюджет, ДОО, Здравна каса),
// докладите и гласуванията в комисиите, становищата и гласуванията в зала. Всичко идва от parliament.bg, без ръчна намеса.
const NEXT_KINDS: [RegExp, string][] = [
  [/държавния бюджет на Република България/i, "Държавният бюджет"],
  [/Държавното обществено осигуряване/i, "Бюджетът на НОИ (пенсии, обезщетения)"],
  [/Националната здравноосигурителна каса/i, "Бюджетът на Здравната каса"],
];
type Draft = { year: number; url: string; file: string; date: string; variant: string; revenue: { total: number; lines: { code: string; label: string; eur: number }[] }; expenditure: { total: number; lines: { code: string; label: string; eur: number }[] }; transfers: { total: number; lines: { code: string; label: string; eur: number }[] } | null; euContribution: number | null; balance: number | null };
/** Числата от проекта (чл. 1 на законопроекта) до приемането му, редом с приетия бюджет за текущата година. */
async function DraftNumbers({ year }: { year: number }) {
  const D = await data<Draft>("budget-draft.json");
  if (!D || D.year !== year) return null;
  const tr = (code: string) => B.transfers.lines.find((l) => l.code === code)?.plannedEur ?? null;
  const dtr = (code: string) => D.transfers?.lines.find((l) => l.code === code)?.eur ?? null;
  const line = (sec: "revenue" | "expenditure", code: string) => [B[sec].lines.find((l) => l.code === code)?.eur ?? null, D[sec].lines.find((l) => l.code === code)?.eur ?? null] as const;
  const rows: [string, number | null, number | null][] = [
    ["Приходи общо", B.revenue.total, D.revenue.total],
    ["  ДДС", ...line("revenue", "1.4")],
    ["  Данък върху доходите", ...line("revenue", "1.3")],
    ["  Корпоративен данък", ...line("revenue", "1.1")],
    ["  Акцизи", ...line("revenue", "1.5")],
    ["Разходи на централния бюджет", B.expenditure.total, D.expenditure.total],
    ["  Заплати и осигуровки (персонал)", ...line("expenditure", "1.1")],
    ["  Лихви по дълга", ...line("expenditure", "1.3")],
    ["  Капиталови разходи", ...line("expenditure", "2")],
    ["Трансфер за НОИ (пенсии)", tr("1.2"), dtr("1.2")],
    ["Трансфер за общините", tr("1.1"), dtr("1.1")],
    ["Трансфер за Здравната каса", tr("1.3"), dtr("1.3")],
    ["Вноска в бюджета на ЕС", B.euContribution, D.euContribution],
    ["Дефицит (салдо)", B.balance, D.balance],
  ];
  const pct = (a: number | null, b: number | null) => (a && b ? ((b - a) / Math.abs(a)) * 100 : null);
  return (
    <div className="mt-6 max-w-3xl">
      <p className="font-semibold text-[17px]">Проектът в числа: {year} срещу приетия {B.year}</p>
      <p className="text-sm text-muted mb-2">От чл. 1 на законопроекта (вариантът на {D.variant}). Това е проект: числата може да се променят при второ четене.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[15px] num">
          <thead><tr className="border-b border-rule text-left text-sm text-muted"><th className="py-1 pr-3 font-normal">Ред</th><th className="px-2 text-right font-normal">{B.year} (закон)</th><th className="px-2 text-right font-normal">{year} (проект)</th><th className="px-2 text-right font-normal">Промяна</th></tr></thead>
          <tbody>{rows.map(([l, a, b]) => {
            const p = pct(a, b);
            return (
              <tr key={l} className={`border-b border-rule ${l.startsWith("  ") ? "text-muted" : "font-semibold"}`}>
                <td className="py-1 pr-3">{l.trim()}</td>
                <td className="px-2 text-right">{a === null ? "—" : bn(a)}</td>
                <td className="px-2 text-right">{b === null ? "—" : bn(b)}</td>
                <td className="px-2 text-right">{p === null ? "—" : `${p > 0 ? "+" : ""}${p.toLocaleString("bg-BG", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="text-xs text-muted mt-2">Дефицитът е отрицателно число: колкото по-голям е по абсолютна стойност, толкова повече нов дълг. „Промяна“ при дефицита е спрямо размера му. Източник: <a href={D.file}>законопроектът в parliament.bg</a>.</p>
    </div>
  );
}

const orgName = (t: string) => t.split(/\s+по\s+(?=Законопроект|ЗД|ЗБ)|\s*-\s*Вх\.|\s+по\s+ЗД|\s+по\s+ЗБ/)[0].replace(/''/g, "“").trim();
async function NextBudget({ year }: { year: number }) {
  const all = await allBills();
  const bills = NEXT_KINDS.map(([re, label]) => ({ label, b: all.find((x) => !x.withdrawn && re.test(x.title) && x.title.includes(`за ${year} г`)) }))
    .filter((x): x is { label: string; b: Bill } => !!x.b);
  if (!bills.length) return null;
  const votes = VOTES.filter((v) => /бюджет/i.test(v.title) && v.title.includes(`за ${year} г`)).sort((a, b) => a.date.localeCompare(b.date) || a.item - b.item).slice(-4);
  return (
    <section className="mb-14">
      <SectionTitle>Бюджет {year} в Народното събрание</SectionTitle>
      <p className="text-[15px] max-w-3xl mb-4">Правителството е внесло проектите за {year} г. Докато траят обсъжданията, тук се появяват сами докладите и гласуванията в комисиите, становищата на организациите и гласуванията в пленарна зала.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {bills.map(({ label, b }) => {
          const cv = b.notes?.votes ?? [];
          const orgs = [...new Set(b.opinions.map((o) => orgName(o.title)))].filter(Boolean);
          const stage = b.hall.at(-1)?.stage ?? (b.reports.length ? `доклади на комисии (${b.reports.length})` : "внесен, в комисиите");
          return (
            <div key={b.id} className="ring-1 ring-rule rounded-sm p-4 text-sm">
              <p className="font-semibold text-[15px]"><a href={b.url}>{label} {year}</a></p>
              <p className="text-muted mb-2">Внесен на {formatDate(b.date)} от {b.byGov ? "Министерския съвет" : "народни представители"} · сега: {stage}</p>
              {cv.length > 0 && <>
                <p className="font-semibold mt-2">Гласувания в комисиите</p>
                <ul className="space-y-0.5">{cv.map((v, i) => <li key={i}>{v.committee.replace(/^Комисия /, "")}: за {v.yes}, против {v.no}, въздържал се {v.abst}</li>)}</ul>
              </>}
              {orgs.length > 0 && <>
                <p className="font-semibold mt-2">Становища ({orgs.length})</p>
                <p>{orgs.slice(0, 8).join(", ")}{orgs.length > 8 ? ` и още ${orgs.length - 8}` : ""}</p>
              </>}
            </div>
          );
        })}
      </div>
      <DraftNumbers year={year} />
      {votes.length > 0 && <div className="grid gap-4 lg:grid-cols-2 mt-4">{votes.map((v) => <VoteCard key={v.id} id={v.id} label={v.title.slice(0, 120)} />)}</div>}
      <p className="text-xs text-muted mt-3">Източник: parliament.bg. Становищата са на външни организации; показваме ги, без да ги оценяваме.</p>
    </section>
  );
}

export default function Byudzhet() {
  const taxes = B.revenue.lines.find((l) => l.code === "1")!;
  const nonTax = B.revenue.lines.find((l) => l.code === "2")!;
  const tr = (code: string) => B.transfers.lines.find((l) => l.code === code)?.plannedEur ?? 0;
  const deficit = -B.balance;
  const topMin = B.ministries.slice(0, 8);
  const ministriesSum = B.ministries.reduce((s, m) => s + (m.planned ?? 0), 0);
  const otherMin = ministriesSum - topMin.reduce((s, m) => s + m.planned, 0);
  const central = B.expenditure.total - ministriesSum;

  // Паричният поток на централния бюджет: откъде идват и къде отиват парите.
  const taxNodes = kids(B.revenue.lines, "1").filter((l) => (l.eur ?? 0) > 1e9);
  const otherTax = (taxes.eur ?? 0) - taxNodes.reduce((s, l) => s + (l.eur ?? 0), 0);
  const nodes: FlowNode[] = [
    ...taxNodes.map((l) => ({ id: `r${l.code}`, label: l.label.replace("Данък върху добавената стойност", "ДДС").replace("Данъци върху доходите на физически лица", "Данък върху доходите"), kind: "source" as const })),
    { id: "rOther", label: "Други данъци", kind: "source" },
    { id: "rNon", label: "Неданъчни приходи (такси, дивиденти)", kind: "source" },
    { id: "rDebt", label: "Дефицит: нов дълг", kind: "annex" },
    { id: "budget", label: "Централен бюджет", kind: "buyer" },
    { id: "tDoo", label: "НОИ: пенсии и обезщетения", kind: "supplier" },
    { id: "tMuni", label: "Общините", kind: "supplier" },
    { id: "tNzok", label: "Здравната каса", kind: "supplier" },
    { id: "tEu", label: "Съфинансиране на еврофондове", kind: "supplier" },
    { id: "eu", label: "Вноска в бюджета на ЕС", kind: "sub" },
    ...topMin.map((m, i) => ({ id: `m${i}`, label: m.name.replace("Министерство на", "М-во на"), kind: "sub" as const })),
    { id: "mOther", label: "Други министерства и органи", kind: "sub" },
    { id: "central", label: "Лихви, резерви и централни разходи", kind: "unknown" },
  ];
  const links: FlowLink[] = [
    ...taxNodes.map((l) => ({ source: `r${l.code}`, target: "budget", value: l.eur ?? 0 })),
    { source: "rOther", target: "budget", value: otherTax },
    { source: "rNon", target: "budget", value: (nonTax.eur ?? 0) },
    { source: "rDebt", target: "budget", value: deficit },
    { source: "budget", target: "tDoo", value: tr("1.2") },
    { source: "budget", target: "tMuni", value: tr("1.1") },
    { source: "budget", target: "tNzok", value: tr("1.3") },
    { source: "budget", target: "tEu", value: tr("1.4") + tr("1.5") },
    { source: "budget", target: "eu", value: B.euContribution },
    ...topMin.map((m, i) => ({ source: "budget", target: `m${i}`, value: m.planned })),
    { source: "budget", target: "mOther", value: otherMin },
    { source: "budget", target: "central", value: central },
  ];

  const cur = kids(B.expenditure.lines, "1");
  const NAMES: Record<string, string> = { "1.1": "Заплати и осигуровки на служителите", "1.2": "Субсидии за предприятия и организации", "1.3": "Лихви по дълга", "1.4": "Социални плащания към домакинствата" };
  const econ = [
    ...cur.map((l) => ({ label: NAMES[l.code] ?? l.label, value: l.eur ?? 0, prev: prevByCode(PREV_Y, "expenditure", l.code) ?? null })),
    { label: "Издръжка (стоки, услуги, ток, горива)", value: (B.expenditure.lines.find((l) => l.code === "1")?.eur ?? 0) - cur.reduce((x, l) => x + (l.eur ?? 0), 0), prev: (() => { const t = prevByCode(PREV_Y, "expenditure", "1"); if (t == null) return null; return t - cur.reduce((x, l) => x + (prevByCode(PREV_Y, "expenditure", l.code) ?? 0), 0); })() },
    { label: "Капиталови разходи (строителство, ремонти, техника)", value: B.expenditure.lines.find((l) => l.code === "2")?.eur ?? 0, prev: prevByCode(PREV_Y, "expenditure", "2") ?? null },
  ].sort((a, b) => b.value - a.value);

  const ex = B.execution;
  const LAW_SLUG = `darzhavniya-byudzhet-na-republika-balgariya-za-${B.year}-g`;
  const law = getLaw(LAW_SLUG);
  const is2026 = B.year === 2026; // редакционният текст (гласувания, дефицит, дълг) е писан за бюджет 2026

  return (
    <Page>
      <Title lead={`Откъде идват парите на държавата, къде отиват, кой ги гласува и какво се очаква. Числата са от закона${is2026 ? ", приет на 24 юли 2026 г.," : ` за ${B.year} г.`} и от отчетите за изпълнението му. Годините от ${B.history[0]?.year} насам са за сравнение по-долу.`}>
        Държавният бюджет {B.year}
      </Title>

      <NextBudget year={B.year + 1} />

      {is2026 && <><section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 mb-6">
        {[
          ["Всички разходи на държавата", "56,8 млрд. €", "консолидирана програма: централен бюджет, НОИ, Здравна каса, общини"],
          ["Всички приходи", "49,6 млрд. €", "данъци, осигуровки, еврофондове"],
          ["Дефицит", "7,2 млрд. €", "5,7% от БВП, най-високият от 20 години"],
          ["Таван на новия дълг", "10,1 млрд. €", "от тях до 3,26 млрд. € заем за отбрана (SAFE)"],
        ].map(([l, v, n]) => (
          <div key={l} className="bg-surface rounded-sm p-4">
            <p className="text-sm text-muted">{l}</p>
            <p className="display num text-[2rem] sm:text-[2.6rem] leading-none mt-1 whitespace-nowrap">{v}</p>
            <p className="text-sm mt-1">{n}</p>
          </div>
        ))}
      </section>
      <p className="text-xs text-muted mb-12">Обобщените числа са по закона и анализите, цитирани по-долу (източници [2], [3] и [4]). Разбивката под тях е за централния бюджет, по данни на Министерството на финансите.</p></>}

      <section className="mb-14">
        <SectionTitle>Откъде идват и къде отиват парите</SectionTitle>
        <p className="text-[16px] max-w-3xl -mt-2 mb-4">
          Централният бюджет събира <b>{bn(B.revenue.total)}</b>, почти половината от ДДС. Харчи сам <b>{bn(B.expenditure.total)}</b> (министерства, съдебна власт, лихви) и прехвърля <b>{bn(B.transfers.totalEur)}</b> на НОИ, общините и Здравната каса. Разликата от <b>{bn(deficit)}</b> се покрива с нов дълг.
        </p>
        <div className="ring-1 ring-rule rounded-sm p-4 bg-white"><MoneyFlow nodes={nodes} links={links} /></div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2 mb-14">
        <div>
          <SectionTitle>За какво се харчи</SectionTitle>
          <Bars items={econ} />
          <p className="text-sm text-muted mt-3">Разходите на министерствата и органите по вид. Пенсиите са в бюджета на НОИ, затова тук са като трансфер (по-горе).</p>
        </div>
        <div>
          <SectionTitle>Кой колко получава</SectionTitle>
          <Bars items={B.ministries.slice(0, 14).map((m) => ({ label: m.name, value: m.planned, prev: B.prev?.[PREV_Y]?.ministries[m.name] ?? null }))} color="#3d5a80" />
          <p className="text-sm text-muted mt-3">Под всеки ред: колко е било в бюджета за {PREV_Y} г. и промяната. Зелено = повече пари, червено = по-малко, черно = почти без промяна. Сравнението е закон срещу закон, без инфлацията (около 3–4% годишно), така че ръст под инфлацията реално е намаление.</p>
        </div>
      </section>

      <section className="mb-14">
        <SectionTitle>Ред по ред: приходите и разходите през годините</SectionTitle>
        <p className="text-[15px] text-muted -mt-3 mb-4 max-w-3xl">Сумите по закона за държавния бюджет за всяка година, в евро. Последната колона е промяната спрямо миналата година. Големият скок при ДДС и осигуровките идва най-вече от по-високите заплати и цени, а не задължително от по-високи ставки.</p>
        {(["revenue", "expenditure"] as const).map((kind) => (
          <div key={kind} className="overflow-x-auto mb-8">
            <h3 className="font-semibold text-lg mb-2">{kind === "revenue" ? "Приходи" : "Разходи"}</h3>
            <table className="w-full text-[14px] num">
              <thead><tr className="border-b border-rule text-left"><th className="py-1.5 pr-3">Ред</th>{PY.map((y) => <th key={y} className="px-2 text-right">{y}</th>)}<th className="px-2 text-right bg-surface">{B.year}</th><th className="px-2 text-right">Промяна</th></tr></thead>
              <tbody>{B[kind].lines.filter((l) => l.code.split(".").length <= 2 && (l.eur ?? 0) > 5e7).map((l) => {
                const p = prevByCode(PREV_Y, kind, l.code);
                const d = p ? Math.round((((l.eur ?? 0) - p) / Math.abs(p)) * 1000) / 10 || 0 : null;
                return (
                  <tr key={l.code} className={`border-b border-rule ${l.code.includes(".") ? "" : "font-semibold"}`}>
                    <td className={`py-1.5 pr-3 ${l.code.includes(".") ? "pl-4" : ""}`}>{l.label}</td>
                    {PY.map((y) => { const v = prevByCode(y, kind, l.code); return <td key={y} className="px-2 text-right text-muted">{v != null ? mn(v) : "–"}</td>; })}
                    <td className="px-2 text-right bg-surface">{mn(l.eur ?? 0)}</td>
                    <td className={`px-2 text-right ${d == null ? "" : Math.abs(d) < 1 ? "" : d > 0 ? "text-green" : "text-red"}`}>{d == null ? "–" : `${d > 0 ? "+" : ""}${d.toLocaleString("bg-BG", { maximumFractionDigits: 1 })}%`}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ))}
        <p className="text-xs text-muted">{B.source}. Редовете се сравняват по код в закона; когато класификацията се промени, старата година показва „–“.</p>
      </section>

      {ex.throughMonth ? <section className="mb-14">
        <SectionTitle>Как се изпълнява досега</SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ["Приходи", ex.revenue, B.revenue.total],
            ["Разходи (с трансферите)", ex.expenditure, B.expenditure.total + B.transfers.totalEur],
          ].map(([l, e, plan]) => {
            const x = e as typeof ex.revenue, p = plan as number;
            return (
              <div key={l as string} className="ring-1 ring-rule rounded-sm p-4">
                <p className="font-semibold">{l as string}, януари–{MONTHS[ex.throughMonth ?? 0]}</p>
                <p className="display num text-[2.4rem] leading-none mt-2">{bn(x.ytdEur)}</p>
                <p className="text-[15px] mt-2">При обичайния ритъм това значи около <b>{bn(x.annualisedEur, 1)}</b> за цялата година (между {bn(x.lowEur, 1)} и {bn(x.highEur, 1)}).{l === "Приходи" && <> Планът е {bn(p, 1)}: {x.annualisedEur < p ? <span className="text-red font-semibold">очаква се недостиг от около {bn(p - x.annualisedEur, 1)}</span> : "приходите вървят по план"}.</>}</p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted mt-2">Оценката за цялата година е по дела, който първите {ex.throughMonth} месеца обичайно имат в годината ({B.year - 4}–{B.year - 1}). {B.source}.</p>
      </section> : <p className="text-[15px] bg-surface rounded-sm p-4 mb-14 max-w-3xl">Отчетите за изпълнението на бюджета за {B.year} г. ще се появят тук след първия месечен отчет на Министерството на финансите.</p>}

      <section className="mb-14">
        <SectionTitle>Кой гласува бюджета</SectionTitle>
        {is2026 ? (<>
        <div className="grid gap-4 lg:grid-cols-2">
          <VoteCard id="2026-07-15-13" label="Първо четене, 15 юли 2026 г." />
          <VoteCard id="2026-07-24-14" label="Второ четене, член 1 (приходите и разходите), 24 юли 2026 г." />
        </div>
        <p className="text-[15px] mt-3 max-w-3xl">На първо четене бюджетът мина с гласовете на „Прогресивна България“ и ДПС. На второ четене основният член мина само с гласовете на „Прогресивна България“, а ДПС гласува против. Проектът на съдебната власт, внесен отделно от ВСС, беше отхвърлен без нито един глас „за“. <Link href={`/parlament/zakon/${LAW_SLUG}`}>Всички гласувания по бюджета</Link>.</p>
        </>) : <p className="text-[15px] max-w-3xl">Гласуванията по бюджета за {B.year} г. са в <Link href={`/parlament/zakon/${LAW_SLUG}`}>страницата на закона</Link> и в <Link href="/parlament">парламента</Link>.</p>}
      </section>

      {law && (
        <section className="mb-14 max-w-4xl">
          <SectionTitle>Защо, критиките и какво се очаква</SectionTitle>
          <p className="text-[17px]">{law.summary}</p>
          <LawAnalysis law={law} />
        </section>
      )}
    </Page>
  );
}
