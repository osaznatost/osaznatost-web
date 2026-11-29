import { type AdfiFinding, type AdfiReport, adfiBad } from "@/lib/adfi";

const eur = (d: { v: number; cur: string }) => Math.round(d.cur === "BGN" ? d.v / 1.95583 : d.v);
export function FindingLine({ f }: { f?: AdfiFinding }) {
  if (!f) return null;
  if (!adfiBad(f)) return <span className="block text-sm text-muted">{f.clean ? "Не са установени нарушения." : "В текста не открихме акт или нарушение."}</span>;
  const dmg = f.damages.reduce((s, d) => s + eur(d), 0);
  return <span className="block text-sm text-red">{[f.auan ? `${f.auan} акт${f.auan > 1 ? "а" : ""} за нарушение` : "", f.violations ? "установени нарушения" : "", dmg ? `вреди около ${dmg.toLocaleString("bg-BG")} €` : "", f.prosecutor ? "материалите са изпратени на прокуратурата" : ""].filter(Boolean).join(" · ")}{f.unps.length ? <span className="text-muted"> · проверени поръчки: {f.unps.length}</span> : null}</span>;
}

/** Докладите на АДФИ за общината и нейните училища, болници и фирми. */
export function AdfiList({ items, limit = 8, F = {} }: { items: AdfiReport[]; limit?: number; F?: Record<string, AdfiFinding> }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-3 max-w-4xl">
      {items.slice(0, limit).map((a) => (
        <li key={a.url} className="text-[15px] leading-snug">
          <a href={a.url} target="_blank" rel="noreferrer">{a.object}</a>
          <span className="block text-sm text-muted">{a.date ? a.date.split("-").reverse().join(".") : ""} · доклад {a.no}{a.updated ? " (актуализиран след възражения)" : ""} · PDF</span>
          <FindingLine f={F[a.url]} />
        </li>
      ))}
      {items.length > limit && <li className="text-sm text-muted">и още {items.length - limit} доклада в сайта на АДФИ</li>}
    </ul>
  );
}
