// Списък с големите дарения (с името на дарителя) и възможните съвпадения с хора във фирми с поръчки.
import Link from "next/link";
import type { DonorFirm } from "@/lib/erik";
import { firmUrl } from "@/lib/procurement";

const e = (v: number) => `${Math.round(v).toLocaleString("bg-BG")} €`;
const d = (s: string) => s.split("-").reverse().join(".");
const title = (s: string) => s.toLowerCase().replace(/(^|\s|-)\S/g, (m) => m.toUpperCase());

export function DonorList({ big, DF, limit = 40 }: { big: [string, number, string, string, number][]; DF: { min: number; items: Record<string, DonorFirm> } | null; limit?: number }) {
  return (
    <ul className="mt-2 space-y-0.5">
      {big.slice(0, limit).map((b, i) => (
        <li key={i}>
          <span className="num font-semibold">{e(b[1])}</span> · {b[0]} · {d(b[2])}{b[3] && !/парич/i.test(b[3]) ? ` · ${b[3].toLowerCase()}` : ""}{b[4] ? " · с декларация за произхода" : ""}
          {b[1] >= (DF?.min ?? Infinity) && DF?.items[b[0]] ? (
            <span className="block text-sm text-muted pl-3 border-l-2 border-[#e08a2e] mt-0.5">
              Възможно съвпадение по име: {DF.items[b[0]].people.map((p, j) => (
                <span key={j}>{j ? "; или " : ""}{title(p.full)} — {p.firms.slice(0, 3).map((f, k) => <span key={k}>{k ? ", " : ""}{f.role} на <Link href={firmUrl(f.eik)}>{f.firm}</Link>{f.total ? ` (поръчки за ${e(f.total)})` : ""}</span>)}{p.firms.length > 3 ? ` и още ${p.firms.length - 3}` : ""}</span>
              ))}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
