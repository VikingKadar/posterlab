# DeepSeek Harness — START HERE (Posterlab v2.4)

Zero-ambiguity, step-by-step build guide to fix all PR #3 bugs and ship the locked **v2.4** build.

> **Why PR #3 failed audit:** Your local clone was on the old `Initial commit` (`1819f7b`) and never pulled `main` or PR #2. Run **Step 0** first before editing any code.

---

## Step 0 — Sync Your Local Repo (MANDATORY)

```bash
gh auth status
git fetch --all --prune
git switch main && git pull --ff-only
git switch feat/locked-valentine-2027
git merge origin/main   # after PR #2 is merged into main
```

---

## Step 1 — Read the Locked Truth & All 8 Repo-Verified v2.4 Skills

Read `AGENTS.md`, `docs/v23/2-BLUEPRINT.md`, and all 8 canonical v2.4 skills in `.agents/skills/`:
1. `.agents/skills/editorial-ui-components/SKILL.md`
2. `.agents/skills/gemini-2k-portrait-prompts/SKILL.md`
3. `.agents/skills/mobile-cro-trust/SKILL.md`
4. `.agents/skills/hybrid-capi-attribution/SKILL.md`
5. `.agents/skills/launch-ops-and-guardrails/SKILL.md`
6. `.agents/skills/stripe-webhooks-idempotency/SKILL.md`
7. `.agents/skills/r2-storage-qstash-queues/SKILL.md`
8. `.agents/skills/image-pipeline-artelo-3675/SKILL.md`

Tested reference modules (67/67 passing tests) live in `reference/v23/src/` and `reference/v23/tests/v23/`.

---

## Step 2 — Mandatory v2.4 Migration & Bug Fixes

```bash
npm i @google/genai@3.12.0 @upstash/qstash@2.13.0 @upstash/redis@1.41.1 @vercel/blob@3.0.1 posthog-js@1.467.3
npm i -D ioredis
```

1. **Wire `reference/v23/`** into `src/` and `tests/v23/` and fix all 6 PR #3 bug proofs in `tests/v23/pr3-bugs.test.ts` (flip every assertion to the correct production behavior).
2. **Design & Safari `390×664`:** Install/configure Tailwind v4 + `app/globals.css` (`#FAF9F6`, `#1C1C1C`, `#6B2D38`) and `Newsreader` + `Instrument Sans` (replace Instrument Serif + Inter). Ensure headline, price, CTA, and open AI disclosure fit above Safari's bottom bar on `390×664`. Remove uppercase eyebrows and button `→` arrows.
3. **Gemini 2K + `store: false`:** Migrate hardcoded `1K` (including provider types!) to `gemini-nano-banana-3`, `2K` (`1752×2336`), `3:4`, and pass `store: false` on **every** call. Strip EXIF/GPS with `sharp` before storing or sending.
4. **Backend `$164` Support:** Update backend validation and Stripe checkout so all four physical totals (`$99`, `$114`, `$149`, `$164`) succeed end-to-end. Digital checkbox must never be pre-selected.
5. **Hybrid Meta CAPI & Exact Timestamps:** Fix `tracking.ts` so `fbc`/`fbp` `creationTime` uses **13-digit milliseconds (`Date.now()`)** while `event_time` uses **10-digit Unix seconds**. Decouple Meta `Purchase` from Topaz/Artelo with separate per-platform retry status and test-order filtering. Add `ph-no-capture` + `blockSelector` on every customer image.
6. **Launch Ops & Nexus Guardrails:** Implement integer-öre capital controls (`23,000 kr` cumulative ad cap until settled live Stripe bank credit), Jan 22 gate (`0–9 STOP / 10–24 HOLD / 25+ SCALE`), and 75% US Economic Nexus state logging.

---

## Step 3 — Mandatory Verification Gate

```bash
redis-server --port 6390 &   # or: docker run -d -p 6390:6379 redis
npx tsc --noEmit
npx vitest run
npm run build
rg -i archival content/ src/ templates/ || echo "PASS: 0 archival hits"
```

**Hard Guardrails:** Do **NOT** merge PR #3, do **NOT** deploy to production, do **NOT** enable `sk_live_` Stripe, and do **NOT** submit live print orders, customer emails, or ads without Viking's explicit approval.
