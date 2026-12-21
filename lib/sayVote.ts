// „Казал срещу гласувал“ и промените на позицията (data/say-vote.json, от scripts/build-say-vote.mjs).
import { data } from "@/lib/data";

export type Stance = "за" | "против" | "въздържал";
export type SayVote = {
  id: string; date: string; who: string; group: string | null; stance: Stance; text: string; topic: string; url: string;
  mp: number; name: string; party: string; vote: Stance | "отсъства"; voteId: string; voteTitle: string; voteDate: string;
  match: "съвпада" | "частично" | "различно" | "отсъства"; conf: number;
};
export type Flip = { law: string; first: { id: string; date: string }; second: { id: string; date: string }; mps: { mp: number; name: string; party: string; from: string; to: string }[] };
export type Shift = { mp: number; name: string; party: string; topic: string; items: { date: string; stance: Stance; text: string; url: string; vote: string }[] };
export type SayVoteFile = { updatedAt: string; total: number; diff: number; items: SayVote[]; shift: Shift[]; flips: Flip[] };

export async function sayVote(): Promise<SayVoteFile> {
  return (await data<SayVoteFile>("say-vote.json")) ?? { updatedAt: "", total: 0, diff: 0, items: [], shift: [], flips: [] };
}

export const MATCH: Record<SayVote["match"], { label: string; cls: string }> = {
  "съвпада": { label: "Съвпада", cls: "bg-[#d7ecd9] text-[#1f5c2a]" },
  "частично": { label: "Въздържал се", cls: "bg-[#fdf3e6] text-[#8a4b0f]" },
  "различно": { label: "Гласува обратното", cls: "bg-[#fdeff1] text-red" },
  "отсъства": { label: "Не гласува", cls: "bg-surface text-muted" },
};
export const fmtDate = (d: string) => d.split("-").reverse().join(".");
