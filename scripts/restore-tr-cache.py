# Еднократно: слива кешовете на Търговския регистър от историята на git (по-новият запис печели),
# след застъпване на две пускания, при което по-старото копие е изтрило по-нови данни.
import json, subprocess, sys
D = "scripts/tr-links"
since = sys.argv[1] if len(sys.argv) > 1 else "2026-12-15 12:00"
commits = subprocess.run(["git", "log", "--format=%h", f"--since={since}", "--", f"{D}/search.json"], capture_output=True, text=True).stdout.split()
cur = {n: json.load(open(f"{D}/{n}.json")) for n in ("search", "deeds", "done")}
key = lambda v: (v.get("v", 1), v.get("at", ""))
added = {n: 0 for n in cur}
for c in commits:
    for n in cur:
        r = subprocess.run(["git", "show", f"{c}:{D}/{n}.json"], capture_output=True)
        if r.returncode: continue
        for k, v in json.loads(r.stdout).items():
            m = cur[n].get(k)
            if m is None or (n == "done" and v > m) or (n != "done" and key(v) > key(m)): cur[n][k] = v; added[n] += 1
for n in cur: json.dump(cur[n], open(f"{D}/{n}.json", "w"), ensure_ascii=False)
print("Възстановени:", added)
