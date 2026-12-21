# DeepSeek Harness — START HERE (Posterlab v2.3)

This guide gives DeepSeek a zero-ambiguity, step-by-step path to fix all 6 verified PR #3 bugs and ship the locked **v2.3** build.

> **Why PR #3 failed audit:** Your local clone was still on the old `Initial commit` (`1819f7b`) and never pulled `main` or PR #2. Do **Step 0** first before editing a single line of code.

---

## Step 0 — Sync Your Local Repo (MANDATORY)

```bash
# 1. Verify GitHub auth (Viking runs gh auth login once on Windows)
gh auth status

# 2. Fetch all branches and update main
git fetch --all --prune
git switch main && git pull --ff-only

# 3. Rebase/merge locked v2.3 rules onto your build branch
git switch feat/locked-valentine-2027
git merge origin/main   # after PR #2 is merged into main
# (If working before PR #2 is merged: git merge origin/chore/ai-agents-skills-briefs)
```

---

## Step 1 — Read the Locked Truth & Modular Skills (In This Order)

1. `AGENTS.md` (v2.3 Council-Locked rules — supersedes all earlier plans)
2. `docs/v23/2-BLUEPRINT.md` (exact file map, architecture, and 6 P0 bug proofs)
3. The 5 verified engineering skills in `.agents/skills/`:
   - `.agents/skills/stripe-webhooks-idempotency/SKILL.md`
   - `.agents/skills/r2-storage-qstash-queues/SKILL.md`
   - `.agents/skills/meta-capi-posthog-tracking/SKILL.md`
   - `.agents/skills/image-pipeline-artelo-3675/SKILL.md`
   - `.agents/skills/editorial-design-system-v23/SKILL.md`
4. Tested reference modules in `reference/v23/src/` and `reference/v23/tests/v23/` (already verified at **67/67 passing tests**).

---

## Step 2 — Install Required Packages & Wire Reference Modules

```bash
npm i @google/genai@3.12.0 @upstash/qstash@2.13.0 @upstash/redis@1.41.1 @vercel/blob@3.0.1 posthog-js@1.467.3
npm i -D ioredis
```

Copy the verified modules from `reference/v23/src/` into `src/` and `reference/v23/tests/v23/` into `tests/v23/`, then wire the remaining `BYGG` / `ÄNDRA` routes listed in `docs/v23/2-BLUEPRINT.md`:
- `src/app/api/uploads/route.ts` (direct upload token to private R2/Blob)
- `src/app/api/previews/route.ts` (Turnstile → atomic Lua quota → QStash job, returns `202`)
- `src/app/api/checkout/route.ts` (`assertLiveReady`, save `fbp`/`fbc`/IP/UA, expire stale session)
- `src/app/api/stripe/webhook/route.ts` (replace with `webhook-v2`: verify raw body → save paid order NX → enqueue QStash → `200`)
- `src/app/api/jobs/preview/route.ts` (QStash verify against public URL → `normalizePhoto` EXIF strip → `checkPhoto` → `gemini-nano-banana-3` 2K `store:false` → refund quota on any failure)
- `src/app/api/jobs/fulfill/route.ts` (1: Meta CAPI `Purchase` → 2: Gift Reveal + email → 3: Topaz `3675×4875` persist `topazProcessId` → 4: Artelo after 1h cancellation hold)
- `src/app/api/jobs/alert/route.ts` (QStash `failureCallback` → alert Viking)
- `src/app/api/jobs/artelo-webhook/route.ts` (`x-artelo-signature` HMAC-SHA256 verify)

---

## Step 3 — Apply v2.3 Editorial Design System & Locked Copy

- Apply `app/globals.css` tokens (`#FAF9F6`, `#1C1C1C`, `#6B2D38`) and `Newsreader` + `Instrument Sans`.
- Source ALL customer text from `content/site-copy.json`, `content/faq-schema.json`, and `content/pages/*.md`.
- Include open AI disclosure directly under the buy button; do **NOT** build manual likeness review in MVP.
- Ensure `className="ph-no-capture"` is on every customer photo, preview, and canvas.

---

## Step 4 — Flip All 6 Bug Proofs in `tests/v23/pr3-bugs.test.ts`

Each of the 6 tests in `tests/v23/pr3-bugs.test.ts` proves a real PR #3 bug. As you fix each bug, **flip its assertion to the correct production behavior**.

---

## Step 5 — Mandatory Verification Gate (Before Marking PR #3 Ready)

```bash
# 1. Start local Redis for Lua quota & lock tests
redis-server --port 6390 &   # or: docker run -d -p 6390:6379 redis

# 2. Typecheck, test, and build
npx tsc --noEmit
npx vitest run
npm run build

# 3. FTC Compliance Check — MUST return 0 customer-facing matches
rg -i archival content/ src/ templates/ || echo "PASS: 0 archival hits"
```

**Hard Guardrails:** Do **NOT** merge PR #3, do **NOT** enable `sk_live_` Stripe, and do **NOT** send real customer emails or live Artelo orders without Viking's explicit approval.
