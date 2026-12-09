// Сигнали за по-дълбока проверка (scripts/build-signals.mjs). Повод за въпрос, не доказателство.
import { data } from "@/lib/data";

export type ClubMember = { eik: string; name: string; solo: number; soloValue: number; cons: number; consValue: number };
export type Club = { buyer: string; buyerName: string; total: number; value: number; share: number; contracts: number; consortia: number; single: number; from: string; to: string; members: ClubMember[] };
export type Spv = { eik: string; name: string; buyer: string; buyerName: string; contracts: number; value: number; from: string; to: string; single: number; yearInName: number | null; members: { eik: string; name: string }[]; ids: string[] };
export type PropSignal = { code: string; muni: string; number: string; date: string; title: string; url: string; noBid: boolean; firm: string | null; eik: string | null; person: string; role: string; voted: string | null };
export type Signals = { updated: string; clubs?: Club[]; spv?: Spv[]; spvTotal?: { n: number; value: number }; property: PropSignal[]; propertyStats: Record<string, { name: string; disposals: number; noBid: number }> };
export const signals = () => data<Signals>("proc/signals.json");
