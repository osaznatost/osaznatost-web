import Link from "next/link";
import { connection } from "next/server";
import { Page, SectionTitle, Title } from "@/components/ui";
import { PartyBadge } from "@/components/PartyBadge";
import { MPS } from "@/lib/parliament";
import { data } from "@/lib/data";
import { firmUrl } from "@/lib/procurement";

export const metadata = { title: "Фирми, които не намираме в декларациите на депутатите" };

type Item = { decl: { date: string; file: string; pos?: string | null } | null; firms: { eik: string; name: string; roles: string[]; from: string | null }[] };
const d2 = (s?: string | null) => (s ? s.split("-").reverse().join(".") : "—");

export default async function FirmiDeklaracii() {
  await connection();
  const U = await data<{ updated: string; items: Record<string, Item> }>("declarations/undeclared.json");
  const rows = Object.entries(U?.items ?? {}).map(([k, v]) => ({ id: Number(k.replace("mp-", "")), v, mp: MPS.find((m) => m.id === Number(k.replace("mp-", ""))) }))
    .filter((r) => r.mp)
    .sort((a, b) => Number(a.v.decl != null) - Number(b.v.decl != null) || a.mp!.name.localeCompare(b.mp!.name, "bg"));
  const nodecl = rows.filter((r) => !r.v.decl);
  const firms = rows.reduce((a, r) => a + r.v.firms.length, 0);
  return (
    <Page>
      <Title back={{ href: "/parlament", label: "Парламент" }} kicker="Търговски регистър срещу декларациите"
        lead="Депутати, които по Търговския регистър са управители, собственици или съдружници във фирма, но не я намираме в последната им публична декларация за интереси — или не намираме тяхна декларация изобщо.">
        Фирми извън декларациите
      </Title>
      <section className="bg-surface rounded-sm p-4 mb-10 max-w-4xl text-[15px] space-y-2">
        <p><b>Как сравняваме.</b> Взимаме фирмите, в които лицето има текуща роля по Търговския регистър (без дата на край), започнала преди датата на последната му декларация. Сравняваме името на фирмата с фирмите в декларацията, без кавички и правна форма. Ако лицето има повече от 3 текущи фирми, не сигнализираме — вероятно има съименници.</p>
        <p><b>Какво не е.</b> Това е повод за въпрос, не доказателство за нарушение. Възможни обяснения: фирмата е изписана иначе, съименник с три еднакви имена, роля, която не подлежи на деклариране, декларация, подадена, но още непубликувана, или пропуск.</p>
      </section>
      <section className="grid gap-4 sm:grid-cols-3 mb-10">
        {[["Депутати със сигнал", rows.length], ["Без открита декларация", nodecl.length], ["Фирми", firms]].map(([l, n]) => (
          <div key={l as string} className="bg-surface rounded-sm p-4"><p className="text-sm text-muted">{l}</p><p className="display num text-[1.75rem] sm:text-[2.4rem] leading-none mt-1">{n}</p></div>
        ))}
      </section>
      <SectionTitle>Списък</SectionTitle>
      <div className="overflow-x-auto mb-4">
        <table data-nostack className="w-full text-[14px] border-collapse min-w-[640px]">
          <thead><tr className="border-b border-rule text-left text-muted"><th className="py-1 pr-3 font-normal">Депутат</th><th className="py-1 pr-3 font-normal">Фирма (ЕИК)</th><th className="py-1 pr-3 font-normal">Роля, от</th><th className="py-1 font-normal">Последна декларация</th></tr></thead>
          <tbody>
            {rows.flatMap((r) => r.v.firms.map((f, i) => (
              <tr key={`${r.id}-${f.eik}`} className="border-b border-rule align-top">
                <td className="py-1.5 pr-3">{i === 0 ? <><Link href={`/parlament/deputat/${r.id}`}>{r.mp!.name}</Link> <PartyBadge p={r.mp!.party} size={20} /></> : null}</td>
                <td className="py-1.5 pr-3"><Link href={firmUrl(f.eik)}>{f.name}</Link> <span className="text-muted num">{f.eik}</span></td>
                <td className="py-1.5 pr-3">{f.roles.join(", ")}{f.from ? <span className="text-muted">, от {d2(f.from)}</span> : null}</td>
                <td className="py-1.5">{i === 0 ? (r.v.decl ? <><a href={r.v.decl.file} target="_blank" rel="noreferrer">{d2(r.v.decl.date)}</a>{r.v.decl.pos ? <span className="text-muted"> (като {r.v.decl.pos.toLowerCase()})</span> : null}</> : <span className="text-red">не намираме</span>) : null}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted max-w-3xl">Източници: Търговски регистър (Агенция по вписванията), декларации за интереси и имущество (Сметна палата, КПК). Обновено {d2(U?.updated)}.</p>
    </Page>
  );
}
