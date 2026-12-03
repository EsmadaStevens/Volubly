# Ghost-Mode code review

Date: 2026-12-03
Reviewed commit: `2088774` (branch `whisper-threads`)
Type: read-only review. No app code was changed. No tests were added.

## Scope

The send check, the reader check, routing between on-device and cloud, redaction, catch-up, the inference queue and log, Delay Shield, and their screens.

| Area | Files |
|---|---|
| Send check | `src/hooks/useGhostCheck.ts`, `src/lib/draftCheck.ts`, `src/components/MessageComposer.tsx`, `src/components/ReviewPanel.tsx` |
| Reader check | `src/hooks/useMessageGuard.ts`, `src/lib/messageGuard.ts`, `src/components/MessageItem.tsx` |
| Routing and SDK calls | `src/lib/draftCheck.ts` (`chooseRoute`), `src/lib/ai.ts`, `src/lib/checkDeps.ts` |
| Redaction | `src/lib/redact.ts` |
| Catch-up | `src/lib/catchUp.ts`, `src/components/CatchUpBar.tsx` |
| Queue and log | `src/lib/inferenceQueue.ts`, `src/lib/inferenceLog.ts`, `src/lib/inferenceView.ts`, `src/components/GhostStatus.tsx` |
| Delay Shield | `src/lib/spoiler.ts`, `src/hooks/useDelayShield.ts`, `src/components/DelayControl.tsx` |
| Also found while tracing AI calls | `src/spike/AiSpike.tsx`, `src/App.tsx` |

Out of scope: Firestore rules, whisper rules, the rooms client.

## Method

- Read every file above and followed each call to `generate()` / `getGenerativeModel` back to its caller.
- Searched `src/` for every use of `getGenerativeModel`, `InferenceMode`, `generateContent`, `checkDraft`, `runCatchUp` and `chooseRoute`.
- Mapped each invariant to the existing tests by reading them. I did not run the app or the test suite for this review. The one thing I ran was a copy of the password regex from `redact.ts` in Node, to confirm the gap in G-3.
- Scanned the scope files for the banned claims in `safety-and-claims.md` and read all user-facing Ghost-Mode strings.
- Not checked: any behaviour in a browser, the real Chrome on-device model, and the real cloud route.

## Invariants

| # | Invariant | Result | Evidence | Existing test |
|---|---|---|---|---|
| 1 | The reader check never sends other people's messages to a cloud model, whatever the consent or connection | **PASS** | `useMessageGuard.ts:26` runs only when the device is ready. `:35` hard-codes `{ use: 'on_device' }` with `'read_check'`. `GhostStatus.tsx:92-96` says the same to the user. `checkDraft` itself does not refuse `cloud` for a `read_check` (`draftCheck.ts:88-93`), so the rule rests on that one call site (G-9) | No test. `useMessageGuard` has none. `draftCheck.test.ts:50-60` covers consent for the send route only |
| 2 | A draft goes to the cloud only with consent, and only after phone numbers, emails, passwords and keys are redacted | **FAIL.** The flow is right. Redaction misses some natural wording (G-3) | Consent: `draftCheck.ts:41`, `useGhostCheck.ts:85-89` (reads the current consent). Redaction first: `useGhostCheck.ts:83` then `:90` passes `redaction.redacted`. Gap: `redact.ts:73` needs "is", ":" or "=" after "password" or "pin" | Consent: `draftCheck.test.ts:45-49` and the property at `:50-60`. Redaction: `redact.test.ts:8-40, 58-80`. The order (redact, then model) has no test |
| 3 | Catch-up uses the cloud only after Allow, with names replaced (P1, P2) and restored on the device | **FAIL.** Gating and labels are right. `@name` mentions inside message text reach the cloud with the real name (G-2) | Tap required: `CatchUpBar.tsx:62-64` (plan `cloud` opens the consent card), `:97` is the only call to `run('cloud', ...)`. Labels: `catchUp.ts:57-61, 89, 109-119`. Restore on device: `catchUp.ts:76-84, 191`. Names never in the prompt: `catchUp.ts:50`. Redaction of the body: `catchUp.ts:89` | Plan: `catchUp.test.ts:9-38`. Prompt labels and redaction: `:46-57`. Restore: `:139-170`. The tap gate in `CatchUpBar` has no test |
| 4 | Plain code picks the route (ONLY_ON_DEVICE / ONLY_IN_CLOUD). No automatic fallback | **FAIL.** The Ghost-Mode code passes. A leftover test page breaks it (G-1). `chooseRoute` also treats an unknown device as "no model" (G-4) | `ai.ts:37-43` only uses `ONLY_ON_DEVICE` or `ONLY_IN_CLOUD`. No retry on another route after an error or timeout: `draftCheck.ts:139-143`, `catchUp.ts:185-188`. Breaks it: `AiSpike.tsx:10, 65-66` uses `PREFER_ON_DEVICE`, and `App.tsx:14-21` serves it at `/#spike` before the sign-in gate | `draftCheck.test.ts:41-60` for the route choice. `:101-115` checks a timeout and an error give no verdict. Nothing asserts a single SDK call per check |
| 5 | A timeout, busy model or missing model is shown as "not checked", never "safe" | **PASS** | Outcomes: `draftCheck.ts:97-100, 129-133, 139-143, 147-150`. Counted as not checked: `inferenceLog.ts:36-37, 94-96`. Words: `inferenceView.ts:30-39, 84`. Panel: `GhostStatus.tsx:116, 136`. Send notice: `MessageComposer.tsx:112` (not shown for "unavailable", see G-10). No string in scope says "safe" or "verified" | `draftCheck.test.ts:156-166, 181-186`, `inferenceView.test.ts:40-47, 69-80` |
| 6 | Every AI call is logged in Inference activity with route, purpose, time and result | **FAIL (minor).** The warm-up call and the `/#spike` page are not logged (G-7, G-1) | Logged: `draftCheck.ts:98, 131, 141, 148, 151`, `catchUp.ts:177, 186, 194, 197`. Event fields: `inferenceLog.ts:24-34`. Not logged: `checkDeps.ts:44` (warm-up, commented as intended), `AiSpike.tsx:66` | `draftCheck.test.ts:133-185` (every branch of `checkDraft`), `catchUp.test.ts:105-137`. Nothing proves no call path bypasses the log |
| 7 | All user-facing Ghost-Mode wording passes `safety-and-claims.md` | **FAIL (two inaccurate sentences, no banned phrase).** I found none of: end-to-end, RAM only, zero logs, IP masked, 100%, hardware verified, child-safe, no algorithm, or a latency figure | Inaccurate: `GhostStatus.tsx:92-96` (G-5), `ReviewPanel.tsx:28-30` (G-6). Not built: the steering rule that sharing your own number prompts differently from sharing someone else's (G-8) | `ReviewPanel.test.tsx`, `MessageItem.test.tsx:25-50` check some wording. No test scans the Ghost-Mode files for banned claims |
| 8 | For the flags (send and reader checks), the model only returns a category and code writes every sentence the user sees | **PASS** | One allowed word, anything else rejected: `draftCheck.ts:8, 30-33, 146-150`. Sentences written in code: `draftCheck.ts:11-17`, `messageGuard.ts:6-21, 56-58`, `ReviewPanel.tsx:33`. Catch-up shows model-written text: `catchUp.ts:122-127, 191`, `CatchUpBar.tsx:122-125`, filtered by redaction, a 220-character cap and `dropInvented`, and labelled "AI summaries can be wrong" (`CatchUpBar.tsx:127`) | `draftCheck.test.ts:6-26`, `messageGuard.test.ts:26-43`, `ReviewPanel.test.tsx:17`, `catchUp.test.ts:70-90, 212-240` |

**Note on invariants 1 and 8.** As first written, both were stricter than the product, so they were reworded (decision, 2026-12-03). Invariant 1 now covers the reader check only, and invariant 8 covers the flags only. Catch-up is a separate feature: after the user taps "Send to cloud this time" it sends other people's messages to the cloud, and the model writes the summary text. Its rules are invariant 3 and the findings G-2 and G-5.

Delay Shield (`spoiler.ts`, `useDelayShield.ts`): plain code, no AI call, so invariants 1 to 6 do not apply. It holds only other people's messages (`useDelayShield.ts:37`) and catch-up leaves held messages out (`CatchUpBar.tsx:55`). Tests: `spoiler.test.ts` for the word list and timing. The hook has no test.

Queue (`inferenceQueue.ts`): no defect found. Order is send, then catch-up, then read (`:14, 62`). Reader jobs wait a short time and are then dropped (`:56-60`). A rejected job resolves as not run (`:43-46`). Tests: `inferenceQueue.test.ts:22-114`.

## Bugs

None of these is fixed. Suggested fixes only.

| ID | Severity | Where | Problem | Suggested fix |
|---|---|---|---|---|
| G-1 | Medium | `App.tsx:14-21`, `AiSpike.tsx:10, 65-66, 16` | The day-1 spike page is served at `/#spike` to anyone, before the sign-in gate. It runs `PREFER_ON_DEVICE` (which can fall back to the cloud by itself), sends any text typed in the box, is not logged, and has no consent step. Its default prompt asks for "SAFE or RISKY". | Remove the route and the file (its own comment says to delete it), or only serve it when `import.meta.env.DEV` is true. |
| G-2 | Medium | `catchUp.ts:87-98` | Names are replaced only by sender. A message like `@alice you are right` keeps "alice" when it goes to the cloud. The composer offers `@` mentions, so this is common. | Before building the prompt, replace each known sender name written as `@name` with that sender's P-label, and restore it with the existing `restoreNames`. Names of people who did not write a message in the batch cannot be matched, so say so in the consent text or accept it. |
| G-3 | Medium | `redact.ts:73` | A password or PIN is only hidden when "is", ":" or "=" follows the word. `my password hunter2` and `pin 4821` pass through unchanged (checked with the same regex in Node). They would reach the cloud route and the room. | Allow an optional separator, limited to a short token that has a digit or is not a common word, to keep false positives low. Add the cases to `redact.test.ts`. |
| G-4 | Low | `draftCheck.ts:41`, `inferenceLog.ts:64`, `useGhostCheck.ts:36-38` | The device state starts as `unknown` until the availability call returns. With cloud consent saved and a connection, `chooseRoute` returns `cloud` for `unknown`, so a send in that first moment can go to the cloud even when the device has a ready model. Only affects people who ticked the box. | Return `none` ("still checking this device") for `unknown`, or wait for `deviceAvailability()` in `review()`. |
| G-5 | Low | `GhostStatus.tsx:92-96` | Says the cloud check "applies only to what you send, never to what you read". Catch-up can send what you read to the cloud after you tap. | Say: "The cloud check applies only to your draft. A catch-up uses the cloud only when you tap 'Send to cloud this time'." |
| G-6 | Low | `ReviewPanel.tsx:28-30` | "Everyone in the room would see it" is also shown in a whisper, which has two people. | Pass a word for the audience into `ReviewPanel` (room or whisper), or use "The other people here would see it". |
| G-7 | Low | `checkDeps.ts:39-52` | The warm-up call to the model is not in Inference activity. It carries no message text and is commented as intended, but it is an AI call. | Either log it as a fourth purpose, or change the invariant to "every call that carries user text". |
| G-8 | Low | `ReviewPanel.tsx:26-31`, `safety-and-claims.md` | The steering says the prompt for sharing your own phone number differs from sharing someone else's. Both use one sentence. Code cannot tell them apart, so this needs a design choice. | Add a neutral second line, for example "If this is your own number, check you want it public." |
| G-9 | Info | `draftCheck.ts:88-113`, `catchUp.ts:138-164` | The rules (no cloud for a reader check, redact before the cloud, consent before a cloud catch-up) sit in the callers. A new caller could break them. | Make `checkDraft` refuse `cloud` for `read_check`, redact inside it, and make `runCatchUp('cloud', ...)` take an explicit consent flag. |
| G-10 | Info | `MessageComposer.tsx:112` | The "Sent without the AI check" notice shows for timeout, error, unclear and busy, but not for "unavailable". The person sees it only in the panel and the pill. | Leave it if the quiet path is wanted on phones. Otherwise show a short notice once per session. |

## Missing tests (proposed, not written)

Tests need your approval before I add them. The project already has `@testing-library/react`, `jsdom`, `vitest` and `fast-check`.

| ID | File | What it proves | Today |
|---|---|---|---|
| T1 | `src/lib/__tests__/draftCheck.test.ts` | Property: `chooseRoute` returns `cloud` only when consent is on, online, and device is not `ready`. Also pins that `unknown` plus consent must not be `cloud` | Passes for all but `unknown`. The `unknown` case fails now (G-4), so add it after the fix, or as `it.fails` |
| T2 | `src/hooks/__tests__/useMessageGuard.test.tsx` | With consent saved and online, every model call from the reader hook uses `on_device` and `read_check`, only when the device is ready, and never for your own messages | Passes |
| T3 | `src/hooks/__tests__/useGhostCheck.test.tsx` | Property: for a draft with a generated phone number, email, key or `password is x`, the prompt given to `generate` contains none of them, and `generate` is not called when consent is off | Passes |
| T4 | `src/components/__tests__/CatchUpBar.test.tsx` | "Catch me up" on 40 or more messages online never calls `generate('cloud')`. Only "Send to cloud this time" does. Cancel does not | Passes |
| T5 | `src/lib/__tests__/catchUp.test.ts` | The prompt contains no sender name, including inside `@name` | Fails until G-2 is fixed |
| T6 | `src/lib/__tests__/redact.test.ts` | `my password hunter2` and `pin 4821` are hidden | Fails until G-3 is fixed |
| T7 | `src/lib/__tests__/aiCalls.test.ts` | Every call to `generate` has a matching `record` call (mock `ai.ts`, run send, read and catch-up) | Passes for those three. A fourth case for the warm-up fails (G-7) |
| T8 | `src/__tests__/wording.test.ts` | Reads the Ghost-Mode files and fails on the banned claims from `safety-and-claims.md`, and on "SAFE" as a result word | Passes today |
| T9 | `src/__tests__/spike.test.tsx` | `/#spike` does not render the spike in a production build | Fails until G-1 is fixed |
| T10 | `src/components/__tests__/ReviewPanel.test.tsx` | The audience sentence is correct for a whisper | Fails until G-6 is fixed |

I suggest T1 to T4, T7 (three cases) and T8 first. They pass today and pin the rules. T5, T6, T9 and T10 should come with the fixes.

## Status after fixes (2026-12-03)

The tables above are the review as first written. This section records what changed afterwards. Four findings were fixed, one commit each. G-3 and G-4 were looked at and left as known, not fixed, by decision.

### Findings

| ID | Status | Commit | What changed |
|---|---|---|---|
| G-1 | Fixed | `f835731` | `App.tsx` serves `/#spike` only when `import.meta.env.DEV` is true. In a production build the normal sign-in gate shows. Test T9 (`src/spike/__tests__/spikeRoute.test.tsx`) failed before the change and passes after |
| G-2 | Fixed, with one limit | `71b305b` | New `maskMentions` in `catchUp.ts` swaps `@name` for `@P2` (same code as that person's own messages, any letter case) before the prompt is built. `restoreNames` puts the name back on the device. Limit: only people who wrote one of the messages in the batch, and whose name is known, can be swapped. An `@word` for someone else stays as written. Test T5 added to `catchUp.test.ts`, including a property test over generated usernames |
| G-3 | Open, known | none | `my password hunter2` and `pin 4821` are still not redacted. Not fixed by decision |
| G-4 | Open, known | none | `chooseRoute` still returns `cloud` while the device state is `unknown` and consent is saved. Not fixed by decision |
| G-5 | Fixed | `d0958f6` | The panel now says "The cloud check box covers only your own drafts, never what you read. A catch-up asks you separately before it uses the cloud." Wording only. Tested in `GhostStatus.test.tsx` |
| G-6 | Fixed | `3f59265` | `ReviewPanel` takes `inWhisper`. In a whisper it says "The other person in this whisper would see it." Rooms are unchanged. Tests T10 in `ReviewPanel.test.tsx` and in `MessageComposerReview.test.tsx` (through the real composer) |
| G-7 | Open | none | The warm-up call is still not in Inference activity |
| G-8 | Open | none | No separate prompt for your own phone number |
| G-9 | Open | none | `checkDraft` and `runCatchUp` still rely on their callers for the route, redaction and consent rules. The new tests T2, T3 and T4 pin the callers instead |
| G-10 | Open | none | No notice at send when no check was available |

### Invariants now

| # | Now | Why |
|---|---|---|
| 1 | PASS | Unchanged. Now covered by T2 |
| 2 | FAIL | G-3 only. The consent and redact-first flow is now covered by T3 |
| 3 | PASS, with the G-2 limit | Tap gate now covered by T4. Labels and mentions covered by `catchUp.test.ts` |
| 4 | FAIL | G-4 only. G-1 is fixed |
| 5 | PASS | Unchanged |
| 6 | FAIL (minor) | G-7 only. The spike page is no longer served in production. T7 covers send, read and catch-up on both routes |
| 7 | PASS for banned claims and for the two inaccurate sentences | G-8 (own-number prompt) is still not built. T8 scans the Ghost-Mode files |
| 8 | PASS | Unchanged |

### Tests added

| ID | Commit | File |
|---|---|---|
| T2 | `49ca0aa` | `src/hooks/__tests__/useMessageGuard.test.tsx` |
| T3 | `49ca0aa` | `src/hooks/__tests__/useGhostCheck.test.tsx` |
| T4 | `49ca0aa` | `src/components/__tests__/CatchUpBar.test.tsx` |
| T7 | `49ca0aa` | `src/lib/__tests__/aiCalls.test.ts` (the warm-up call is not covered, see G-7) |
| T8 | `49ca0aa` | `src/lib/__tests__/ghostWording.test.ts` |
| T5, T9, T10 | with their fixes | see G-2, G-1 and G-6 above |
| T1, T6 | not added | skipped by decision, with G-4 and G-3 |

For T2, T3, T4 and T7 I broke the code on purpose (reader hook asks for the cloud; redaction skipped; catch-up sends without the tap; the log line for a finished check removed) and each test failed, then I restored the code.
