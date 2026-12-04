import RISK from "@/data/risk.json";
import { toCsv } from "@/lib/openTenders";

type Top = { id: string; buyer: string; buyerEik: string; number: string; suppliers: string[]; supplierEiks: string[]; title: string; date: string; value: number; flags: string[]; score: number };
export async function GET() {
  const R = RISK as unknown as { updated: string | null; top: Top[] };
  const csv = toCsv(["Риск (0–100)", "Флагове", "Дата", "Възложител", "ЕИК възложител", "Изпълнител", "ЕИК изпълнител", "Предмет", "Номер", "Стойност (EUR)", "Връзка"],
    (R.top ?? []).map((t) => [t.score, t.flags.join("; "), t.date, t.buyer, t.buyerEik, t.suppliers.join("; "), t.supplierEiks.join("; "), t.title, t.number, t.value, `https://osaznatost.pavlin140.workers.dev/porachki/dogovor/${encodeURIComponent(t.id)}`]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="riskovi-dogovori-${R.updated ?? "dnes"}.csv"` } });
}
