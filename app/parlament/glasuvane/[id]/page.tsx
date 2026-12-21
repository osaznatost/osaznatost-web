import Link from "next/link";
import { notFound } from "next/navigation";
import { OutcomeTag, TallyBar, VOTE_COLOR, VoteBoard, VoteLegend } from "@/components/parliament";
import { Page, SectionTitle, Title } from "@/components/ui";
import { explain } from "@/lib/voteExplain";
import { getLaw, paragraphKey, type ParagraphNote } from "@/lib/laws";
import { LawAnalysis, OutcomeList } from "@/components/LawAnalysis";
import { data } from "@/lib/data";
import PLAIN from "@/content/vote-plain.json";
import { MPS, PARLIAMENT_SOURCE, PARTIES, VOTES, VOTE_LABEL, type VoteCode, formatDate, getVote, partyBreakdown, partyName, partyPosition } from "@/lib/parliament";

const TITLE_RULES = new Set(["процедура", "ратификация", "инвестиционен проект", "избор", "процедурни правила", "одит", "пълномощия", "делегация", "комисия", "програма", "анблок"]);

export function generateStaticParams() {
  return VOTES.map((v) => ({ id: v.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const v = getVote((await params).id);
  return { title: v?.title ? v.title.slice(0, 80) : "Гласуване" };
}

const POS: Record<string, string> = { y: "За", n: "Против", a: "Въздържал се", split: "Разделени", absent: "Отсъства" };

export default async function Glasuvane({ params }: { params: Promise<{ id: string }> }) {
  const v = getVote((await params).id);
  if (!v) notFound();
  const br = partyBreakdown(v);
  const parties = PARTIES.filter((p) => br[p]);
  const order: VoteCode[] = ["y", "n", "a", "x"];

  const ex = explain(v.title, v.outcome);
  const law = getLaw(ex.law?.slug);
  const parKey = paragraphKey(v.title);
  const par = parKey?.replace(/^пзр-/, "").replace(/-нов$/, "");
  const rawNote = law && parKey ? law.paragraphs?.[parKey] : undefined;
  const parObj: ParagraphNote | undefined = typeof rawNote === "object" ? rawNote : undefined;
  const parNote = typeof rawNote === "string" ? rawNote : parObj?.what;
  // Предложение на депутат по параграф: „Ако се приеме“ се отнася за предложението, затова не показваме последиците от самия текст.
  const isAmendment = /предложение от/i.test(v.title);
  const passed = v.outcome !== "rejected";
  // Икономическите последици важат за гласуване по закона като цяло (първо четене или целия закон).
  const whole = ex.kind === "Първо четене" || ex.kind === "Закон";
  const matches = parObj && ((parObj.kind === "proposal") === isAmendment);
  const eff = whole ? law?.effects : matches ? { ifPassed: parObj.ifPassed, ifRejected: parObj.ifRejected } : undefined;
  const lawEff = law?.effects;
  // Текстовете от доклада на комисията за второ гласуване (scripts/build-proposals.mjs) и обяснението на прост език (content/vote-plain.json).
  type Sec = { n: string; orig: string; committee: string | null; redaction: string; props: { by: string; text: string; stance: string | null }[] };
  const link = (await data<Record<string, { bill: number; n: string; p: number }>>("proposals/votes.json"))?.[v.id];
  const bill = link ? await data<{ id: number; title: string; url: string; secs: Sec[] }>(`proposals/${link.bill}.json`) : null;
  const sec = bill?.secs.find((x) => x.n === link?.n);
  const prop = sec && link && link.p >= 0 ? sec.props[link.p] : undefined;
  const comText = sec ? (sec.redaction || sec.orig) : "";
  const secName = sec ? (sec.n.startsWith("чл") ? `чл. ${sec.n.slice(2)}` : `§ ${sec.n}`) : "";
  const aiPlain = (PLAIN as Record<string, { what: string; ifPassed?: string; ifRejected?: string; who?: string }>)[v.id];
  // Обяснение без AI: правила върху текста на доклада (scripts/build-vote-rules.mjs). Когато го има, то е основното.
  const rules = (await data<Record<string, { rule: string; what: string; ifPassed: string; ifRejected: string; src?: string }>>("vote-rules.json"))?.[v.id];
  // Автоматична проверка на преразказа с AI: числата и партиите трябва да са в доклада (scripts/check-vote-plain.mjs).
  const check = (await data<Record<string, { ok: boolean; unverified?: string[] }>>("vote-plain-check.json"))?.[v.id];
  const plain = rules ? { what: rules.what, ifPassed: rules.ifPassed, ifRejected: rules.ifRejected, who: aiPlain?.who } : aiPlain;
  const short = (t: string, n = 260) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + " …" : t);

  return (
    <Page>
      <Title
        small
        back={{ href: "/parlament", label: "Всички гласувания" }}
        kicker={`${formatDate(v.date)} · ${ex.kind}`}
        lead={
          <span className="flex flex-wrap items-center gap-3 text-ink text-base">
            <OutcomeTag outcome={v.outcome} />
            <span className="num">За <b>{v.tally.yes}</b> · Против <b>{v.tally.no}</b> · Въздържал се <b>{v.tally.abstain}</b> · Отсъстващи {v.tally.absent}</span>
          </span>
        }
      >
        {v.title}
      </Title>

      <section className="grid gap-5 lg:grid-cols-3 mb-12">
        <div className="lg:col-span-3 bg-surface rounded-xl p-6">
          <h2 className="display text-[2rem] mb-3">За какво е това гласуване</h2>
          {plain ? <>
            <p className="text-[18px] max-w-3xl">{plain.what}</p>
            {rules && <p className="text-xs text-muted max-w-3xl mt-2">{rules.src && rules.rule === "мотиви" ? <>Обяснено автоматично, без AI: дословен цитат от <a className="underline" href={rules.src}>мотивите на вносителя</a>. Това е позицията на вносителя, не проверен факт.</> : rules.src ? <>Обяснено автоматично, без AI: цитат от <a className="underline" href={rules.src}>стенограмата на заседанието</a> (резултатът в стенограмата съвпада с поименното гласуване).</> : TITLE_RULES.has(rules.rule) ? <>Обяснено автоматично, без AI, по официалното заглавие на гласуването (правило „{rules.rule}“).</> : <>Обяснено автоматично от текста на доклада на комисията, без AI (правило „{rules.rule}“).</>}</p>}
            {rules && aiPlain && <p className="text-[16px] max-w-3xl mt-3"><b>По-подробно:</b> {aiPlain.what}</p>}
            {plain.who && <p className="text-[16px] max-w-3xl mt-3"><b>Кого засяга:</b> {plain.who}</p>}
            {aiPlain && <p className="text-xs text-muted max-w-3xl mt-2">{rules ? "„По-подробно“ и „Кого засяга“ са преразказ" : "Преразказ"} с помощта на AI по официалните документи (доклад на комисията, законопроект или стенограма). {check?.ok ? "Всички числа и партии в него са проверени автоматично срещу доклада и списъка на депутатите." : check ? `Не открихме в доклада: ${check.unverified?.join(", ")}. Сверете с текстовете по-долу.` : ""}</p>}
            <p className="text-sm text-muted max-w-3xl mt-3">{ex.what}</p>
          </> : <p className="text-[18px] max-w-3xl">{ex.what}</p>}
          {parNote && (
            <div className="mt-4 border-l-4 border-red pl-4 max-w-3xl">
              <p className="text-sm font-semibold mb-1">Какво пише в § {par}</p>
              <p className="text-[16px]">{parNote}</p>
            </div>
          )}
          {ex.proposer?.id && (
            <p className="text-sm mt-2">Вносител на предложението: <Link href={`/parlament/deputat/${ex.proposer.id}`}>{ex.proposer.name}</Link>{ex.proposer.party ? `, ${ex.proposer.party}` : ""}</p>
          )}
        </div>
        <div className={`rounded-xl p-5 ${passed ? "bg-[#2f9e6a] text-white" : "bg-white ring-1 ring-rule"}`}>
          <p className="font-semibold mb-1">Ако се приеме{passed && ": това се случи"}</p>
          {plain?.ifPassed ? <p className="text-[15px]">{plain.ifPassed}</p>
            : prop ? <p className="text-[15px]">Влиза предложението на {prop.by.replace(/ и група н\.п\.$/, "")}: „{short(prop.text)}“</p>
            : eff ? <p className="text-xs opacity-80">Процедурно: {ex.ifYes}</p> : <p className="text-[15px]">{ex.ifYes}</p>}
          {eff && <OutcomeList o={eff.ifPassed} onDark={passed} />}
        </div>
        <div className={`rounded-xl p-5 ${!passed ? "bg-[#d2353f] text-white" : "bg-white ring-1 ring-rule"}`}>
          <p className="font-semibold mb-1">Ако се отхвърли{!passed && ": това се случи"}</p>
          {plain?.ifRejected ? <p className="text-[15px]">{plain.ifRejected}</p>
            : prop && comText ? <p className="text-[15px]">Предложението отпада. Остава текстът на комисията за {secName}: „{short(comText)}“</p>
            : eff ? <p className="text-xs opacity-80">Процедурно: {ex.ifNo}</p> : <p className="text-[15px]">{ex.ifNo}</p>}
          {eff && <OutcomeList o={eff.ifRejected} onDark={!passed} />}
        </div>
        <div className="rounded-xl p-5 bg-white ring-1 ring-rule">
          <p className="font-semibold mb-1">Законът</p>
          {ex.law ? (
            <>
              <p className="text-[15px]"><Link href={`/parlament/zakon/${ex.law.slug}`}>{ex.law.name}</Link>: всички гласувания по него{law ? " и обяснение какво променя" : ""}.</p>
              {!lawEff && <p className="text-sm text-muted mt-2">Още нямаме анализ какво ще промени този закон на практика. Добавяме ги по реда на важността им.</p>}
              {lawEff && !whole && !eff && <p className="text-sm mt-2">За този конкретен текст още нямаме отделен разбор. Какво носи законът като цяло е описано по-долу.</p>}
              {lawEff && !whole && eff && <p className="text-sm mt-2">Последиците в картите са за този конкретен текст. Законът като цяло е описан по-долу.</p>}
            </>
          ) : (
            <p className="text-[15px] text-muted">Гласуването не е по конкретен закон.</p>
          )}
        </div>
      </section>

      {sec && (
        <section className="mb-12 max-w-6xl">
          <SectionTitle>Текстовете, за които се гласува</SectionTitle>
          <p className="text-sm text-muted mb-3">От <a href={bill!.url} target="_blank" rel="noreferrer">доклада на комисията за второ гласуване</a>, {secName}. Номерацията е по доклада.</p>
          <div className={`grid gap-4 ${prop ? "lg:grid-cols-2" : ""}`}>
            {prop && (
              <div className="ring-1 ring-rule rounded-sm p-4 bg-white border-t-4 border-t-[#d2353f]">
                <p className="font-semibold">Предложението на {prop.by}</p>
                {prop.stance && <p className="text-sm text-muted">Комисията: {prop.stance} предложението.</p>}
                <p className="text-[15px] mt-2 whitespace-pre-line">{prop.text}</p>
              </div>
            )}
            <div className="ring-1 ring-rule rounded-sm p-4 bg-white border-t-4 border-t-green">
              <p className="font-semibold">{sec.redaction ? "Текстът, предложен от комисията" : "Текстът на вносителя, подкрепен от комисията"}</p>
              <details className="mt-2" open={comText.length < 900}>
                <summary className="cursor-pointer text-sm text-muted">{comText.length < 900 ? "Текст" : "Покажи целия текст"}</summary>
                <p className="text-[15px] mt-2 whitespace-pre-line">{comText}</p>
              </details>
            </div>
          </div>
          {sec.props.length > (prop ? 1 : 0) && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold">Всички предложения по {secName} ({sec.props.length})</summary>
              <ul className="mt-2 space-y-3">{sec.props.map((p, i) => <li key={i} className="text-[15px]"><b>{p.by}</b>{p.stance ? ` (комисията ${p.stance})` : ""}: <span className="whitespace-pre-line">{short(p.text, 600)}</span></li>)}</ul>
            </details>
          )}
        </section>
      )}

      {law && (
        <section className="mb-12 max-w-4xl">
          <SectionTitle>Какво променя законът</SectionTitle>
          <p className="text-[17px]">{law.summary}</p>
          <LawAnalysis law={law} hideEffects={whole} />
        </section>
      )}

      <section className="mt-10 max-w-4xl">
        <SectionTitle>Как гласува всяка група</SectionTitle>
        <div className="bg-surface rounded-xl p-5 mb-6"><VoteBoard vote={v} size={12} /></div>
        <VoteLegend />
        <div className="mt-4 space-y-4">
          {parties.map((p) => {
            const c = br[p];
            return (
              <div key={p}>
                <div className="flex justify-between gap-4 text-[15px] mb-1">
                  <span className="font-semibold">{partyName(p)}</span>
                  <span className="num text-muted">
                    <b className="text-ink">{POS[partyPosition(c)]}</b> · {c.y} за, {c.n} против, {c.a} въздържал се, {c.x} отсъстват
                  </span>
                </div>
                <TallyBar c={c} height={12} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-12">
        <SectionTitle>Кой как гласува</SectionTitle>
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {parties.map((p) => (
            <div key={p}>
              <h3 className="font-semibold mb-2">{partyName(p)}</h3>
              <ul className="text-[15px]">
                {MPS.map((m, i) => ({ m, c: v.v[i] as VoteCode }))
                  .filter(({ m, c }) => m.party === p && c !== "-")
                  .sort((a, b) => order.indexOf(a.c) - order.indexOf(b.c) || a.m.name.localeCompare(b.m.name, "bg"))
                  .map(({ m, c }) => (
                    <li key={m.id} className="flex justify-between gap-3 py-1 border-b border-rule">
                      <Link href={`/parlament/deputat/${m.id}`} className="text-ink no-underline hover:underline">{m.name}</Link>
                      <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
                        <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: VOTE_COLOR[c] }} />{VOTE_LABEL[c]}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 max-w-3xl text-[15px]">
        <SectionTitle>Какво печели и какво губи всяка страна</SectionTitle>
        <p className="text-muted">
          За всеки важен закон ще добавяме мотивите на вносителите, становищата на критиците и какво казват данните, с източник за всеки аргумент.
        </p>
      </section>

      <p className="text-xs text-muted mt-10">
        {v.pdf && <>Стенограма: <a href={v.pdf} target="_blank" rel="noreferrer">parliament.bg (PDF)</a>. </>}
        Данни: <a href={PARLIAMENT_SOURCE.url} target="_blank" rel="noreferrer">{PARLIAMENT_SOURCE.title}</a>.
      </p>
    </Page>
  );
}
