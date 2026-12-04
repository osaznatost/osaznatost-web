import { analytics } from "@/lib/analytics";
import { toCsv } from "@/lib/openTenders";

export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t");
  const A = await analytics();
  if (!A) return new Response("Няма данни", { status: 404 });
  const csv = t === "potoci"
    ? toCsv(["ЕИК възложител", "Възложител", "Сектор (CPV)", "ЕИК изпълнител", "Изпълнител", "Договори", "Стойност (EUR)"], (A.flows ?? []).map((f) => [f.b, f.bn, f.d, f.s, f.sn, f.n, f.v]))
    : t === "hhi"
    ? toCsv(["ЕИК възложител", "Възложител", "Община", "Област", "HHI (3 г.)", "Най-голям изпълнител ЕИК", "Най-голям изпълнител", "Дял", "Изпълнители", "Договори", "Стойност (EUR)"],
        A.hhiHigh.map((r) => [r.eik, r.name, r.muni, r.oblast, r.hhi, r.top.eik, r.top.name, r.top.share, r.suppliers, r.n, r.value]))
    : toCsv(["Област", "Договори", "Стойност (EUR)", "Дял с една оферта", "Дял без конкурс", "Възложители"],
        A.oblasts.map((o) => [o.oblast, o.n, o.value, o.single, o.direct, o.buyers]));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="porachki-${t === "hhi" ? "koncentraciya" : t === "potoci" ? "potoci" : "oblasti"}-${A.updated}.csv"` } });
}
