import { contractList } from "@/lib/contractList";
import { toCsv } from "@/lib/openTenders";

export async function GET(req: Request) {
  const rows = await contractList(Object.fromEntries(new URL(req.url).searchParams), 2000);
  const csv = toCsv(["Дата", "Предмет", "УНП", "Възложител", "ЕИК възложител", "Изпълнител", "ЕИК изпълнител", "Оферти", "Процедура", "CPV", "Прогнозна (EUR)", "Договорена (EUR)", "Рамково", "Връзка"],
    rows.map((c) => [c.contract_date, c.tender_name, c.unp, c.buyer_name, c.buyer_eik, c.supplier_names.join("; "), c.supplier_eiks.join("; "), c.offers_count, c.procedure_type, c.cpv, c.estimated_value_eur, c.contract_value_eur, c.is_framework ? "да" : "", `https://osaznatost.pavlin140.workers.dev/porachki/dogovor/${encodeURIComponent(c.id)}`]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="dogovori.csv"` } });
}
