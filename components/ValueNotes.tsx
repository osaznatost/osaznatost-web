import { CPV_DIV, VALUE_FLAG, cpvPercentile, valueFlag } from "@/lib/analytics";
import { fmtEur } from "@/lib/procurement";

/** Под стойностите на договора: дали стойността е съмнителна и къде е спрямо сектора. */
export async function ValueNotes({ id, cpv, value }: { id: string; cpv: string | null; value: number }) {
  const [fl, p] = await Promise.all([valueFlag(id), cpvPercentile(cpv, value)]);
  if (!fl && !p) return null;
  return (
    <div className="-mt-6 mb-10 text-[15px] space-y-1">
      {fl && <p className={fl[0] === "b" ? "text-red" : ""}><b>{fl[0] === "b" ? "Внимание: " : "Бележка: "}</b>{VALUE_FLAG[fl] ?? fl}</p>}
      {p && !fl?.startsWith("b") && (
        <p>По стойност договорът е по-голям от <b>{p.pct}%</b> от {p.n.toLocaleString("bg-BG")} договора в сектор „{CPV_DIV[p.division] ?? `CPV ${p.division}`}“ (типичният е около {fmtEur(p.median)}).{p.pct >= 99 ? " Сред най-големите в сектора." : ""}</p>
      )}
    </div>
  );
}
