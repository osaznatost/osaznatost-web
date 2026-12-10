import Link from "next/link";
import { Page, SectionTitle, Title } from "@/components/ui";
import { bseLinks, bseList } from "@/lib/bse";
import { fmt } from "@/lib/stats";

export const metadata = { title: "Дружествата на фондовата борса" };

const mn = (v: number) => (v >= 1e6 ? `${fmt(v / 1e6, 1)} млн. €` : `${fmt(v / 1e3, 0)} хил. €`);
const ORDER = ["Premium", "Standard", "акции", "специална инвестиционна цел", "beam"];
const rank = (s: string) => { const i = ORDER.findIndex((o) => s.includes(o)); return i < 0 ? 99 : i; };

export default async function Borsa() {
  const [L, links] = await Promise.all([bseList(), bseLinks()]);
  if (!L) return <Page><Title back={{ href: "/ikonomika", label: "Икономика" }}>Дружествата на фондовата борса</Title><p>Данните се събират.</p></Page>;
  const C = L.companies;
  const withProc = C.filter((c) => c.eik && links[c.eik]?.proc).sort((a, b) => links[b.eik!].proc!.value - links[a.eik!].proc!.value);
  const state = C.filter((c) => c.eik && links[c.eik]?.state);
  const procTotal = [...new Set(withProc.map((c) => c.eik))].reduce((s, e) => s + (links[e!]?.proc?.value ?? 0), 0);
  const segs = [...new Set(C.map((c) => c.segment))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "bg"));
  const Row = ({ c }: { c: (typeof C)[number] }) => {
    const l = c.eik ? links[c.eik] : undefined;
    return (
      <li className="py-2 grid grid-cols-[1fr_auto] gap-x-4">
        <span>
          {c.eik ? <Link href={`/porachki/firma/${c.eik}`} className="font-semibold">{c.name}</Link> : <span className="font-semibold">{c.name}</span>}
          <span className="block text-xs text-muted">{c.ticker} · {c.isin}{c.eik ? ` · ЕИК ${c.eik}` : ""}{l?.tr?.town ? ` · ${l.tr.town}` : ""}{c.liquidation ? " · в ликвидация/несъстоятелност" : ""}</span>
          {(l?.state || l?.proc) && <span className="block text-xs mt-0.5">{l.state && <span className="bg-[#fbecc4] rounded-full px-2 py-0.5 mr-2">държавно/общинско участие</span>}{l.proc && <span>поръчки: <b className="num">{mn(l.proc.value)}</b> по {l.proc.contracts} договора</span>}</span>}
        </span>
        <span className="num text-right text-sm">{c.shares ? <>{fmt(c.shares, 0)}<span className="block text-xs text-muted">акции</span></> : "–"}</span>
      </li>
    );
  };
  return (
    <Page>
      <Title back={{ href: "/ikonomika", label: "Икономика" }} lead="Всички български дружества с акции на Българската фондова борса: кои са, колко акции имат, дали печелят обществени поръчки и дали държавата или общините имат дял в тях.">
        Дружествата на фондовата борса
      </Title>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-10">
        {[
          { l: "Емисии акции", v: fmt(C.length, 0), s: `${L.issuers} дружества с ЕИК` },
          { l: "Печелят поръчки", v: fmt(new Set(withProc.map((c) => c.eik)).size, 0), s: `общо ${mn(procTotal)}` },
          { l: "С държавно или общинско участие", v: fmt(new Set(state.map((c) => c.eik)).size, 0), s: "по регистъра на АППК" },
          { l: "Цени", v: "скоро", s: "чакаме условията на БФБ" },
        ].map((k) => (
          <div key={k.l} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{k.l}</p><p className="display text-[2.2rem] leading-none mt-1">{k.v}</p><p className="text-xs text-muted mt-1">{k.s}</p></div>
        ))}
      </div>

      <section id="porachki" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
        <SectionTitle>Борсови дружества, които печелят обществени поръчки</SectionTitle>
        <p className="text-[15px] -mt-2 mb-4 max-w-3xl">Сумата е стойността на договорите в Централизираната система за поръчки, в които дружеството е изпълнител. При рамковите договори тя е горната граница, а не реално платеното, затова е по-висока от приходите. Голямата сума не е нарушение. Тя показва колко зависи бизнесът му от държавни и общински пари.</p>
        <ul className="divide-y divide-rule border-y border-rule text-[15px]">{withProc.slice(0, 30).map((c) => <Row key={c.isin} c={c} />)}</ul>
      </section>

      {segs.map((s) => {
        const list = C.filter((c) => c.segment === s);
        return (
          <section key={s} className="mb-10">
            <SectionTitle>{s} ({list.length})</SectionTitle>
            <ul className="divide-y divide-rule border-y border-rule text-[15px]">{list.map((c) => <Row key={c.isin} c={c} />)}</ul>
          </section>
        );
      })}

      <section className="mb-10 max-w-3xl text-sm">
        <SectionTitle>Какво още идва</SectionTitle>
        <p className="mb-2"><b>Цени и обеми със закъснение.</b> Данните за сделките са за абонати на БФБ. Писахме на борсата на 10.12.2026 г. и ще ги добавим според условията ѝ.</p>
        <p><b>Счетоводни баланси.</b> Публичните дружества подават годишните си отчети към Комисията за финансов надзор в машинночетим формат (ESEF). Работим по достъп до тях. Европейската точка за достъп ESAP трябва да ги отвори за всички до юли 2027 г.</p>
      </section>
      <p className="text-xs text-muted">Източници: {L.source} (<a href={L.sourceUrl} target="_blank" rel="noreferrer">референтни данни</a>); ЕИК — {L.eikSource}; поръчки — ЦАИС ЕОП; участие на държавата — АППК. Обновено {L.updated}.</p>
    </Page>
  );
}
