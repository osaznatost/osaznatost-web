import Link from "next/link";
import { Suspense } from "react";
import { MultiLine } from "@/components/Charts";
import { Page, SectionTitle, Title } from "@/components/ui";
import { contractUrl, firmUrl, buyerUrl, fmtDate, fmtEur, rawQuery, type Contract } from "@/lib/procurement";
import { parse, toQuery } from "@/lib/search";
import { data } from "@/lib/data";
import { MPS, partyName } from "@/lib/parliament";
import { localPeople } from "@/lib/local";
import { LAWS } from "@/lib/laws";
import { lawIndex } from "@/lib/lawIndex";
import { oblastList, placeHref } from "@/lib/regions";

export const metadata = { title: "Търсене в обществените поръчки" };

/** Изпълнители по част от името: от готовия списък (нощна задача), иначе от базата. */
async function firmsByName(name: string): Promise<string[]> {
  const L = await data<[string, string, number][]>("proc/supplier-names.json");
  if (L) {
    const n = name.toLowerCase().replace(/["„“”']/g, "").trim();
    return L.filter((x) => x[1].toLowerCase().replace(/["„“”']/g, "").includes(n)).slice(0, 30).map((x) => x[0]);
  }
  return (await rawQuery<{ eik: string }>(`proc_supplier_stats?name=ilike.${encodeURIComponent(`*${name.replace(/[*,()]/g, " ")}*`)}&select=eik&limit=30`)).map((x) => x.eik);
}

/** Хора по име: депутати и местна власт. Всички думи от заявката трябва да са начало на дума от името. */
const lc = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/["„“”']/g, "");
async function peopleByName(q: string) {
  const ws = lc(q).split(/[\s,]+/).filter((w) => w.length >= 3 && /[а-я]/.test(w));
  if (!ws.length || ws.length > 4) return [];
  const hit = (name: string) => { const parts = lc(name).split(/[\s-]+/); return ws.every((w) => parts.some((p) => p.startsWith(w))); };
  const out: { href: string; name: string; what: string }[] = [];
  for (const m of MPS) if (hit(m.name)) out.push({ href: `/parlament/deputat/${m.id}`, name: m.name, what: `народен представител, ${partyName(m.party)}` });
  for (const [slug, [, name, role]] of Object.entries(await localPeople())) if (hit(name)) out.push({ href: `/lica/${slug}`, name, what: role.toLowerCase() });
  return out.slice(0, 20);
}
async function People({ q }: { q: string }) {
  const [people, eiks] = await Promise.all([peopleByName(q), q.length >= 3 ? firmsByName(q) : Promise.resolve([] as string[])]);
  const L = eiks.length ? await data<[string, string, number][]>("proc/supplier-names.json") : null;
  const firms = eiks.slice(0, 10).map((e) => ({ e, name: L?.find((x) => x[0] === e)?.[1] ?? e }));
  if (!people.length && !firms.length) return null;
  return (
    <section className="mb-8 max-w-3xl">
      {people.length > 0 && <><SectionTitle>Хора</SectionTitle><ul className="divide-y divide-rule border-y border-rule text-[15px] mb-6">{people.map((x) => <li key={x.href} className="py-2"><Link href={x.href}>{x.name}</Link> <span className="text-sm text-muted">— {x.what}</span></li>)}</ul></>}
      {firms.length > 0 && <><SectionTitle>Фирми с обществени поръчки</SectionTitle><ul className="divide-y divide-rule border-y border-rule text-[15px]">{firms.map((x) => <li key={x.e} className="py-2"><Link href={firmUrl(x.e)}>{x.name}</Link></li>)}</ul></>}
    </section>
  );
}

const EXAMPLES = ["асфалт Ботевград 2024", "колко е платила Варна за храна 2023-2025", "една оферта горива Софийска област", "„Пътстрой-92“", "без конкурс компютри под 50 000", "с. Трудовец ремонт", "училище покрив над 100 хил. Пловдив", "снегопочистване Смолян"];

/** Закони и места по име: търсачката в менюто обещава „фирма, закон, депутат, село“. */
async function LawsAndPlaces({ q }: { q: string }) {
  const STOP = new Set(["закон", "законът", "закона", "законопроект", "за", "на", "и", "в", "община", "област", "село", "град", "гр", "гр.", "с.", "с"]);
  const ws = lc(q).split(/[\s,]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  if (!ws.length || ws.length > 6) return null;
  const has = (name: string) => { const parts = lc(name).split(/[\s,„“"()-]+/); return ws.every((w) => parts.some((p) => p.startsWith(w))); };
  const laws = new Map<string, string>();
  for (const [slug, l] of Object.entries(LAWS)) if (has(l.name)) laws.set(slug, l.name);
  for (const r of await lawIndex()) if (!laws.has(r.slug) && has(r.name)) laws.set(r.slug, r.name);
  const places: { href: string; name: string; what: string }[] = [];
  const starts = (name: string) => { const parts = lc(name).split(/[\s-]+/); return ws.every((w) => parts.some((p) => p.startsWith(w))); };
  for (const o of oblastList()) {
    if (starts(o.name)) places.push({ href: placeHref.oblast(o.name), name: `Област ${o.name}`, what: `${o.municipalities.length} общини` });
    for (const m of o.municipalities) {
      if (starts(m.name)) places.push({ href: placeHref.muni(m.code), name: `Община ${m.name}`, what: `област ${o.name}` });
      for (const st of m.settlements) if (starts(String(st[1])) && lc(String(st[1])) !== lc(m.name)) places.push({ href: placeHref.settlement(m.code, String(st[0])), name: String(st[1]), what: `община ${m.name}, област ${o.name}` });
    }
  }
  const L = [...laws].slice(0, 10), P = places.slice(0, 12);
  if (!L.length && !P.length) return null;
  return (
    <section className="mb-8 max-w-3xl">
      {L.length > 0 && <><SectionTitle>Закони</SectionTitle><ul className="divide-y divide-rule border-y border-rule text-[15px] mb-6">{L.map(([slug, name]) => <li key={slug} className="py-2"><Link href={`/parlament/zakon/${slug}`}>{name}</Link></li>)}</ul></>}
      {P.length > 0 && <><SectionTitle>Места</SectionTitle><ul className="divide-y divide-rule border-y border-rule text-[15px] mb-6">{P.map((x) => <li key={x.href} className="py-2"><Link href={x.href}>{x.name}</Link> <span className="text-sm text-muted">— {x.what}</span></li>)}</ul>{places.length > P.length && <p className="text-sm text-muted -mt-4 mb-6">Още {places.length - P.length} места — уточнете името.</p>}</>}
    </section>
  );
}

async function Results({ sp }: { sp: Promise<{ q?: string }> }) {
  const q = ((await sp).q ?? "").trim().slice(0, 200);
  if (!q) return <Examples />;
  return <><LawsAndPlaces q={q} /><People q={q} /><Contracts q={q} /></>;
}

async function Contracts({ q }: { q: string }) {
  const p = parse(q);
  const firmEiks = p.firm ? await firmsByName(p.firm) : [];
  const nothing = !p.muni && !p.oblast && !p.topic && !p.words.length && !p.firm && !p.eik && !p.village;
  if (nothing) return <><p className="text-[15px] bg-surface rounded-sm p-4 mb-6">Не разпознахме община, тема, фирма или дума за търсене в „{q}“. Опитайте като в примерите.</p><Examples /></>;
  const rows = await rawQuery<Contract & { municipality: string | null; oblast: string | null }>(toQuery(p, firmEiks));
  const total = rows.reduce((s, c) => s + (c.contract_value_eur ?? 0), 0);
  const single = rows.filter((c) => c.offers_count === 1).length;
  const by = <K extends string>(key: (c: Contract) => [K, string][]) => {
    const m = new Map<K, { name: string; n: number; v: number }>();
    for (const c of rows) for (const [k, name] of key(c)) { const x = m.get(k) ?? { name, n: 0, v: 0 }; x.n++; x.v += (c.contract_value_eur ?? 0) / Math.max(1, key(c).length); m.set(k, x); }
    return [...m.entries()].sort((a, b) => b[1].v - a[1].v);
  };
  const sup = by((c) => c.supplier_eiks.map((e, i) => [e, c.supplier_names[i] ?? e] as [string, string]));
  const buy = by((c) => [[c.buyer_eik, c.buyer_name]]);
  const years = by((c) => (c.contract_date ? [[c.contract_date.slice(0, 4), c.contract_date.slice(0, 4)]] : []));
  return (
    <>
      <p className="text-[15px] mb-6"><b>Разбрахме:</b> {p.understood.join(" · ") || "–"}.{p.firm && !firmEiks.length ? " Не намерихме изпълнител с такова име; търсим само сред възложителите." : ""}</p>
      {!rows.length ? <p className="text-[15px] bg-surface rounded-sm p-4">Няма договори по тези условия в базата (основно 2022–2026 г.). Опитайте с по-малко думи или друга година.</p> : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 mb-10">
            {[["Договори", `${rows.length >= 1000 ? "над " : ""}${rows.length.toLocaleString("bg-BG")}`, rows.length >= 1000 ? "показваме първите 1000 по стойност" : "по разбраните условия"], ["Обща стойност", fmtEur(total), "по договорите, без анексите"],
              ["С една оферта", `${Math.round((single / rows.length) * 100)}%`, `${single} договора`], ["Най-голям изпълнител", sup[0] ? `${Math.round((sup[0][1].v / Math.max(1, total)) * 100)}%` : "–", sup[0]?.[1].name ?? ""]]
              .map(([l, v, n]) => <div key={l} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{l}</p><p className="display num text-[1.6rem] sm:text-[2rem] leading-none mt-1 break-words">{v}</p><p className="text-xs text-muted">{n}</p></div>)}
          </section>
          <section className="grid gap-8 lg:grid-cols-3 mb-10">
            <div><SectionTitle>Кой взима</SectionTitle><ul className="space-y-1 text-[15px]">{sup.slice(0, 10).map(([e, x]) => <li key={e} className="flex justify-between gap-2"><Link href={firmUrl(e)}>{x.name}</Link><span className="num whitespace-nowrap text-sm">{fmtEur(x.v)} · {x.n}</span></li>)}</ul></div>
            <div><SectionTitle>Кой плаща</SectionTitle><ul className="space-y-1 text-[15px]">{buy.slice(0, 10).map(([e, x]) => <li key={e} className="flex justify-between gap-2"><Link href={buyerUrl(e)}>{x.name}</Link><span className="num whitespace-nowrap text-sm">{fmtEur(x.v)} · {x.n}</span></li>)}</ul></div>
            <div><SectionTitle>По години</SectionTitle>{years.length > 1 ? <MultiLine data={years.map(([y, x]) => ({ series: "Стойност", x: Number(y), value: Math.round(x.v) }))} unit=" €" height={220} /> : <p className="text-[15px]">{years.map(([y, x]) => `${y}: ${fmtEur(x.v)}`).join("; ")}</p>}</div>
          </section>
          <SectionTitle>Договорите (най-големите първо)</SectionTitle>
          <ul className="divide-y divide-rule border-y border-rule text-[15px]">{rows.slice(0, 150).map((c) => (
            <li key={c.id} className="py-2 grid sm:grid-cols-[1fr_auto] gap-x-4">
              <span><Link href={contractUrl(c.id)}>{c.tender_name.replace(/^[„"]|[“"]$/g, "").slice(0, 200)}</Link>
                <span className="block text-sm text-muted">{fmtDate(c.contract_date)} · {c.buyer_name} → {c.supplier_names.join(", ")}{c.offers_count === 1 ? " · една оферта" : ""}{c.municipality ? ` · ${c.municipality}` : ""}</span></span>
              <span className="num font-semibold">{fmtEur(c.contract_value_eur)}</span>
            </li>
          ))}</ul>
        </>
      )}
    </>
  );
}

function Examples() {
  return (
    <section className="mb-10">
      <p className="text-[15px] mb-3">Пишете както бихте попитали човек. Разпознаваме община, село или област, година или период, тема (асфалт, храна, горива, ток, сгради…), сума („над 100 хил.“, „под 50 000“), сигнал („една оферта“, „без конкурс“, „европейски“) и фирма в кавички.</p>
      <ul className="flex flex-wrap gap-2">{EXAMPLES.map((e) => <li key={e}><Link href={`/tarsene?q=${encodeURIComponent(e)}`} className="block px-3 py-1.5 rounded-full bg-surface no-underline text-ink hover:ring-1 hover:ring-green text-[15px]">{e}</Link></li>)}</ul>
    </section>
  );
}

async function Box({ sp }: { sp: Promise<{ q?: string }> }) {
  const q = (await sp).q ?? "";
  return (
    <form action="/tarsene" className="flex gap-2 mb-6 max-w-3xl">
      <input name="q" defaultValue={q} placeholder="напр. колко е платил Ботевград за асфалт през 2024" className="flex-1 rounded-md ring-1 ring-rule px-4 py-3 text-[16px] bg-white focus:outline-none focus:ring-2 focus:ring-green" />
      <button className="bg-green text-white font-semibold px-5 rounded-md">Търси</button>
    </form>
  );
}

export default function Tarsene({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Page>
      <Title kicker="Търсене: хора, фирми, поръчки, закони, места" lead="Къде отиват парите, при кои фирми и колко. Без изкуствен интелект: заявката се разделя на думи, които стават филтри, и винаги виждате какво точно сме разбрали.">Търсене</Title>
      <Suspense fallback={null}><Box sp={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-muted">Търсене…</p>}><Results sp={searchParams} /></Suspense>
      <p className="text-xs text-muted mt-8">Данни: ЦАИС ЕОП (договори от 2022 г. насам; по-старите са непълни). Сумите са по договорите, без анексите. <Link href="/porachki/metodologiya">Как работи анализът</Link>.</p>
    </Page>
  );
}
