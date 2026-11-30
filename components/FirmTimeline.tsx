import Link from "next/link";
import { SectionTitle } from "@/components/ui";
import type { Annex, Contract } from "@/lib/procurement";
import { buyerUrl, contractUrl, fmtDate, fmtEur } from "@/lib/procurement";
import type { Flag } from "@/lib/redFlags";
import { foundedDate, trFor } from "@/lib/tr";
import { napDebt } from "@/lib/napDebtors";
import { sanction } from "@/lib/sanctionLists";
import { kzkByUnp } from "@/lib/kzk";

type Ev = { date: string; kind: "tr" | "contract" | "annex" | "debt" | "sanction" | "kzk"; text: React.ReactNode; warn?: boolean };
const DOT: Record<Ev["kind"], string> = { tr: "bg-green", contract: "bg-ink", annex: "bg-[#e08a2e]", debt: "bg-red", sanction: "bg-red", kzk: "bg-red" };

/** Хронология на фирмата: всичко известно с дата — регистрация, договори (с рисковите флагове), анекси,
 *  отменени от КЗК решения по нейните поръчки, включване в списъка на длъжниците и в санкционни списъци. */
export async function FirmTimeline({ eik, scored, annexes }: { eik: string; scored: { c: Contract; f: Flag[]; score: number }[]; annexes: Annex[] }) {
  const [tr, debt, sanc] = await Promise.all([trFor(eik).catch(() => null), napDebt(eik).catch(() => null), sanction(eik).catch(() => null)]);
  const ev: Ev[] = [];
  const f0 = foundedDate(tr);
  if (f0) ev.push({ date: f0, kind: "tr", text: <>Фирмата е регистрирана{f0.endsWith("-01-01") ? " (годината по Търговския регистър)" : ""}.</> });
  for (const { c, f, score } of scored) {
    if (!c.contract_date) continue;
    const sharp = f.filter((x) => x.weight > 0 && score >= 45).map((x) => x.label.toLowerCase());
    ev.push({ date: c.contract_date, kind: "contract", warn: score >= 45,
      text: <><Link href={contractUrl(c.id)}>Договор за {fmtEur(c.contract_value_eur)}</Link> с <Link href={buyerUrl(c.buyer_eik)}>{c.buyer_name}</Link>{c.offers_count === 1 ? ", единствен участник" : ""}{sharp.length ? <span className="text-red"> · {sharp.join(", ")}</span> : null}</> });
  }
  for (const a of annexes) {
    const d = a.published_at?.slice(0, 10);
    if (!d || !(a.value_difference_eur ?? 0)) continue;
    ev.push({ date: d, kind: "annex", warn: (a.value_difference_eur ?? 0) > 0, text: <>Анекс към договор с {a.buyer_name}: {(a.value_difference_eur ?? 0) > 0 ? "+" : ""}{fmtEur(a.value_difference_eur)}</> });
  }
  const unps = [...new Set(scored.map((x) => x.c.unp).filter(Boolean))].slice(0, 60);
  const kz = (await Promise.all(unps.map((u) => kzkByUnp(u).catch(() => [])))).flat().filter((k) => k.outcome === "отменено");
  for (const k of kz) ev.push({ date: (k.closed ?? k.filed ?? "").slice(0, 10), kind: "kzk", warn: true, text: <>КЗК отмени решение на възложителя по поръчка на фирмата ({k.no ?? k.id})</> });
  if (debt?.since) ev.push({ date: debt.since, kind: "debt", warn: true, text: <>Включена в публичния списък на длъжниците към НАП (сега {fmtEur(debt.eur)})</> });
  if (sanc?.since) ev.push({ date: sanc.since, kind: "sanction", warn: true, text: <>Включена в санкционен списък</> });
  const list = ev.filter((e) => /^\d{4}-\d\d-\d\d$/.test(e.date)).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (list.length < 3) return null;
  const shown = list.slice(0, 40), rest = list.slice(40);
  const row = (e: Ev, i: number) => (
    <li key={i} className="flex gap-3 py-1.5 border-t border-rule first:border-t-0">
      <span className="num text-sm text-muted w-24 shrink-0">{fmtDate(e.date)}</span>
      <span className={`mt-2 h-2 w-2 rounded-full shrink-0 ${DOT[e.kind]}`} aria-hidden />
      <span className={e.warn ? "" : "text-muted"}>{e.text}</span>
    </li>
  );
  return (
    <section id="hronologiya" className="mb-12 scroll-mt-32 lg:scroll-mt-20">
      <SectionTitle>Хронология</SectionTitle>
      <p className="text-[15px] text-muted -mt-3 mb-3 max-w-3xl">Всичко известно за фирмата с дата, най-новото отгоре: договори (в червено — флаговете при висок риск), анекси, отменени от КЗК решения, дългове и санкции. Помага да се види последователността: например договор след регистрация или договори при вече натрупан дълг.</p>
      <ul className="text-[15px] max-w-4xl">{shown.map(row)}</ul>
      {rest.length > 0 && <details className="max-w-4xl text-[15px]"><summary className="cursor-pointer text-green font-semibold mt-2">Още {rest.length}</summary><ul>{rest.map(row)}</ul></details>}
    </section>
  );
}
