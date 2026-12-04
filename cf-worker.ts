// Входна точка в Cloudflare: обвива сайта (OpenNext) с кеш на готовите страници в KV.
// Страниците не зависят от това кой ги гледа (паролата е само врата), затова един и същ HTML/RSC отговор
// може да се даде на всички. Ключът включва номера на изграждането: при ново качване (на всеки 6 часа и при промяна)
// кешът започва наново, така че данните не остаряват повече от едно обновяване.
// @ts-expect-error: файлът се създава от OpenNext при изграждане
import handler from "./.open-next/worker.js";
import SCHEDULE from "./content/schedule.json";

type KV = { get(k: string, t: "stream"): Promise<ReadableStream | null>; getWithMetadata<M>(k: string, t: "stream"): Promise<{ value: ReadableStream | null; metadata: M | null }>; put(k: string, v: ReadableStream | ArrayBuffer | string, o?: { expirationTtl?: number; metadata?: unknown }): Promise<void> };
type Env = { CACHE?: KV; SITE_PASSWORD?: string; BUILD_ID?: string; GH_DISPATCH_TOKEN?: string; STALE_CACHE?: string };
type Ctx = { waitUntil(p: Promise<unknown>): void; passThroughOnException?(): void };

const TTL = 12 * 3600;
const SKIP = /^\/(vhod|mnenie|api|_next\/static|_data|cdn-cgi)(\/|$)|\.(png|jpg|svg|ico|woff2?|js|css|map|txt|xml)$/;

async function sha(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
async function authed(req: Request, env: Env) {
  if (!env.SITE_PASSWORD) return false;
  const c = req.headers.get("cookie") ?? "";
  const m = c.match(/(?:^|;\s*)osz_auth=([0-9a-f]{64})/);
  if (!m) return false;
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.SITE_PASSWORD));
  return m[1] === Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Заглавките, по които Next различава отговорите (RSC навигация и т.н.)
// Параметрите, които сайтът реално ползва. Всички други (напр. случайни ?x=123) се махат с пренасочване,
// за да не може някой да заобиколи кеша и да натовари базата с безброй „различни“ адреси.
const PARAMS = new Set(["q", "p", "m", "mesto", "nivo", "oblast", "obshtina", "next", "greshka", "eik", "item", "_rsc", "v", "obl", "vid", "proc", "min", "red", "es", "s", "t", "st", "cpv", "kzk", "max", "eik", "nf", "mes", "edna", "god", "bez"]);
const VARY = ["rsc", "next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch", "next-url"];

// Минимален cron: числа, *, */n, a-b, a-b/n и списъци; ден от седмицата 0–6 (0 = неделя). Часовете са UTC.
function field(expr: string, v: number, min: number, max: number) {
  return expr.split(",").some((part) => {
    const [rng, stepS] = part.split("/");
    const step = stepS ? Number(stepS) : 1;
    let lo = min, hi = max;
    if (rng !== "*") { const [a, b] = rng.split("-").map(Number); lo = a; hi = b ?? (stepS ? max : a); }
    return v >= lo && v <= hi && (v - lo) % step === 0;
  });
}
export function cronMatch(cron: string, d: Date) {
  const [mi, h, dom, mo, dow] = cron.trim().split(/\s+/);
  return field(mi, d.getUTCMinutes(), 0, 59) && field(h, d.getUTCHours(), 0, 23) && field(dom, d.getUTCDate(), 1, 31) && field(mo, d.getUTCMonth() + 1, 1, 12) && field(dow, d.getUTCDay(), 0, 6);
}

// Планировчик: всяка минута проверява графика и пуска съответните обновявания в GitHub (workflow_dispatch).
async function scheduled(ev: { scheduledTime: number }, env: Env, ctx: Ctx) {
  if (!env.GH_DISPATCH_TOKEN) return;
  const d = new Date(ev.scheduledTime);
  const due = Object.entries(SCHEDULE as Record<string, string[]>).filter(([, cs]) => cs.some((c) => cronMatch(c, d))).map(([f]) => f);
  ctx.waitUntil(Promise.all(due.map(async (f) => {
    const r = await fetch(`https://api.github.com/repos/osaznatost/osaznatost-web/actions/workflows/${f}/dispatches`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "osaznatost-scheduler", "X-GitHub-Api-Version": "2022-11-28" },
      body: JSON.stringify({ ref: "main" }),
    });
    console.log(`график ${d.toISOString().slice(0, 16)} ${f}: ${r.status}`);
  })));
}

export default {
  scheduled,
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const kv = env.CACHE;
    if (!kv || req.method !== "GET" || SKIP.test(url.pathname) || !(await authed(req, env))) return handler.fetch(req, env, ctx);

    if ([...url.searchParams.keys()].some((k) => !PARAMS.has(k))) {
      const clean = new URL(url);
      for (const k of [...clean.searchParams.keys()]) if (!PARAMS.has(k)) clean.searchParams.delete(k);
      return Response.redirect(clean.toString(), 301);
    }
    const key = `page:${env.BUILD_ID ?? "dev"}:${await sha(url.pathname + url.search + "|" + VARY.map((h) => req.headers.get(h) ?? "").join("|"))}`;
    const hit = await kv.getWithMetadata<{ s: number; h: [string, string][] }>(key, "stream").catch(() => null);
    if (hit?.value && hit.metadata) {
      const h = new Headers(hit.metadata.h);
      h.set("x-osz-cache", "hit");
      return new Response(hit.value, { status: hit.metadata.s, headers: h });
    }

    // Резервно копие („последна добра версия“), независимо от изданието: ако сайтът падне или базата не отговаря,
    // показваме последното, което сме имали (заглавка x-osz-cache: stale). Включва се с STALE_CACHE=1 (удвоява записите в KV).
    const staleKey = `stale:${key.split(":").pop()}`;
    const stale = async () => {
      if (env.STALE_CACHE !== "1") return null;
      const s = await kv.getWithMetadata<{ s: number; h: [string, string][]; t: number }>(staleKey, "stream").catch(() => null);
      if (!s?.value || !s.metadata) return null;
      const h = new Headers(s.metadata.h);
      h.set("x-osz-cache", `stale ${new Date(s.metadata.t).toISOString()}`);
      h.set("cache-control", "no-store");
      return new Response(s.value, { status: 200, headers: h });
    };
    let res: Response;
    try { res = await handler.fetch(req, env, ctx); } catch (e) { return (await stale()) ?? new Response("Временна грешка. Опитайте след малко.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" } }); }
    if (res.status >= 500) return (await stale()) ?? res;
    const type = res.headers.get("content-type") ?? "";
    if (res.status !== 200 || res.headers.has("set-cookie") || !/text\/html|text\/x-component/.test(type) || !res.body) return res;
    const [a, b] = res.body.tee();
    const keep: [string, string][] = [...res.headers].filter(([k]) => !/^(set-cookie|content-length|content-encoding|transfer-encoding|x-osz-cache)$/i.test(k));
    ctx.waitUntil(new Response(b).arrayBuffer().then((buf) => (buf.byteLength < 20e6 && !new TextDecoder().decode(buf).includes("osz-partial") ? Promise.all([kv.put(key, buf, { expirationTtl: TTL, metadata: { s: 200, h: keep } }), env.STALE_CACHE === "1" && /text\/html/.test(type) ? kv.put(staleKey, buf, { expirationTtl: 14 * 86400, metadata: { s: 200, h: keep, t: Date.now() } }) : null]) : undefined)).catch(() => {}));
    const out = new Response(a, res);
    out.headers.set("x-osz-cache", "miss");
    return out;
  },
};

