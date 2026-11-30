// Сигналите за една или няколко фирми (за нощното обобщение, което показва значките в списъците).
// GET /api/firm-signals?eik=123,456 → { "123": { n, high, kinds: ["officials:2:high", …] } }
import { firmSignals } from "@/lib/firmSignals";

// Тежка заявка (до ~30 с на фирма): само за вътрешния поток, не за публиката, за да не може да се ползва за претоварване.
// Пуска се само с бисквитката за вход (хешът на SITE_PASSWORD), която има потокът update-firm-signals.
async function allowed(req: Request) {
  const pw = process.env.SITE_PASSWORD;
  if (!pw) return true;
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)osz_auth=([0-9a-f]{64})/);
  if (!m) return false;
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pw)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return h === m[1];
}

export async function GET(req: Request) {
  if (!(await allowed(req))) return Response.json({ error: "Само за вътрешна употреба." }, { status: 403 });
  const eiks = (new URL(req.url).searchParams.get("eik") ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d{9,13}$/.test(x)).slice(0, 5);
  const out: Record<string, { n: number; high: number; kinds: string[] } | null> = {};
  for (const e of eiks) {
    try {
      const r = await firmSignals(e);
      if (r.incomplete) { out[e] = null; continue; }
      out[e] = { n: r.sigs.length, high: r.sigs.filter((s) => s.level === "high").length, kinds: r.sigs.map((s) => `${s.kind}:${s.n}:${s.level}`) };
    } catch { out[e] = null; }
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
