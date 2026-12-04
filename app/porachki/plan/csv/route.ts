import { KIND_NAME, SRC_NAME, planSearch } from "@/lib/plan";
import { toCsv } from "@/lib/openTenders";

export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const r = await planSearch(sp);
  if (!r) return new Response("Няма данни", { status: 404 });
  const csv = toCsv(["Възложител", "ЕИК", "Пореден №", "Предмет", "Вид", "CPV", "Прогнозна стойност (EUR без ДДС)", "Източник", "Осигурено финансиране", "Ред за възлагане", "Планирано откриване", "Планирано сключване", "Срок", "Версия на плана", "Свързана поръчка"],
    r.rows.map((t) => [t.buyer, t.eik, t.no, t.title, KIND_NAME[t.kind] ?? t.kind, t.cpv, t.value, SRC_NAME[t.src], t.funded ? "да" : "не", t.proc, t.open, t.sign, t.dur, t.ver, t.rel]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="plan-${r.meta.year}.csv"` } });
}
