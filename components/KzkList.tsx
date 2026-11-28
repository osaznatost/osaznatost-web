import { type KzkCase, kzkUrl } from "@/lib/kzk";

const tone = (o: KzkCase["outcome"]) => (o === "отменено" ? "text-red font-semibold" : "text-muted");
const label = (o: KzkCase["outcome"]) => (o === "отменено" ? "КЗК отменя решението на възложителя" : o === "без уважение" ? "жалбата е отхвърлена" : o === "прекратено" ? "производството е прекратено или отказано" : o === "висящо" ? "още се гледа" : "приключено");

/** Жалбите пред КЗК: кой обжалва, какво и какво е решила комисията. */
export function KzkList({ items, limit = 10 }: { items: KzkCase[]; limit?: number }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-3 max-w-4xl">
      {items.slice(0, limit).map((c) => (
        <li key={c.id} className="text-[15px] leading-snug">
          <a href={kzkUrl(c)} target="_blank" rel="noreferrer">{(c.desc ?? c.no ?? "Производство").replace(/^с КЗК\S* /, "").slice(0, 180)}</a>
          <span className="block text-sm"><span className={tone(c.outcome)}>{label(c.outcome)}</span><span className="text-muted"> · жалбоподател: {c.by.join(", ") || "—"}{c.filed ? ` · ${c.filed.split("-").reverse().join(".")}` : ""}{c.no ? ` · ${c.no}` : ""}</span></span>
        </li>
      ))}
      {items.length > limit && <li className="text-sm text-muted">и още {items.length - limit} в регистъра на КЗК</li>}
    </ul>
  );
}
