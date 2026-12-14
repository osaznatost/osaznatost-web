// Четене на файловете с данни (data/**/*.json) по време на работа на сайта.
// • В Node (изграждане, локално) — от диска, с кеш в паметта.
// • В Cloudflare Workers няма диск: файловете са качени като статични файлове под /_data/ (scripts/cf-assets.mjs)
//   и се четат през ASSETS. Затова всичко тук е асинхронно.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const isWorkers = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

const node = new Map<string, unknown>();
function readNode<T>(rel: string): T | null {
  if (!node.has(rel)) {
    const f = path.join(process.cwd(), "data", rel);
    node.set(rel, existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  }
  return node.get(rel) as T | null;
}

// Кеш в Workers: пази файлове до общо BUDGET байта (суров JSON), най-старо ползваните се изхвърлят.
// Паметта на Worker-а е 128 MB, а разчетеният JSON заема няколко пъти повече от файла.
const BUDGET = 24 * 1024 * 1024;
const cache = new Map<string, Promise<unknown>>();
const sizes = new Map<string, number>();
let used = 0;
function trim(keep: string) {
  for (const k of cache.keys()) {
    if (used <= BUDGET) break;
    if (k === keep) continue;
    cache.delete(k); used -= sizes.get(k) ?? 0; sizes.delete(k);
  }
}
async function fetchAsset(rel: string, track = false): Promise<unknown> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  const r = await (env as unknown as { ASSETS: { fetch: (u: string) => Promise<Response> } }).ASSETS.fetch(`https://assets.local/_data/${rel}`);
  if (!r.ok) return null;
  const t = await r.text();
  if (track && cache.has(rel)) { sizes.set(rel, t.length); used += t.length; trim(rel); }
  return JSON.parse(t);
}

/** Файл с данни по относителен път в data/ (напр. "local/index.json"); null, ако го няма. */
export function data<T>(rel: string): Promise<T | null> {
  if (!isWorkers()) return Promise.resolve(readNode<T>(rel));
  let p = cache.get(rel);
  if (p) { cache.delete(rel); cache.set(rel, p); return p as Promise<T | null>; }
  p = fetchAsset(rel, true).catch(() => { cache.delete(rel); used -= sizes.get(rel) ?? 0; sizes.delete(rel); return null; });
  cache.set(rel, p);
  return p as Promise<T | null>;
}

/** Фин дял (направен от scripts/reshard.mjs при качване) в Workers; едрият файл локално и при изграждане. */
export function dataFine<T>(fine: string, coarse: string): Promise<T | null> {
  return isWorkers() ? data<T>(fine) : data<T>(coarse);
}

/** Като data(), но без да пази файла в паметта на Workers (за еднократно обхождане на много големи файлове). */
export function dataOnce<T>(rel: string): Promise<T | null> {
  if (!isWorkers()) return Promise.resolve(readNode<T>(rel));
  const p = cache.get(rel);
  if (p) return p as Promise<T | null>;
  return fetchAsset(rel).catch(() => null) as Promise<T | null>;
}
