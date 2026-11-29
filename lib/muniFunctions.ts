// Разходите на общините по функции (data/muni-functions.json, отговор на МФ по ЗДОИ).
import { data } from "@/lib/data";

export type MuniFn = { source: string; partial: Record<string, string>; functions: string[]; sub: Record<string, string>; munis: Record<string, Record<string, { f: number[]; s: Record<string, number> }>> };
export const muniFunctions = () => data<MuniFn>("muni-functions.json");
