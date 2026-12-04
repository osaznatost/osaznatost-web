import { data } from "@/lib/data";
import { toCsv } from "@/lib/openTenders";

type L = { year: string; name: string; pos: string; inst: string; kind: string; co: string; extra?: string; eik: string; contracts: number; eur: number; first?: string; last?: string; decl: string; own?: { n: number; eur: number } | null };
export async function GET() {
  const D = await data<{ updated: string; links: L[] }>("declarations/links.json");
  if (!D) return new Response("Няма данни", { status: 404 });
  const csv = toCsv(["Лице", "Длъжност", "Институция", "Година на декларацията", "Връзка", "Подробност", "Фирма", "ЕИК", "Договори на фирмата", "Стойност (EUR)", "От", "До", "Договори от собствената институция", "Стойност от собствената институция (EUR)", "Декларация"],
    D.links.map((l) => [l.name, l.pos, l.inst, l.year, l.kind, l.extra ?? "", l.co, l.eik, l.contracts, Math.round(l.eur), l.first ?? "", l.last ?? "", l.own?.n ?? 0, Math.round(l.own?.eur ?? 0), l.decl]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="deklarirani-firmi-${D.updated}.csv"` } });
}
