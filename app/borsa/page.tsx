import Link from "next/link";
import { Page, SectionTitle, Title } from "@/components/ui";
import { bseFinIndex, bseLastPrices, bseLinks, bseList, bseToday } from "@/lib/bse";
import { BseMarket } from "@/components/BseMarket";
import { fmt } from "@/lib/stats";

export const metadata = { title: "Дружествата на фондовата борса" };

const mn = (v: number) => (v >= 1e6 ? `${fmt(v / 1e6, 1)} млн. €` : v >= 1e4 ? `${fmt(v / 1e3, 0)} хил. €` : `${fmt(v, 0)} €`);
const ORDER = ["Premium", "Standard", "акции", "специална инвестиционна цел", "beam"];
const rank = (s: string) => { const i = ORDER.findIndex((o) => s.includes(o)); return i < 0 ? 99 : i; };

function Chg({ r }: { r: { close: number; chg: number | null; turnover: number } }) {
  return (
    <span className="num text-right text-sm">
      {fmt(r.close, 3)} €
      <span className={`block text-xs ${r.chg == null ? "text-muted" : r.chg >= 0 ? "text-[#2f7d57]" : "text-red"}`}>{r.chg == null ? "първа сделка" : `${r.chg >= 0 ? "+" : "−"}${fmt(Math.abs(r.chg * 100), 1)}%`} · {mn(r.turnover)}</span>
    </span>
  );
}

export default async function Borsa({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const sort = (await searchParams).sort ?? "cap";
  const [L, links, T, FI, LP] = await Promise.all([bseList(), bseLinks(), bseToday(), bseFinIndex(), bseLastPrices()]);
  const last = new Map(T?.rows.map((r) => [r.ticker, r]) ?? []);
  const bgDay = (d: string | null) => (d ? d.split("-").reverse().join(".") : "");
  if (!L) return <Page><Title>Дружествата на фондовата борса</Title><p>Данните се събират.</p></Page>;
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
          <Link href={`/borsa/${c.ticker}`} className="font-semibold">{c.name}</Link>
          <span className="block text-xs text-muted">{c.ticker} · {c.isin}{c.eik ? ` · ЕИК ${c.eik}` : ""}{l?.tr?.town ? ` · ${l.tr.town}` : ""}{c.liquidation ? " · в ликвидация/несъстоятелност" : ""}</span>
          {(l?.state || l?.proc) && <span className="block text-xs mt-0.5">{l.state && <span className="bg-[#fbecc4] rounded-full px-2 py-0.5 mr-2">държавно/общинско участие</span>}{l.proc && <span>поръчки: <b className="num">{mn(l.proc.value)}</b> по {l.proc.contracts} договора</span>}</span>}
        </span>
        {last.get(c.ticker) ? <Chg r={last.get(c.ticker)!} /> : <span className="num text-right text-sm">{c.shares ? <>{fmt(c.shares, 0)}<span className="block text-xs text-muted">акции</span></> : "–"}</span>}
      </li>
    );
  };
  return (
    <Page>
      <Title lead="Индексите и пазарът като цяло, и всички български дружества с акции на Българската фондова борса: колко акции имат, дали печелят обществени поръчки и дали държавата или общините имат дял в тях.">
        Дружествата на фондовата борса
      </Title>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-10">
        {[
          { l: "Емисии акции", v: fmt(C.length, 0), s: `${L.issuers} дружества с ЕИК` },
          { l: "Печелят поръчки", v: fmt(new Set(withProc.map((c) => c.eik)).size, 0), s: `общо ${mn(procTotal)}` },
          { l: "С държавно или общинско участие", v: fmt(new Set(state.map((c) => c.eik)).size, 0), s: "по регистъра на АППК" },
          T?.day ? { l: `Търгувани на ${bgDay(T.day)}`, v: fmt(T.rows.length, 0), s: `оборот ${mn(T.rows.reduce((a, r) => a + r.turnover, 0))}, ${fmt(T.rows.reduce((a, r) => a + r.trades, 0), 0)} сделки` } : { l: "Цени по акции", v: "скоро", s: "първото изтегляне тече" },
        ].map((k) => (
          <div key={k.l} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{k.l}</p><p className="display text-[2.2rem] leading-none mt-1">{k.v}</p><p className="text-xs text-muted mt-1">{k.s}</p></div>
        ))}
      </div>

      <BseMarket />

      {T?.day && T.rows.length > 0 && (
        <section id="targoviya" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
          <SectionTitle>Търговията на {bgDay(T.day)}</SectionTitle>
          <p className="text-[15px] -mt-2 mb-4 max-w-3xl">Цената е от последната сделка за деня. Изменението е спрямо последната сделка в предишен ден, в който акцията е търгувана. Много български акции се търгуват рядко и с малки суми, така че голям процент при оборот от няколкостотин евро не казва много.</p>
          <div className="grid gap-8 lg:grid-cols-3 grid-cols-[minmax(0,1fr)]">
            {[
              { t: "С най-голям оборот", rows: T.rows.slice(0, 10) },
              { t: "Поскъпнали най-много", rows: T.rows.filter((r) => (r.chg ?? 0) > 0 && r.turnover >= 1000).sort((a, b) => b.chg! - a.chg!).slice(0, 10) },
              { t: "Поевтинели най-много", rows: T.rows.filter((r) => (r.chg ?? 0) < 0 && r.turnover >= 1000).sort((a, b) => a.chg! - b.chg!).slice(0, 10) },
            ].map((g) => (
              <div key={g.t} className="min-w-0">
                <h3 className="font-semibold mb-1">{g.t}</h3>
                {g.rows.length ? <ul className="divide-y divide-rule border-y border-rule text-[15px]">{g.rows.map((r) => (
                  <li key={r.ticker} className="py-1.5 grid grid-cols-[1fr_auto] gap-x-3">
                    <span className="min-w-0"><Link href={`/borsa/${r.ticker}`} className="font-semibold">{r.ticker}</Link><span className="block text-xs text-muted truncate">{r.name}</span></span>
                    <Chg r={r} />
                  </li>
                ))}</ul> : <p className="text-sm text-muted">Няма такива с оборот над 1000 €.</p>}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted mt-3">Източник: {T.source}. Данни от {bgDay(T.from)}, когато започва безплатният архив на борсата.</p>
        </section>
      )}

      {(() => {
        const rows = C.filter((c) => !c.liquidation && LP.has(c.isin) && c.shares && /акции|Premium|Standard|beam|специална/i.test(c.segment)).map((c) => {
          const p = LP.get(c.isin)!, f = c.eik ? FI[c.eik] : undefined, cap = p.close * c.shares!;
          return { c, p, f, cap, pe: f?.netIncome && f.netIncome > 0 ? cap / f.netIncome : null, pb: f?.equity && f.equity > 0 ? cap / f.equity : null, roe: f?.netIncome != null && f.equity ? f.netIncome / f.equity : null, dy: f?.dividends ? Math.abs(f.dividends) / cap : null };
        }).map((r) => ({ ...r, ch: r.p.prev ? r.p.close / r.p.prev - 1 : null }));
        // Подреждане по колона (?sort=…); липсващите стойности отиват най-долу. P/E и P/B — от най-ниското.
        const asc = sort === "pe" || sort === "pb";
        const key = (r: (typeof rows)[number]) => (sort === "pe" ? r.pe : sort === "pb" ? r.pb : sort === "roe" ? r.roe : sort === "dy" ? r.dy : sort === "ch" ? r.ch : r.cap);
        rows.sort((a, b) => { const x = key(a), y = key(b); if (x == null) return y == null ? 0 : 1; if (y == null) return -1; return asc ? x - y : y - x; });
        const H = ({ k, children }: { k: string; children: React.ReactNode }) => <a href={`/borsa?sort=${k}#akcii`} className={`no-underline ${sort === k ? "font-semibold text-ink" : ""}`}>{children}{sort === k ? (asc ? " ↑" : " ↓") : ""}</a>;
        if (!rows.length) return null;
        const n = (v: number | null, d = 1) => (v == null ? "–" : fmt(v, d));
        const pc = (v: number | null) => (v == null ? "–" : `${fmt(v * 100, 1)}%`);
        return (
          <section id="akcii" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
            <SectionTitle>Всички акции: цена, капитализация и оценка</SectionTitle>
            <p className="text-[15px] -mt-2 mb-3 max-w-3xl">Натиснете заглавие на колона, за да подредите. По подразбиране — по пазарна капитализация (цена × брой акции). P/E, P/B и възвръщаемостта на капитала са от последния годишен отчет, когато го имаме ({Object.keys(FI).length} дружества засега). Цената е от последната сделка, до 15 мин. закъснение.</p>
            <div className="overflow-x-auto">
              <table data-nostack className="w-full text-[14px] border-collapse num min-w-[720px]">
                <thead><tr className="border-b border-rule text-left text-xs text-muted">
                  <th className="py-1 pr-2 font-normal">Код</th><th className="py-1 pr-2 font-normal">Дружество</th><th className="py-1 px-2 text-right font-normal">Цена, €</th><th className="py-1 px-2 text-right font-normal"><H k="ch">Промяна</H></th>
                  <th className="py-1 px-2 text-right font-normal"><H k="cap">Капитализация</H></th><th className="py-1 px-2 text-right font-normal"><H k="pe">P/E</H></th><th className="py-1 px-2 text-right font-normal"><H k="pb">P/B</H></th><th className="py-1 px-2 text-right font-normal"><H k="roe">ROE</H></th><th className="py-1 px-2 text-right font-normal"><H k="dy">Див. дох.</H></th>
                </tr></thead>
                <tbody>{rows.map(({ c, p, f, cap, pe, pb, roe, dy }) => {
                  const ch = p.prev ? p.close / p.prev - 1 : null;
                  return (
                    <tr key={c.isin} className="border-b border-rule">
                      <td className="py-1 pr-2"><Link href={`/borsa/${c.ticker}`} className="font-semibold">{c.ticker}</Link></td>
                      <td className="py-1 pr-2 font-sans max-w-[16rem] truncate">{c.name}</td>
                      <td className="py-1 px-2 text-right">{fmt(p.close, 3)}</td>
                      <td className={`py-1 px-2 text-right ${ch == null ? "" : ch >= 0 ? "text-[#2f7d57]" : "text-red"}`}>{ch == null ? "–" : `${ch >= 0 ? "+" : "−"}${fmt(Math.abs(ch) * 100, 1)}%`}</td>
                      <td className="py-1 px-2 text-right">{mn(cap)}</td>
                      <td className="py-1 px-2 text-right">{n(pe)}</td><td className="py-1 px-2 text-right">{n(pb, 2)}</td><td className="py-1 px-2 text-right">{pc(roe)}</td><td className="py-1 px-2 text-right">{pc(dy)}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            <p className="text-xs text-muted mt-1">Отчетите са от годишните отчети на дружествата в ESEF; „–“ значи, че още нямаме отчета. Не е инвестиционен съвет.</p>
          </section>
        );
      })()}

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
        <p className="mb-2"><b>По-дълга история на цените.</b> Безплатният архив на борсата пази около шест седмици сделки. Оттук нататък пазим всеки ден, така че графиките ще растат.</p>
        <p><b>Счетоводни отчети за всички дружества.</b> Засега ги вземаме от сайтовете на дружествата (ESEF). За останалите чакаме отговор от Комисията за финансов надзор (около 24.12.2026 г.). Европейската точка за достъп ESAP трябва да ги отвори за всички до юли 2027 г.</p>
      </section>
      <p className="text-xs text-muted">Източници: {L.source} (<a href={L.sourceUrl} target="_blank" rel="noreferrer">референтни данни</a>); ЕИК — {L.eikSource}; поръчки — ЦАИС ЕОП; участие на държавата — АППК. Обновено {L.updated}.</p>
    </Page>
  );
}
