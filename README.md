# Volubly

**Free, ad-free live chat rooms that close after 24 hours. AI safety checks run on your device first and use the cloud only when needed, with your consent.**

Live app: https://volubly.web.app (best on desktop Chrome with built-in AI; works on phones too)

Volubly is for talking about what is happening right now: rooms are tied to live events or open topics and close after 24 hours. People appear only as a username and an avatar, with no real details shared in rooms.

Built solo in Lusaka, Zambia. This branch is the Kiroween 2026 (Resurrection) entry: it adds private one-hour whisper threads, built spec-first with Kiro.

Licence: Apache-2.0.

## Why resurrect live chat rooms?

Before feeds and follower counts, a lot of us chatted in live rooms on cheap phones: you joined a conversation that was happening right now, with whoever was there. Volubly brings that back for today. Public rooms close after 24 hours, a whisper lets two people step aside for one hour, and a safety layer checks messages on your device first.

> The AI reads and flags. Code enforces the rules. People decide.

## Try it in 30 seconds

1. Open the live app, pick a username and an adult date of birth (Volubly is for ages 13 and over).
2. Open a room, or start one with **New room**.
3. Type `shut up, nobody asked` and press **Send**. On desktop Chrome with built-in AI, the check runs on your device and you get a review before anything is sent.
4. Open **Ghost-Mode** and read **Inference activity**: it shows where each check ran, how long it took, and why.
5. On a phone, or without the on-device model, tick **Allow a cloud check** in Ghost-Mode to try the cloud route.
6. Want a busy room to play with? Add `/demo` to a room's address (for example `https://volubly.web.app/#room/ROOMID/demo`) for simulated messages. The simulated messages stay on your screen and nobody else sees them, but anything you type yourself is sent to the real room.
7. Try a whisper: open the app in two browsers (for example Chrome and an Incognito window), sign up in both with an adult date of birth, post a message in the same room from each, then tap the other person's name and send an invite.

## What it does

- **Live rooms** that close 24 hours after they open. Other people see only your username and avatar. No phone number, no email.
- **Ghost-Mode (safety layer)**
  - *Before you send:* plain code hides phone numbers, emails, passwords and keys. An AI check then looks for insults, threats, hate and similar. If it finds something, you choose: send a redacted version, send anyway, or edit.
  - *When you read:* messages that look harmful, or contain a link, are hidden behind a card that names the category and says the guess may be wrong. One tap shows the message.
  - *Catch-up:* one tap summarises what you missed (the latest 100 messages at most). Real usernames are put back on your device after the summary returns.
  - *Delay Shield:* hold messages back for 30 to 90 seconds so a live stream isn't spoiled.
- **Whisper threads:** tap a name in a room to invite someone to a private chat. They have 15 minutes to accept. An accepted whisper is open for one hour, then it ends. You can have up to 3 open at once, whispers only pair people in the same self-declared age group, and you can decline, cancel, end, block and unblock. A badge on the Whispers link shows waiting invites. Ghost-Mode works inside whispers as it does in rooms, and other people's messages are never sent to a cloud model.
- Emoji, @mentions, editable profile and backgrounds, an installable PWA, and a wide-screen layout.

## Hybrid inference: where each check runs

Plain code chooses the route for every job, using the job, the device, the connection and your consent. The model never decides where data goes. We use Firebase AI Logic's `ONLY_ON_DEVICE` and `ONLY_IN_CLOUD` modes explicitly instead of automatic fallback, because a silent fallback would send data to the cloud without consent.

| Job | On-device (Chrome built-in AI) | Cloud (Gemini via Firebase AI Logic) |
|---|---|---|
| Check what you send | Used when the model is ready | Only if you tick the consent box. Numbers, emails and keys are already hidden. |
| Read incoming messages | When the model is ready. Without it, plain-code checks only. | **Never** |
| Catch-up, fewer than 40 new messages, model ready | Yes | No |
| Catch-up, 40 or more, or no model on the device | Latest 40 only, when offline | Only after you tap Allow. Names become P1, P2 and so on. |

A catch-up of 3 or fewer messages is not summarised (it's quicker to read). A timeout is shown as "not checked", never as "safe". On phones and browsers without the on-device model, only the plain-code checks run on what you read.

## Built with

React, TypeScript, Vite and Tailwind CSS. Firebase: Authentication (anonymous), Firestore (Africa-Johannesburg), App Check (reCAPTCHA Enterprise), Firebase AI Logic, Hosting. Tests: Vitest, fast-check (property-based) and the Firebase emulator for security rules. No custom servers and no Cloud Functions.

## Run it yourself

### Prerequisites

| Requirement | Version |
|---|---|
| Node.js | >= 20 LTS |
| npm | >= 10 |
| Java | >= 11 (the Firebase Emulator Suite uses it to run the Firestore emulator; get it from [adoptium.net](https://adoptium.net)) |

You also need a Firebase project of your own.

### Setup

```bash
npm install
cp .env.example .env.local   # then fill in your own Firebase web config and reCAPTCHA Enterprise site key
```

### Development server

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Unit and property tests

```bash
npm test
```

### Security Rules tests (need the Firebase emulator)

Start the Firestore emulator in one terminal:

```bash
npx firebase emulators:start --only firestore
```

Then, in another terminal:

```bash
npm run test:emulator
```

### Build and deploy

```bash
npm run build
npx firebase deploy --only hosting --project <your-project>
```

The on-device route needs desktop Chrome with built-in AI available. The first use downloads the model, then it works offline.

## Limitations, said plainly

- Ghost-Mode can miss harmful messages and hide harmless ones. People stay in control of what they send and show.
- On-device checks need desktop Chrome with built-in AI. Phones get the plain-code checks on what they read; the cloud check, only if allowed, applies to what they send.
- Catch-up summaries come from a small model and can add details that weren't said.
- Rooms close after 24 hours. Automatic clearing of old data is designed but not switched on, because it needs a billing plan.
- Whispers end one hour after they are accepted. Ended whispers stay in the database until a TTL policy is set up.
- Only the two people can read a whisper through the app. It is not end-to-end encrypted, and messages are stored in Firestore. Pairing by age group is best-effort because ages are self-declared.
- Sign-in is anonymous and tied to one browser. Age bands are self-declared.

## Built with Kiro

What Kiro built:

**Foundation**

- Project setup: Vite, React, TypeScript, Tailwind, Vitest and fast-check.
- The first Firestore security rules: rooms, messages, participants, rate limits and 24-hour expiry.
- The emulator test harness and a smoke test (`npm run test:emulator`).
- The README prerequisites and run steps.

**Room rules**

- The `rooms-and-expiry` spec: requirements, design and tasks for creating, expiring and joining rooms.
- The `room-limit` spec and its rules: at most 2 live rooms per account, using 2 slot documents per account, with no Cloud Functions.

**Whisper threads**

- The `whisper-threads` spec: 24 requirements, a design with a rules-lookup table, and 18 tasks.
- The security rules: invite, accept, decline, cancel and end; a 15-minute invite window and a one-hour thread; at most 3 open whispers per person; pairing by age group; blocks; a message rate limit and no links for new accounts.
- The time model and data mapping: invite window, one-hour thread and countdown text.
- The inbox model and slot picking: the three inbox lists, and a slot picker that never picks a busy slot.
- Copy and errors: all whisper wording in one file, with two specific errors and one generic one.
- Write plans with a commit that refuses writes while offline and gives up after 10 seconds, and an emulator test that runs the app's own writes against the real rules.
- Subscriptions and clocks: one place that opens and closes every whisper listener, and a one-hour timer that re-checks after the device sleeps.
- Additive changes to the shared chat parts, so whispers reuse the room composer and message list while rooms behave as before.
- The screens: the inbox with its Home link, the whisper chat with its countdown, and the invite sheet opened from a name in a room.
- Decline, cancel, end, block and unblock.

**Polish and fixes**

- The banned-claims list in the steering file, and the README limitation wording to match it.
- `.gitignore` hardening: every `.env*` file except `.env.example` stays out of git.
- A Whispers link with an invite count in the room header, announced to screen readers.
- The Ghost-Mode panel in the whisper chat scrolls inside its own box.
- The whisper chat uses the full width on desktop, like a room.

**Tests**

- 287 emulator tests for the security rules (13 files): the smoke test, the room limit, the whisper rules and the username format.
- 349 unit tests for the whisper client (31 files). The repo has 694 unit tests in total.
- 33 fast-check property checks: 6 run against the emulator rules, 3 check a model of the rules, and 24 are in unit tests.
- Mutation checks: five deliberate breaks of the whisper rules and three of the subscription hook.
- Source and wording checks: banned words in whisper wording, one place for listeners, and a layout test that reads the room's real classes.

How:

- **Specs** in `.kiro/specs` (requirements, design, tasks): `room-limit`, `rooms-and-expiry`, `whisper-threads`. Reviewing the Part 1 requirements before any code was written recorded six decisions; two of them changed the first draft. Reviewing the Part 2 design before building recorded six more changes, including offline writes, retries after an unclear result, test drift, sends near the one-hour mark and late timers; each was fixed in the spec before any client code was written.
- **Steering** in `.kiro/steering`, including `safety-and-claims.md`, a list of claims Volubly must never make. Tests scan the whisper wording for them.
- **Hook:** the security-rules tests run whenever `firestore.rules` or a rules test is saved.
- **Tests:** property-based tests with fast-check, plus mutation checks: Kiro broke its own whisper rules five ways; four were caught, and the fifth led to two new tests. At the last runs, 287 emulator tests and 694 unit tests passed.

The build log is in `docs/build-log.md`.

Kiro also reviewed the code it did not write against the steering rules and fixed seven issues (four medium, three low) with tests: see `docs/ghost-mode-review.md` and `docs/client-review.md`.

## Roadmap

Room descriptions, animated text cards as a moderated alternative to GIFs, a Report button reviewed by a person, optional account linking, reader controls for how strict hiding is, and Remote Config for a cloud kill switch.

## Licence

Apache-2.0. See `LICENSE`.