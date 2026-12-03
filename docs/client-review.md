# Client code review (code written with another AI tool)

Date: 2026-12-03
Reviewed commit: `46c43ec` (branch `whisper-threads`)
Type: read-only review. No app code was changed. No tests were added.
Against: `product.md`, `safety-and-claims.md`, `tech.md`, and the `rooms-and-expiry` and `room-limit` specs.

## Scope

| Area | Files |
|---|---|
| Sign-in, onboarding, age band | `src/hooks/useSession.ts`, `src/lib/account.ts`, `src/lib/ageBand.ts`, `src/pages/OnboardingPage.tsx`, `src/components/AuthGate.tsx` |
| Rooms client | `src/pages/HomePage.tsx`, `src/components/RoomCard.tsx`, `SortTabs.tsx`, `CreateRoomSheet.tsx`, `src/lib/rooms.ts`, `roomSlots.ts`, `discoveryUtils.ts`, `discoveryQuery.ts`, `roomData.ts`, `roomUtils.ts`, `roomTitle.ts` |
| Room screen | `src/pages/RoomPage.tsx`, `src/components/MessageList.tsx`, `MessageItem.tsx`, `MessageComposer.tsx`, `src/lib/sendMessage.ts`, `messageUtils.ts`, `messageData.ts` |
| Listeners | `src/hooks/useRooms.ts`, `useRoom.ts`, `useMessages.ts`, `useProfiles.ts` |
| Profile editing | `src/components/ProfileSheet.tsx`, `src/lib/profileEdit.ts`, `profileApi.ts`, `username.ts`, `avatar.ts`, `src/components/Avatar.tsx` |
| Demo mode | `src/components/DemoTools.tsx`, `src/lib/demoData.ts`, the demo branch in `RoomPage.tsx` |
| Service worker, App Check | `public/sw.js`, `public/manifest.webmanifest`, `src/main.tsx`, `src/lib/firebase.ts`, `.env.example`, `.gitignore` |

Read only for comparison: `firestore.rules` (users, publicProfiles, rooms, messages, participants).
Out of scope: Ghost-Mode (see `docs/ghost-mode-review.md`) and the whisper client.

## Method

- Read every file above and traced each write, listener and error message to the screen.
- Compared the client with the matching rules in `firestore.rules` and with the specs.
- Mapped each invariant to the existing tests by reading them. I did not run the app or the test suite for this review.
- Searched the repo and its history for the debug token value (without printing it): 0 tracked files, 0 commits.
- Scanned the scope files for the banned claims in `safety-and-claims.md` and for any mention of the age cutoff.
- Not checked: behaviour in a browser, the live Firebase project, App Check enforcement, and the deployed service worker.

## Invariants

| # | Invariant | Result | Evidence | Existing test |
|---|---|---|---|---|
| 1 | Onboarding stores only an age band, never a date of birth, and the age screen does not hint at the cutoff | **FAIL.** Storage passes. The screen states the cutoff (C-1) | Storage: `ageBand.ts:3-14` turns the date into a band and keeps nothing. `OnboardingPage.tsx:60, 69` passes only the band on. `account.ts:19-20` writes `{ createdAt, ageBandLabel }` and `{ username, avatarSeed }`. Hint: `OnboardingPage.tsx:140` says "Volubly is for ages 13 and over", and the block screen at `:82` says "aged 13 and over" | Band maths: `ageBand.test.ts:7-59`. The screen and the payload have no test |
| 2 | The client never tries to change a stored age band | **PASS** (one edge case, C-9) | The only write of `ageBandLabel` is the create batch at `account.ts:19`. `profileApi.ts:7` writes only `username` and `avatarSeed`. `useSession.ts:56` only reads it. The rules also refuse a change (`firestore.rules:407-411`) | No client test. A source check like `demoBoundary.test.ts` would pin it (T4) |
| 3 | Under-13 accounts see no whisper UI, and room lists only show rooms their band may read | **PASS** | Whispers: `WhispersLink.tsx:60`, `MessageList.tsx:89` with `whisperInbox.ts:90-104`, `WhisperPage.tsx:279`, `WhispersPage.tsx:198`. Rooms: the query carries the maturity filter (`discoveryUtils.ts:6-20, 34-40`, `discoveryQuery.ts:5-7`, `useRooms.ts:22`), the create sheet offers only allowed labels (`CreateRoomSheet.tsx:31`), and a refused room opens as "ended" (`useRoom.ts:29`). New under-13 accounts are not accepted at all (`OnboardingPage.tsx:11, 62`) | `whisperInbox.test.ts:122-140`, `WhispersLink.test.tsx:40`, `MessageList.test.tsx:63`, `RoomPage.header.test.tsx:140`, `WhisperPage.test.tsx:338`, `WhispersPage.test.tsx:130`, `discoveryUtils.test.ts:35-52, 65-69`. `buildDiscoveryQuery` itself has no test |
| 4 | Creating a room writes the room and a slot in one batch; hitting the 2-room limit shows a plain message | **PASS for the batch and the limit message.** The message also shows for other refusals (C-3) | One batch with both writes: `rooms.ts:42-58`, committed at `:60`. Both slots busy: `rooms.ts:36`, `roomSlots.ts:24-36`. Message: `CreateRoomSheet.tsx:62-63` ("You already have 2 live rooms. You can start another when one of them closes.") | `roomSlots.test.ts:8-30` (slot logic). `tests/rules/roomLimit.test.ts` proves the rules need both writes together. `createRoom` and the sheet have no test |
| 5 | Sending writes the message, rate limit (and participant on first post) in one batch, with unique IDs; no send after a room closes; the new-account link rule is explained plainly | **PASS** (small issues C-5, C-8) | One batch of 4 writes on a first post, 2 later: `sendMessage.ts:38-59`. ID made once per draft and kept for retries: `MessageComposer.tsx:69, 85, 121`. A retry that is refused is read back and treated as sent: `sendMessage.ts:63-72`, `messageUtils.ts:69-81`. Closed room: `messageUtils.ts:38`, and the screen is replaced at `RoomPage.tsx:175`. Link rule: `messageUtils.ts:40, 54-55` ("New accounts can't post links during their first hour.") | `messageUtils.test.ts:24-68`. The batch in `sendMessage.ts` has no test. No emulator test covers the message rules (see Missing tests) |
| 6 | Demo mode writes nothing to Firestore | **PASS for simulated messages. FAIL as worded**: the composer in a demo room still writes real messages (C-6) | Simulated messages live in component state: `RoomPage.tsx:58, 130-134`. Neither demo file touches Firebase. The composer is rendered in demo rooms (`RoomPage.tsx:138-147`) and `DemoTools.tsx:23-25` says real messages still go through | `demoBoundary.test.ts:19-44` (source check that the demo files and `RoomPage.tsx` have no write call) |
| 7 | Every Firestore listener unsubscribes on unmount | **PASS** | `useRooms.ts:23`, `useRoom.ts:18`, `useMessages.ts:19` each return the `onSnapshot` unsubscribe. `useSession.ts:34, 64-67` unsubscribes the auth listener and ignores a late result. `useProfiles.ts` uses `getDoc`, not a listener. Whisper listeners go through `useSubscription` (reviewed earlier) | `useSubscription.test.tsx` covers the whisper hooks only. No test for `useRooms`, `useRoom`, `useMessages` or `useSession` |
| 8 | The service worker only handles same-origin requests and never caches Firebase or other sites | **PASS** (hardening C-7) | `sw.js:20` ignores non-GET. `sw.js:21` returns before `respondWith` for any other origin, so Firebase, reCAPTCHA and Google calls never reach the cache. Registered in production builds only: `main.tsx:16` | No test |
| 9 | The App Check debug token is only used in development; nothing secret is in the build | **PASS** | Token read only inside `if (import.meta.env.DEV)`: `firebase.ts:24-27`. Production uses reCAPTCHA Enterprise: `:29-39`. `.env`, `.env.local` and `.env.*` are ignored (`.gitignore`), only `.env.example` (empty values) is tracked. The token value is in 0 tracked files and 0 commits. The Firebase web config values are public identifiers, not secrets. The last built-files check found the token in 0 of 16 files | No automated test. The check is manual (recorded in `docs/build-log.md`). See T10 |
| 10 | Public profiles hold only username and avatar | **PASS for what the client writes and the rules allow.** The username content is only checked in the client (C-2) | `account.ts:20`, `profileApi.ts:7`, `types/index.ts:54-58`. Rules allow only those two keys: `firestore.rules:383, 391`. The avatar seed is only hashed into traits, never put into markup (`avatar.ts:73-93`, `Avatar.tsx`) | `profileEdit.test.ts:8-60` (name rules). No test for the payload or the rules |
| 11 | Error messages are plain and never expose rule internals | **PASS** (one misleading message, C-3, and a generic one, C-8) | Users only see fixed sentences: `useSession.ts:30`, `useRooms.ts:33-38`, `useRoom.ts:31`, `useMessages.ts:30`, `messageUtils.ts:44-61`, `CreateRoomSheet.tsx:63-66`, `ProfileSheet.tsx:61`, `OnboardingPage.tsx:73`. Raw errors go to the console only | `messageUtils.test.ts:42-46` |
| 12 | All user-facing wording passes `safety-and-claims.md` | **FAIL** (C-1 only). No banned claim found | I found none of: end-to-end, RAM only, zero logs, IP masked, 100%, hardware verified, child-safe, no algorithm, or a latency figure. Failure: the age screen names the cutoff (`OnboardingPage.tsx:82, 140`). Honest wording seen and kept: "Your account lives in this browser" (`:159`), "not a guarantee" (`profileEdit.ts:4`), "SIMULATED" labels (`MessageItem.tsx:70-72`, `DemoTools.tsx:19`) | `ghostWording.test.ts` scans the Ghost-Mode files only. No scan covers these files |

## Bugs

None of these is fixed. Suggested fixes only.

| ID | Severity | Where | Problem | Suggested fix |
|---|---|---|---|---|
| C-1 | Medium | `OnboardingPage.tsx:82, 140` | `safety-and-claims.md` says the age screen must be neutral and must not hint at the cutoff. The form says "for ages 13 and over", and the blocked screen says "aged 13 and over". Someone under 13 is told the age to enter next time. (The README says the same on line 15. You chose to leave that line.) | Form text: "We use your date of birth once to set up your account. We keep an age group, not the date." Blocked screen: only the heading, "We can't create an account for you right now." |
| C-2 | Medium | `firestore.rules:379-398`, `username.ts:4-28` | The username rules (3 to 20 letters, digits and underscores, not a reserved name) exist only in the client. The rules accept any string of 1 to 30 characters, so a modified client can use "admin", spaces or a link as a name. The name-change wait is also only in the browser (`profileEdit.ts:48-65`). The code says so honestly. | In the rules, require `username.matches('^[A-Za-z0-9_]{3,20}$')`. A reserved list can be added with `username.lower()`. Keep the client check for the plain messages. |
| C-3 | Medium | `rooms.ts:41-67`, `CreateRoomSheet.tsx:62-63` | Every `permission-denied` on both slots ends as `RoomLimitError`, so the person is told they already have 2 rooms. The rules also refuse a room when this device's clock is more than about an hour off, because `expiresAt` must fall 24 to 26 hours after server time (`rooms.ts:39`, `firestore.rules:431-432`). That person sees a false limit message and cannot start a room. | After both attempts are denied, re-read the two slots. If either is free, show "We couldn't start the room. Check that your device's date and time are correct." and keep the limit message only when both are busy. |
| C-4 | Low | `discoveryUtils.ts:53` | `product.md` says only accounts past probation count toward "busiest". The sort uses the raw `postingParticipantCount`, so new accounts count. The spec's Property 6 says raw count, so the spec and the steering disagree. The count is written by the client (`sendMessage.ts:48`), so the rules cannot tell new accounts from old ones. | Decide which wins. Either change the steering to "most posts" and say so on the tab, or record that this cannot be done in rules alone. |
| C-5 | Low | `messageUtils.ts:34-42`, `firestore.rules:491` | `safety-and-claims.md` says new accounts get a lower message rate and no links. Only the link rule exists, in the spec, the rules and the client. A new account sends at the normal rate (1 per 3 seconds). | Add a probation interval to the spec, rules and `preCheckSend`, or reword the steering. |
| C-6 | Low | `RoomPage.tsx:138-147`, `DemoTools.tsx:23-25` | In a demo room the simulated messages stay on screen, but the composer sends real messages to the real room and counts the person as a poster. The banner says so, but "demo mode writes nothing" is not true for the composer. | Decide: leave it (the banner is honest), or turn the composer off in demo rooms. |
| C-7 | Low | `sw.js:23-37` | (a) `cache.put` is not awaited and not inside `event.waitUntil`, so the worker can stop first and a failed put (for example a partial 206 response) is an unhandled rejection. (b) Same-origin Hosting paths such as `/__/auth/...` are cached too. (c) Cached files are only removed when `CACHE` changes, so old hashed files pile up. None of these touches Firebase calls. | Skip paths that start with `/__/`, wrap the put in `event.waitUntil(...).catch(...)`, and keep only the current build's files (or version the cache name per build). |
| C-8 | Low | `sendMessage.ts:74-75`, `MessageComposer.tsx:69` | Any error other than `permission-denied` is reported as "You seem to be offline", also for `unavailable`, `resource-exhausted` or an expired sign-in. `crypto.randomUUID()` is called after `setBusy(true)`, so on a browser without it the Send button stays disabled. | Map other errors to a short generic "Your message wasn't sent. Please try again." and call `randomUUID` before `setBusy`, or fall back to a random string. |
| C-9 | Info | `useSession.ts:48`, `account.ts:19` | If `users/{uid}` exists but `publicProfiles/{uid}` does not, the app shows onboarding and `createAccount` writes `users/{uid}` again with whatever band was typed. If that differs, the rules refuse and the person sees "couldn't create your account" on every try. The batch makes this state unlikely. | When the user document exists, create only the profile and keep the stored band. |
| C-10 | Info | `useProfiles.ts:8, 34`, `ProfileSheet.tsx:147` | The profile cache never refreshes during a page session, and a failed read is cached as "no profile" until reload, so a name shows as "Unknown". The sheet says others see a change "the next time they open the room", but in practice they see it after a reload. | Do not cache failures, and either add a short expiry to cached profiles or change the sentence to "after they reload". |
| C-11 | Info | `OnboardingPage.tsx:12-27` | The sign-up block for a child is a flag in `localStorage`. Clearing the browser's data, or using another browser, lets the person try again with a different date. The code calls it best effort. `product.md` already says self-declared age can be false. | No fix needed. Keep saying it plainly in the docs. |

## Observations (not in the 12 checks)

- `product.md` says under-18 accounts get "stricter filters". I found no age-dependent filter in the reader check or the sender check. Age only changes room visibility and whispers.
- The Home try-it card shows its whisper step to everyone, including accounts that have no whisper UI. You chose to keep this.
- There is no username uniqueness. Two people can use the same name. The reader check does not depend on it.

## Missing tests (proposed, not written)

The project has `@testing-library/react`, `jsdom`, `vitest`, `fast-check` and the Firebase emulator. I found no emulator tests for the rooms rules (age matrix, expiry, probation links, the message batch, `publicProfiles` shape). The `rooms-and-expiry` spec lists them (for example `Age_Visibility_Rules`, `Probation_Link_Block`), but `tests/rules/` has only the room limit, a smoke test and the whisper suites.

| ID | File | What it proves | Today |
|---|---|---|---|
| T1 | `src/pages/__tests__/OnboardingPage.test.tsx` | The form and the blocked screen contain no age number, "aged", or "13" | Fails until C-1 is fixed |
| T2 | same file, with `account.ts` mocked | Filling in a date of birth calls `createAccount` with a band and no date. The batch payloads contain only the allowed keys (property test over dates) | Passes |
| T3 | `src/lib/__tests__/account.test.ts` | `createAccount` writes `{ createdAt, ageBandLabel }` and `{ username, avatarSeed }` in one batch | Passes |
| T4 | `src/lib/__tests__/ageBandWrites.test.ts` | Source check: no file under `src/` except `account.ts` writes `ageBandLabel` | Passes |
| T5 | `src/lib/__tests__/rooms.test.ts` | `createRoom` commits one batch with the room and one slot. Both slots busy: no commit and `RoomLimitError`. One slot denied: the other is tried | Passes |
| T6 | `src/components/__tests__/CreateRoomSheet.test.tsx` | A limit error shows the plain limit message. A denial with a free slot does not say "2 live rooms" | Second case fails until C-3 is fixed |
| T7 | `src/lib/__tests__/sendMessage.test.ts` | First post: 4 writes. Later: 2 writes. A refused retry whose message exists returns `already_sent`. An expired room commits nothing | Passes |
| T8 | `src/hooks/__tests__/listeners.test.tsx` | `useRooms`, `useRoom`, `useMessages` and `useSession` call their unsubscribe on unmount and on a changed argument | Passes |
| T9 | `public/__tests__/sw.test.ts` (runs `sw.js` in a VM with fake globals) | Cross-origin GET and any POST are ignored. A same-origin GET is answered. `/__/` paths are skipped | The last case fails until C-7 is fixed |
| T10 | `src/lib/__tests__/appCheck.test.ts` | With `DEV` false, `firebase.ts` does not set the debug flag. With `DEV` true, it does | Passes |
| T11 | `src/__tests__/clientWording.test.ts` | Extends the `ghostWording.test.ts` scan to the files in this review | Passes today. Add a no-number rule for the onboarding file after C-1 |
| T12 | `tests/rules/rooms.test.ts` (emulator) | The age matrix on room read, list and create. Expiry. Probation links. The message batch. `publicProfiles` shape and username format | Username format fails until C-2 is fixed |
| T13 | `src/hooks/__tests__/useProfiles.test.tsx` | A failed read is not cached as "no profile" | Fails until C-10 is fixed |

I suggest T2 to T5, T7, T8, T10 and T11 first. They pass today and pin the rules. T1, T6, T9, T12 and T13 should come with their fixes.

## Status after fixes (2026-12-03)

The tables above are the review as first written. This section records what changed afterwards. Three findings were fixed, one commit each. The other eight are open.

### Findings

| ID | Status | Commit | What changed |
|---|---|---|---|
| C-1 | Fixed | `8726b41` | The sign-up form now says "We use your date of birth once to set up your account. We keep an age group, not the date." The refusal screen keeps its title and says only "Thanks for stopping by." Neither screen shows an age number. Test T1 (`OnboardingPage.test.tsx`) reads the visible text of both screens and fails if it contains "13"; it failed before the change. The README still says "ages 13 and over" in step 1 of the Try-it list, by decision |
| C-2 | Fixed, with one limit | `eaa0f5a` | `firestore.rules`: creating or updating `publicProfiles` also needs `username.matches('^[A-Za-z0-9_]{3,20}$')`. Emulator tests in `tests/rules/publicProfiles.test.ts` (9 tests): a valid name passes, 3 and 20 characters pass, "ab", 21 characters, "bad name!", a name with a space and a name with a dot are refused, on create and on update. The emulator suite is now 287 tests. Limit: **reserved names (admin, moderator, ...) are still checked in the client only** (`username.ts`). The rules do not have that list. The rules change is committed but **not deployed**: the live project still has the old rule until `firebase deploy --only firestore:rules` is run |
| C-3 | Open | none | A refused room is still reported as the 2-room limit |
| C-4 | Open | none | "Busiest" still counts all posters. Steering and spec still disagree |
| C-5 | Open | none | No lower message rate for new accounts |
| C-6 | Fixed as wording only | `50c0cb2` | The demo banner now says "simulated messages stay on your screen, but anything you type yourself is sent to the real room", and the README step 6 says the same. The composer in a demo room still writes real messages. Test: `DemoTools.test.tsx` |
| C-7 | Open | none | Service worker hardening |
| C-8 | Open | none | Other errors still reported as "offline" |
| C-9 | Open | none | Partial-account edge case |
| C-10 | Open | none | Profile cache never refreshes |
| C-11 | Open, no fix needed | none | Browser-only sign-up block |

### Invariants now

| # | Now | Why |
|---|---|---|
| 1 | PASS | C-1 fixed. Storage covered by T2, T3 and T4 |
| 2 | PASS | Now pinned by T4 (only `account.ts` writes `ageBandLabel`) |
| 3 | PASS | Unchanged |
| 4 | PASS, with C-3 open | The batch is now covered by T5 (`rooms.test.ts`) |
| 5 | PASS, with C-5 and C-8 open | Now covered by T7 (`sendMessage.test.ts`) |
| 6 | PASS for simulated messages. Still FAIL as worded | The composer in a demo room still writes real messages. The banner and README now say so (C-6) |
| 7 | PASS | Now covered by T8 (`listeners.test.tsx`) for `useRooms`, `useRoom`, `useMessages` and `useSession` |
| 8 | PASS, with C-7 open | Unchanged. No test yet (T9 comes with the C-7 fix) |
| 9 | PASS | Now covered by T10 (`appCheck.test.ts`) |
| 10 | PASS | The rules now check the username format (C-2). Reserved names stay client-only |
| 11 | PASS, with C-3 and C-8 open | Unchanged |
| 12 | PASS | C-1 fixed. T11 (`clientWording.test.ts`) scans the files in this review |

### Tests added

| ID | Commit | File |
|---|---|---|
| T1 | `8726b41` | `src/pages/__tests__/OnboardingPage.test.tsx` |
| T2 | `a12d114` | `src/pages/__tests__/OnboardingSubmit.test.tsx` |
| T3 | `a12d114` | `src/lib/__tests__/account.test.ts` |
| T4 | `a12d114` | `src/lib/__tests__/ageBandWrites.test.ts` |
| T5 | `a12d114` | `src/lib/__tests__/rooms.test.ts` |
| T7 | `a12d114` | `src/lib/__tests__/sendMessage.test.ts` |
| T8 | `a12d114` | `src/hooks/__tests__/listeners.test.tsx` |
| T10 | `a12d114` | `src/lib/__tests__/appCheck.test.ts` |
| T11 | `a12d114` | `src/lib/__tests__/clientWording.test.ts` |
| T12 (part) | `eaa0f5a` | `tests/rules/publicProfiles.test.ts`. The rest of T12 (age matrix, expiry, probation links, the message batch) is still missing |
| (extra) | `50c0cb2` | `src/components/__tests__/DemoTools.test.tsx` |
| T6, T9, T13 | not added | They need the C-3, C-7 and C-10 fixes first |

T2, T3, T4, T5, T7, T8 and T10 and T11 passed on first run, so I broke the code on purpose and each test failed: the profile payload gained a field (T3), a busy slot was offered (T5), the participant was written on every post (T7), the room listener was not returned (T8), the debug flag was set in every build (T10), the date of birth was passed to the account writer (T2), the profile update tried to write the age band (T4), and a banned phrase was added to a scanned file (T11). My first attempt for T5 removed the limit check, and the tests still passed because the code falls through to the same error, so I replaced it with the busy-slot change. Each file was restored afterwards.
