import { STATUS, eopUrl, openTenders, placeName, toCsv } from "@/lib/openTenders";

export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { rows, updated } = await openTenders(sp);
  const csv = toCsv(
    ["УНП", "Състояние", "Обжалвана в КЗК", "Предмет", "Обособени позиции", "Вид", "Процедура", "CPV", "CPV описание", "Прогнозна стойност (EUR)", "Срок за оферти", "Публикувана", "Възложител", "ЕИК", "Място", "ЕС средства", "Рамково споразумение", "Промени", "Връзка ЦАИС ЕОП"],
    rows.map((t) => [t.unp, STATUS[t.st ?? "open"], t.kzk ? "да" : "не", t.title, t.nLots ?? t.lots?.length ?? 0, t.kind, t.proc, t.cpv, t.cpvD, t.value, (t.deadline ?? "").replace("T", " "), t.published, t.buyer, t.buyerEik, placeName(t.nuts), t.eu ? "да" : "не", t.fw ? "да" : "не", t.changes, eopUrl(t)]),
  );
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="otvoreni-porachki-${updated ?? "dnes"}.csv"` } });
}
