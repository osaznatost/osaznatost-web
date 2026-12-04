import { toCsv } from "@/lib/openTenders";
import { rankSearch } from "@/lib/rankings";

export async function GET(req: Request) {
  const r = await rankSearch(Object.fromEntries(new URL(req.url).searchParams));
  if (!r) return new Response("Няма данни", { status: 404 });
  const csv = toCsv(["ЕИК", r.firms ? "Изпълнител" : "Възложител", "Договори", "Стойност (EUR)", "Дял с една оферта", r.firms ? "Възложители" : "Изпълнители", "Последен договор", "Община", "Област"], r.rows.map((x) => [...x]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="klasaciya-${r.firms ? "izpalniteli" : "vazlozhiteli"}-${r.R.updated}.csv"` } });
}
