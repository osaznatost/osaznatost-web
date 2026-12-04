import { type Contract, rawQuery } from "@/lib/procurement";
export type ListFilter = { q?: string; edna?: string; god?: string; cpv?: string; bez?: string; min?: string; red?: string; s?: string };
const SEL = "id,tender_name,contract_date,contract_value_eur,estimated_value_eur,buyer_eik,buyer_name,supplier_eiks,supplier_names,offers_count,procedure_type,cpv,is_framework,unp";
export type ListRow = Pick<Contract, "id" | "tender_name" | "contract_date" | "contract_value_eur" | "estimated_value_eur" | "buyer_eik" | "buyer_name" | "supplier_eiks" | "supplier_names" | "offers_count" | "procedure_type" | "cpv" | "is_framework" | "unp">;
export function listQuery(f: ListFilter, limit: number, offset = 0) {
  const p: string[] = [`select=${SEL}`];
  const q = (f.q ?? "").trim().replace(/[*,()]/g, " ").slice(0, 80);
  if (q) p.push(`tender_name=ilike.${encodeURIComponent(`*${q}*`)}`);
  if (f.edna === "1") p.push("offers_count=eq.1");
  if (/^20\d\d$/.test(f.god ?? "")) p.push(`contract_date=gte.${f.god}-01-01`, `contract_date=lt.${Number(f.god) + 1}-01-01`);
  if (/^\d\d$/.test(f.cpv ?? "")) p.push(`cpv=like.${f.cpv}*`);
  if (f.bez === "1") p.push(`or=(procedure_type.ilike.*без*,procedure_type.ilike.*пряко*)`);
  const min = Number(f.min) || 0;
  if (min) p.push(`contract_value_eur=gte.${min}`);
  // Подредбата трябва да съвпада с индексите (contract_date desc; contract_value_eur desc nulls last), иначе заявката изтича.
  // При търсене по дума подредба няма: базата би обходила всички договори и заявката изтича.
  if (q && f.red !== "stoinost") { /* без подредба */ }
  else if (f.red === "stoinost") p.push("order=contract_value_eur.desc.nullslast");
  else p.push("contract_date=not.is.null", "order=contract_date.desc");
  p.push(`limit=${limit}`, `offset=${offset}`);
  return `proc_contracts?${p.join("&")}`;
}
export const contractList = (f: ListFilter, limit: number, offset = 0) => rawQuery<ListRow>(listQuery(f, limit, offset));
