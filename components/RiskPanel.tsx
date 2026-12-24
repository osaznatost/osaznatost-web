import { unstable_rethrow } from "next/navigation";
import { napDebtsMany } from "@/lib/napDebtors";
import { concessionsOfMuni } from "@/lib/concessions";
import { programBg, sanctionsMany } from "@/lib/sanctionLists";
import { sharedAddress } from "@/lib/tr";
import { firmRe, firmText, firmsOf, propertyDeals, type TrLinks } from "@/lib/propertyDeals";
import Link from "next/link";
import { connection } from "next/server";
import { auditsOfMuni } from "@/lib/audits";
import { kzkOfMuni } from "@/lib/kzk";
import { adfiBad, adfiFindings, adfiOfMuni } from "@/lib/adfi";
import { localData, localIndex, normFirm, personHref } from "@/lib/local";
import {
  PROC_READY, type PlaceFilter, biggestAnnexes, contractRef, contractUrl, firmUrl, fmtEur, muniContractsLite, supplierTotal, placeSuppliersAll, politicalLinks, singleOfferBig,
} from "@/lib/procurement";
import { casesFor, sanctionsFor } from "@/lib/sanctions";
import { data } from "@/lib/data";
import { foundedDate, sharedPeople, trHitsMany, trMany, trPeople } from "@/lib/tr";
import { MPS, partyName } from "@/lib/parliament";

type TrHit = { s: string; k: "own" | "partner"; how?: string; now?: boolean; partner?: string; via?: string[]; roles?: string[] };
const tc = (s: string) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// Червеното каре „Сигнали за риск“ в началото на страницата на област, община и населено място.
// Само правила върху публични данни; всеки сигнал е повод за въпрос, не доказателство. Всяко число води към източника.

type Sig = { level: "high" | "mid"; title: string; body: React.ReactNode; href?: string };

const since = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 3); return d.toISOString().slice(0, 10); };

export async function RiskPanel(props: { codes: string[]; f: PlaceFilter; scope: string }) {
  // Грешка в сигналите не бива да спира цялата страница.
  try { return await RiskPanelInner(props); } catch (e) {
    unstable_rethrow(e); // вътрешните сигнали на Next (динамична страница и т.н.) не са грешки
    console.error("RiskPanel", e);
    return <section className="ring-2 ring-red rounded-sm bg-white p-4 mb-12 text-[15px]"><p className="text-sm font-semibold text-red">Сигнали за риск · {props.scope}</p><p>Проверката не успя да се зареди. Опитайте след малко.</p><span hidden data-osz-partial="1" /></section>;
  }
}

async function RiskPanelInner({ codes, f, scope }: { codes: string[]; f: PlaceFilter; scope: string }) {
  await connection();
  // Ако някоя проверка не отговори навреме, отбелязваме страницата като непълна: тогава не се пази в кеша.
  const part = { v: false, why: [] as string[] };
  const within = <T,>(p: Promise<T>, fallback: T, ms = 8000, tag = "?") => Promise.race([p, new Promise<T>((r) => setTimeout(() => { part.v = true; part.why.push(tag); r(fallback); }, ms))]);
  const sigs: Sig[] = [];
  const IX = await localIndex();
  const one = codes.length === 1;
  // за област: само хората (малки файлове), без решенията — иначе паметта на сървъра не стига
  const locals = (await Promise.all(codes.map((c) => (one ? localData(c) : data<Awaited<ReturnType<typeof localData>>>(`local/officials/${c}.json`))))).filter((x): x is NonNullable<typeof x> => !!x);

  // 1. Санкции, обвинения и присъди на хора от местната власт
  for (const L of locals) for (const o of L.officials) {
    const s = sanctionsFor(o.name), cs = casesFor(o.name);
    if (s || cs.length) sigs.push({ level: "high", title: `${o.name} (${o.roleRaw.toLowerCase()}${one ? "" : `, ${L.name ?? ""}`}): ${s ? "санкции за корупция" : cs[0].levelLabel.toLowerCase()}`, body: <><Link href={personHref(o.slug)}>Профил</Link> · {s ? s.allegation : cs[0].what}</> });
  }

  if (PROC_READY) {
    const [sup, single, annexes] = await within(Promise.all([
      one ? placeSuppliersAll(codes[0]).catch(() => { part.v = true; part.why.push("err"); return []; }) : Promise.resolve([] as Awaited<ReturnType<typeof placeSuppliersAll>>),
      singleOfferBig(since(), f).catch(() => { part.v = true; part.why.push("err"); return []; }),
      biggestAnnexes(since(), f).catch(() => { part.v = true; part.why.push("err"); return []; }),
    ] as const), [[], [], []] as unknown as [Awaited<ReturnType<typeof placeSuppliersAll>>, Awaited<ReturnType<typeof singleOfferBig>>, Awaited<ReturnType<typeof biggestAnnexes>>], 12000, "proc");
    // 2–3. Свързани лица по Търговския регистър (с историята): фирми на длъжностните лица и на техните
    // настоящи и бивши съдружници, които печелят поръчки тук; плюс декларациите и връзките с депутати.
    const sups = one ? sup : (await Promise.all(codes.map((c) => placeSuppliersAll(c).catch(() => { part.v = true; part.why.push("err"); return []; })))).flat();
    if (sups.length) {
      const [TRP, TRH] = await Promise.all([trPeople(), trHitsMany(sups.map((x) => x.eik))]);
      const TR = { people: TRP, byEik: Object.fromEntries(TRH) as Record<string, TrHit[]> };
      const local = new Map<string, { name: string; role: string; code: string; own: React.ReactNode[]; partner: React.ReactNode[]; total: number }>();
      const other = new Map<string, { who: string; items: React.ReactNode[] }>();
      const seen = new Set<string>();
      for (const sp of sups) {
        if (seen.has(sp.eik)) continue; seen.add(sp.eik);
        for (const h of TR.byEik[sp.eik.slice(0, 9)] ?? []) {
          const [pc, pn, pr] = TR.people[h.s] ?? ["", h.s, ""];
          const firm = <Link href={firmUrl(sp.eik)}>{sp.name}</Link>;
          if (codes.includes(pc)) {
            const x = local.get(h.s) ?? { name: pn, role: pr, code: pc, own: [], partner: [], total: 0 };
            if (h.k === "own") x.own.push(<li key={`o${sp.eik}`}>{firm}: {sp.contracts} договора за {fmtEur(sp.total_eur)} · <b>{h.now ? "негова/нейна фирма" : "бивша негова/нейна фирма"}</b> ({h.how})</li>);
            else x.partner.push(<li key={`p${sp.eik}`}>{firm}: {sp.contracts} договора за {fmtEur(sp.total_eur)} · фирма на <b>{tc(h.partner ?? "")}</b>{h.roles?.length ? ` (${h.roles.join(", ")})` : ""}, бивш или настоящ съдружник/управител заедно с {pn.split(" ")[0]}{h.via?.length ? ` в ${h.via.join(", ")}` : ""}</li>);
            x.total += sp.total_eur ?? 0;
            local.set(h.s, x);
          } else {
            const mp = pc === "MP" ? MPS.find((m) => `mp-${m.id}` === h.s) : null; // „GOV“: министри и заместник-министри
            const who = `${pn} (${mp ? `депутат, ${partyName(mp.party)}` : pc === "GOV" ? pr.toLowerCase() : `${pr.toLowerCase()}, ${IX.munis[pc]?.name ?? pc}`})`;
            const y = other.get(h.s) ?? { who, items: [] };
            y.items.push(<li key={sp.eik}>{firm} ({fmtEur(sp.total_eur)}) – {h.k === "own" ? (h.now ? "негова/нейна фирма" : "бивша негова/нейна фирма") : `фирма на съдружника му/ѝ ${tc(h.partner ?? "")}`}</li>);
            other.set(h.s, y);
          }
        }
      }
      for (const [slug, x] of local) sigs.push({
        href: personHref(slug),
        level: x.own.length || x.total >= 50000 ? "high" : "mid",
        title: `${x.name} (${x.role.toLowerCase()}${one ? "" : `, ${IX.munis[x.code]?.name ?? ""}`}): ${x.own.length + x.partner.length} свързани фирми печелят поръчки тук за ${fmtEur(x.total)}`,
        body: <><ul className="mt-1 space-y-0.5">{[...x.own, ...x.partner].slice(0, 8)}</ul><p className="text-sm mt-1"><Link href={personHref(slug)}>Всички връзки и схемата</Link> · по Търговския регистър, с историята; по три имена, без ЕГН</p></>,
      });
      // декларирани дялове, които не са хванати от регистъра (съвпадение по име)
      const byNorm = new Map(sups.map((x) => [normFirm(x.name), x]));
      for (const L of locals) for (const o of L.officials) for (const st of o.decl?.stakes ?? []) {
        const x = byNorm.get(normFirm(st.company));
        if (x && !(TR.byEik[x.eik.slice(0, 9)] ?? []).some((h) => h.s === o.slug)) sigs.push({ level: "high", title: `${o.name} (${o.roleRaw.toLowerCase()}) е декларирал дял във фирма, която печели поръчки тук`, body: <><Link href={firmUrl(x.eik)}>{x.name}</Link>: {x.contracts} договора за {fmtEur(x.total_eur)}. <Link href={personHref(o.slug)}>Профил</Link></> });
      }
      const others = [...other.values()];
      const nay = [...seen].map((e) => ({ s: sups.find((x) => x.eik === e)!, l: politicalLinks(e) })).filter((x) => x.l.length);
      if (others.length || nay.length) sigs.push({ level: "mid", title: `Изпълнители на поръчки тук, свързани с депутати и други политици (${others.length + nay.length})`, body: (
        <ul className="mt-1 space-y-1">
          {others.slice(0, 8).map((o) => <li key={o.who}><b>{o.who}</b><ul className="ml-4">{o.items.slice(0, 4)}</ul></li>)}
          {nay.slice(0, 6).map(({ s, l }) => <li key={s.eik}><Link href={firmUrl(s.eik)}>{s.name}</Link> ({fmtEur(s.total_eur)}) – {l.slice(0, 2).map((x) => `${x.who}${x.party ? `, ${x.party}` : x.position ? `, ${x.position}` : ""}`).join("; ")}</li>)}
        </ul>
      ) });
    }
    // Нови фирми, зависимост от един възложител, концентрация и фирми с общи хора (симулирана конкуренция).
    if (one && sups.length) {
      const top = [...sups].sort((a, b) => (b.total_eur ?? 0) - (a.total_eur ?? 0)).slice(0, 20);
      const T = sups.reduce((a, x) => a + (x.total_eur ?? 0), 0);
      const lead = top[0];
      if (lead && T >= 1e6 && (lead.total_eur ?? 0) / T >= 0.2) sigs.push({ level: (lead.total_eur ?? 0) / T >= 0.35 ? "high" : "mid", title: `Една фирма взима ${Math.round((100 * (lead.total_eur ?? 0)) / T)}% от парите по поръчките тук`, body: <><Link href={firmUrl(lead.eik)}>{lead.name}</Link>: {lead.contracts} договора за {fmtEur(lead.total_eur)} от общо {fmtEur(T)}. Силната концентрация при един изпълнител е рисков фактор по методиката на ЕК.</> });
      // всичко с краен срок: ако базата е бавна, карето излиза без тези сигнали, а не спира страницата
      const [stats, tr, mc, shared] = await Promise.all([
        within(Promise.all(top.slice(0, 12).map((x) => supplierTotal(x.eik).catch(() => null))), [] as (Awaited<ReturnType<typeof supplierTotal>> | null)[], 8000, "stats"),
        within(trMany(top.map((x) => x.eik)), new Map(), 8000, "tr"),
        within(muniContractsLite(codes[0], since()).catch(() => { part.v = true; part.why.push("mc!"); return []; }), [], 8000, "mc"),
        within(sharedPeople(top.map((x) => x.eik)).catch(() => { part.v = true; part.why.push("sh!"); return []; }), [], 8000, "shared"),
      ]);
      const dep = top.slice(0, 12).map((x, i) => ({ x, st: stats[i] })).filter(({ x, st }) => st && (st.total_eur ?? 0) >= 100000 && (x.total_eur ?? 0) / (st.total_eur ?? 1) >= 0.8);
      if (dep.length) sigs.push({ level: "mid", title: `${dep.length} фирм${dep.length > 1 ? "и" : "а"} живе${dep.length > 1 ? "ят" : "е"} почти само от поръчките на тази община`, body: <ul className="mt-1 space-y-0.5">{dep.slice(0, 6).map(({ x, st }) => <li key={x.eik}><Link href={firmUrl(x.eik)}>{x.name}</Link> – {Math.round((100 * (x.total_eur ?? 0)) / (st!.total_eur ?? 1))}% от всичките ѝ поръчки ({fmtEur(x.total_eur)} от {fmtEur(st!.total_eur)})</li>)}</ul> });
      const young = new Map<string, { name: string; founded: string; first: string; v: number }>();
      for (const c of mc) for (const e of c.supplier_eiks) {
        const fd = foundedDate(tr.get(e.slice(0, 9)) ?? null);
        if (!fd || !c.contract_date || (c.contract_value_eur ?? 0) < 30000) continue;
        const gap = Date.parse(c.contract_date) - Date.parse(fd);
        if (gap >= 0 && gap < 365 * 864e5) { const y = young.get(e) ?? { name: c.supplier_names[c.supplier_eiks.indexOf(e)] ?? e, founded: fd, first: c.contract_date, v: 0 }; y.v += c.contract_value_eur ?? 0; if (c.contract_date < y.first) y.first = c.contract_date; young.set(e, y); }
      }
      if (young.size) sigs.push({ level: [...young.values()].some((y) => y.v >= 200000) ? "high" : "mid", title: `${young.size} нов${young.size > 1 ? "и фирми" : "а фирма"}: договор до година след създаването`, body: <ul className="mt-1 space-y-0.5">{[...young.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 6).map(([e, y]) => <li key={e}><Link href={firmUrl(e)}>{y.name}</Link> – създадена {y.founded.endsWith("-01-01") ? y.founded.slice(0, 4) : y.founded.split("-").reverse().join(".")}, първи договор тук {y.first.split("-").reverse().join(".")}, общо {fmtEur(y.v)}</li>)}</ul> });
      // Фирми-изпълнители тук с един и същ адрес на управление (по Търговския регистър)
      const sameAddr = await within(sharedAddress(top.map((x) => x.eik)), [] as Awaited<ReturnType<typeof sharedAddress>>, 6000, "addr");
      if (sameAddr.length) sigs.push({ level: "mid", title: `${sameAddr.length} адрес${sameAddr.length > 1 ? "а" : ""}, на ко${sameAddr.length > 1 ? "ито" : "йто"} са регистрирани по няколко фирми, печелещи поръчки тук`, body: <><ul className="mt-1 space-y-0.5">{sameAddr.slice(0, 5).map((a) => <li key={a.address}>{a.firms.map((e, i) => <span key={e}>{i ? ", " : ""}<Link href={firmUrl(e)}>{top.find((t) => t.eik.slice(0, 9) === e)?.name ?? e}</Link></span>)} · <span className="text-muted">{a.address.slice(0, 90)}</span></li>)}</ul><p className="text-sm text-muted mt-1">Общ адрес не е нарушение (счетоводни кантори, бизнес сгради), но при фирми, които се състезават за едни и същи поръчки, е повод да се провери дали конкуренцията е истинска.</p></> });
      // Фирми с неплатени данъци и осигуровки (публичният списък на НАП), които печелят поръчки тук
      const sanc = await within(sanctionsMany(top.map((x) => x.eik)), new Map(), 4000, "sanc");
      if (sanc.size) sigs.push({ href: sanc.size === 1 ? firmUrl([...sanc.keys()][0]) : undefined, level: "high", title: `${sanc.size} изпълнител${sanc.size > 1 ? "и са" : " е"} в санкционен списък`, body: <ul className="mt-1 space-y-0.5">{[...sanc.entries()].map(([e, x]) => <li key={e}><Link href={firmUrl(e)}>{top.find((t) => t.eik === e)?.name ?? x.name}</Link>: {[...new Set(x.programs.map(programBg))].join("; ")}</li>)}</ul> });
      const debts = await within(napDebtsMany(top.map((x) => x.eik)), new Map(), 6000, "nap");
      if (debts.size) sigs.push({ level: [...debts.values()].some((d) => d.eur >= 50000) ? "high" : "mid", title: `${debts.size} изпълнител${debts.size > 1 ? "и са длъжници" : " е длъжник"} към държавата (списъкът на НАП)`, body: <><ul className="mt-1 space-y-0.5">{[...debts.entries()].sort((a, b) => b[1].eur - a[1].eur).slice(0, 6).map(([e, d]) => <li key={e}><Link href={firmUrl(e)}>{top.find((t) => t.eik === e)?.name ?? d.name}</Link>: <span className="num">{Math.round(d.eur).toLocaleString("bg-BG")} €</span> неплатени данъци и осигуровки{d.since ? ` (в списъка от ${d.since.slice(0, 4)} г.)` : ""}</li>)}</ul><p className="text-sm text-muted mt-1">По ЗОП публичните задължения са основание за отстраняване от поръчка, освен ако са под 1% от оборота.</p></> });
      if (shared.length) sigs.push({ level: "mid", title: `${shared.length} души са управители или собственици в повече от една фирма, които печелят поръчки тук`, body: <><ul className="mt-1 space-y-0.5">{shared.slice(0, 6).map((x) => <li key={x.name}><b>{tc(x.name)}</b>: {x.firms.map((e) => top.find((t) => t.eik.slice(0, 9) === e)?.name ?? e).join(", ")}</li>)}</ul><p className="text-sm mt-1 text-muted">Ако тези фирми участват в едни и същи търгове, конкуренцията може да е привидна.</p></> });
    }

    // 4. Големи договори само с една оферта
    const big1 = single.filter((c) => (c.contract_value_eur ?? 0) >= 100000).slice(0, 5);
    if (big1.length) sigs.push({ level: big1.length >= 3 ? "high" : "mid", title: `${single.length >= 20 ? "20+" : single.length} договора с една-единствена оферта за последните 3 години`, body: <ul className="mt-1 space-y-0.5">{big1.map((c) => <li key={c.id}><Link href={contractUrl(c.id)}>{c.tender_name.slice(0, 110)}</Link> – {fmtEur(c.contract_value_eur)}, {c.supplier_names.join(", ")}</li>)}</ul> });
    // 5. Оскъпяване с анекси
    const up = annexes.filter((a) => a.last_value_eur && a.value_difference_eur && a.value_difference_eur / a.last_value_eur >= 0.1).slice(0, 5);
    if (up.length) sigs.push({ level: up.some((a) => a.value_difference_eur! / a.last_value_eur! >= 0.3) ? "high" : "mid", title: `${up.length} договора, оскъпени с анекс с над 10%`, body: <ul className="mt-1 space-y-0.5">{up.map((a) => <li key={a.id}><Link href={contractUrl(contractRef(a.buyer_eik, a.contract_number))}>{a.tender_name.slice(0, 110)}</Link> – +{fmtEur(a.value_difference_eur)} ({Math.round((100 * a.value_difference_eur!) / a.last_value_eur!)}%), {a.supplier_names.join(", ")}</li>)}</ul> });
  }

  // Бързо забогатяване: пари в банки и вземания минус задълженията растат много повече от декларирания доход.
  for (const L of locals) for (const o of L.officials) {
    const H = [...(o.history ?? [])].sort((a, b) => a.year - b.year);
    for (let i = 1; i < H.length; i++) {
      const w = (h: typeof H[number]) => h.bankEur + h.receivableEur - h.debtEur;
      const d = w(H[i]) - w(H[i - 1]), inc = H[i].income + H[i].incomeSpouse;
      if (d >= 50000 && d > 2 * Math.max(inc, 1)) { sigs.push({ level: d >= 150000 ? "high" : "mid", title: `${o.name} (${o.roleRaw.toLowerCase()}${one ? "" : `, ${L.name ?? ""}`}): имуществото расте повече от доходите`, body: <>За {H[i].fiscalYear ?? H[i].year - 1} г. парите в банки и вземанията минус задълженията растат с {fmtEur(d)}, а декларираният доход (със съпруг/а) е {fmtEur(inc)}. Може да има законно обяснение (наследство, продажба на имот). <Link href={personHref(o.slug)}>Декларациите</Link></> }); break; }
    }
  }

  // Гласувал(а) за решение, в което се споменава фирма, свързана с него/нея (по Търговския регистър).
  for (const L of locals) {
    const links = await data<Record<string, { name: string; firms: { eik: string; name: string; mine: { to?: string | null }[] }[]; co: { n: string; firms: { eik: string; name: string }[] }[] }>>(`tr-links/${L.code}.json`);
    if (!links || !L.resolutions?.length) continue;
    const key = (n: string) => { const w = n.toUpperCase().replace(/[^А-ЯЁA-Z\s-]/g, "").split(/\s+/).filter(Boolean); return `${w[0]} ${w.at(-1)}`; };
    const core = (f: string) => normFirm(f).replace(/^(ЕТ|СД|КД)\s+/, "");
    // Текстът на всяко решение се нормализира веднъж (беше за всеки човек × всяко решение — десетки секунди за голяма община)
    const voteCache = new Map<number, Map<string, string>>();
    const voteOf = (i: number, me: string) => { let m = voteCache.get(i); if (!m) { m = new Map(L.resolutions![i].votes.map(([n, v]) => [key(n), v] as [string, string])); voteCache.set(i, m); } return m.get(me); };
    const upCache = new Map<number, string>();
    const hayUp = (i: number) => { let h = upCache.get(i); if (h === undefined) { const r = L.resolutions![i]; h = firmText(`${r.title} ${r.text ?? ""}`); upCache.set(i, h); } return h; };
    for (const [slug, p] of Object.entries(links)) {
      const firms = [...p.firms.map((f) => ({ n: core(f.name), how: "негова/нейна фирма" })), ...p.co.flatMap((c) => c.firms.map((f) => ({ n: core(f.name), how: `фирма на съдружника му/ѝ ${tc(c.n)}` })))].filter((f) => f.n.replace(/\s/g, "").length >= 5 && (f.n.includes(" ") || f.n.length >= 8)); // кратко име от една дума („ПАЗАРИ“) често е друга фирма със същото име
      if (!firms.length) continue;
      const me = key(p.name);
      // Името трябва да е с правна форма или в кавички („ИМОТИ“ ЕООД, ЕТ „…“): иначе общи думи като „имоти“ дават лъжливи сигнали
      const res = firms.map((f) => ({ f, re: firmRe(f.n), w: f.n.split(" ").sort((a, b) => b.length - a.length)[0] ?? "" })).filter((x): x is { f: (typeof firms)[number]; re: RegExp; w: string } => !!x.re);
      for (let ri = 0; ri < L.resolutions.length; ri++) {
        const r = L.resolutions[ri];
        if (voteOf(ri, me) !== "for") continue;
        const u = hayUp(ri);
        const hit = res.find((x) => u.includes(x.w) && x.re.test(u))?.f; // бързата проверка с includes спестява повечето изрази
        if (hit) sigs.push({ level: "high", title: `${tc(p.name)} е гласувал(а) „за“ решение, в което се споменава свързана с него/нея фирма`, body: <>Решение № {r.number} от {r.date.split("-").reverse().join(".")}: {r.title.slice(0, 160)} · <b>{hit.n}</b> ({hit.how}). {r.url && <a href={r.url} target="_blank" rel="noreferrer">Източник</a>} · <Link href={personHref(slug)}>Профил</Link></> });
      }
    }
    // Решения за общинско имущество (продажба, наем, право на строеж, концесия и др.), в които се споменава фирма на длъжностно лице или на негов съдружник
    const lf = firmsOf(links as unknown as TrLinks);
    const cz = (await within(concessionsOfMuni(L.code), [], 3000, "conc")).flatMap((c) => c.firms.filter((x) => x.eik).map((x) => ({ c, f: lf.find((f) => f.eik.slice(0, 9) === x.eik!.slice(0, 9)) }))).filter((x) => x.f);
    if (cz.length) sigs.push({ href: "#koncesii", level: "high", title: `${cz.length} концеси${cz.length > 1 ? "и" : "я"} на фирма, свързана с длъжностно лице`, body: <ul className="mt-1 space-y-1">{cz.slice(0, 6).map(({ c, f }) => <li key={c.id + f!.slug}><Link href={firmUrl(f!.eik)} className="font-semibold">{f!.name}</Link> — {f!.via ? <>фирма на <b>{f!.via}</b>, съдружник на </> : <>фирма на </>}<Link href={`/lica/${f!.slug}#svarzani`}>{f!.who}</Link>: {c.name.slice(0, 110)}…</li>)}</ul> });
    const prop = await propertyDeals(L.code).catch(() => []); // същото като с всички фирми (lf), но се помни за процеса
    if (prop.length) sigs.push({ href: prop.length === 1 ? firmUrl(prop[0].firm.eik) : undefined, level: "high", title: `${prop.length} решени${prop.length > 1 ? "я" : "е"} за общинско имущество в полза на фирма, свързана с длъжностно лице`, body: <><ul className="mt-1 space-y-1">{prop.slice(0, 6).map((d) => <li key={d.number}><Link href={firmUrl(d.firm.eik)} className="font-semibold">{d.firm.name}</Link> — {d.firm.via ? <>фирма на <b>{d.firm.via}</b>, бивш или настоящ съдружник на </> : <>фирма на </>}<Link href={`/lica/${d.firm.slug}#svarzani`}>{d.firm.who}</Link>. Решение № {d.number} от {d.date.split("-").reverse().join(".")}: {d.title.slice(0, 120)}{d.url ? <> · <a href={d.url} target="_blank" rel="noreferrer">текстът на решението</a></> : null}</li>)}</ul><p className="text-sm text-muted mt-1">Продажба, наем, право на строеж или концесия. Връзката е по Търговския регистър; фирмата е намерена по името ѝ в текста на решението.</p></> });
  }

  // 6. Одити на Сметната палата и АДФИ, в които се споменава общината
  const audits = (await Promise.all(codes.map((c) => auditsOfMuni(c).catch(() => { part.v = true; part.why.push("err"); return []; })))).flat();
  const adf = one ? await within((async () => { const [a, F] = await Promise.all([adfiOfMuni(codes[0]), adfiFindings()]); return a.filter((r) => r.self && adfiBad(F[r.url])).map((r) => ({ r, f: F[r.url] })); })(), [], 3000, "adfi") : [];
  if (adf.length) { const dmg = adf.some(({ f }) => f.damages.length || f.prosecutor); sigs.push({ href: "#adfi", level: dmg || adf.length >= 2 ? "high" : "mid", title: `АДФИ е установила нарушения в ${adf.length} проверк${adf.length > 1 ? "и" : "а"} на общината след 2024 г.`, body: <ul className="mt-1 space-y-0.5">{adf.slice(0, 4).map(({ r, f }) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">доклад {r.no}</a> ({r.date?.split("-").reverse().join(".")}): {[f.auan ? `${f.auan} акт${f.auan > 1 ? "а" : ""}` : "", f.damages.length ? "вреди" : "", f.prosecutor ? "към прокуратурата" : ""].filter(Boolean).join(", ") || "нарушения"}</li>)}</ul> }); }
  const kz = one ? (await within(kzkOfMuni(codes[0]), { from: null, items: [] }, 3000, "kzk")).items.filter((c) => c.outcome === "отменено") : [];
  if (kz.length) sigs.push({ href: "#kzk", level: kz.length >= 3 ? "high" : "mid", title: `КЗК е отменила ${kz.length} решени${kz.length > 1 ? "я" : "е"} на общината по обществени поръчки като незаконосъобразн${kz.length > 1 ? "и" : "о"}`, body: <ul className="mt-1 space-y-0.5">{kz.slice(0, 4).map((c) => <li key={c.id}><a href={`https://reg.cpc.bg/Dossier.aspx?DossID=${c.id}`} target="_blank" rel="noreferrer">{(c.desc ?? c.no ?? "").replace(/^с КЗК\S* /, "").slice(0, 120)}</a>{c.filed ? ` (${c.filed.slice(0, 4)})` : ""}</li>)}</ul> });
  if (audits.length) sigs.push({ level: "mid", title: `${audits.length} одитни доклада за ${one ? "общината" : "общини в областта"}`, body: <ul className="mt-1 space-y-0.5">{audits.slice(0, 4).map((a) => <li key={a.id}><a href={a.url} target="_blank" rel="noreferrer">{a.title.slice(0, 120)}</a> ({a.year})</li>)}</ul> });

  // 7. Решения на съвета, приети с гласове „против“
  const contested = codes.reduce((s, c) => s + (IX.munis[c]?.contested ?? 0), 0);
  if (contested) sigs.push({ level: "mid", title: `${contested} решения на общинск${one ? "ия съвет" : "ите съвети"}, приети с гласове „против“`, body: <>Спорните решения са първи в {one ? <Link href="#vlast">„Местна власт“</Link> : "страницата на всяка община"}.</> });

  const high = sigs.filter((s) => s.level === "high").length;
  return (
    <section className="ring-2 ring-red rounded-sm bg-white p-4 md:p-5 mb-12">
      <p className="text-sm font-semibold text-red">Сигнали за риск · {scope}</p>
      {part.v && <p className="text-sm text-muted mb-1" data-osz-partial={part.why.join(",") || "1"}>Част от проверките не отговориха навреме — презаредете след малко за пълния списък.</p>}
      <h2 className="display text-[1.6rem] leading-tight mb-1">{sigs.length ? `${sigs.length} сигнала${high ? `, ${high} сериозни` : ""}` : "Няма автоматично открити сигнали"}</h2>
      <p className="text-sm text-muted mb-3 max-w-3xl">Свързани лица и фирми по Търговския регистър (и бивши съдружници), конфликт на интереси, поръчки с една оферта, оскъпяване с анекси, одити, санкции и присъди. Сигналът е повод за въпрос, не доказателство за нарушение. <Link href="/metodologiya">Как ги откриваме</Link></p>
      {sigs.length > 0 && (
        <ul className="space-y-3">{[...sigs.filter((s) => s.level === "high"), ...sigs.filter((s) => s.level !== "high")].map((s, i) => (
          <li key={i} className={`border-l-4 pl-3 text-[15px] ${s.level === "high" ? "border-red" : "border-[#e08a2e]"}`}>
            <p className="font-semibold">{s.href ? <Link href={s.href} className="text-ink hover:text-green">{s.title} →</Link> : s.title}</p>
            <div className="text-[15px]">{s.body}</div>
          </li>
        ))}</ul>
      )}
    </section>
  );
}
