# BuildBridge CRM: an Angular + Firebase field CRM

A field sales CRM for reps who visit local businesses, built with Angular 22 and Firebase in
BuildBridge branding. It is a port of the core of an existing React + Supabase field CRM:
leads, lead detail, the "How did it go?" outcome sheet, the follow-up queue, pipeline stats,
and the voice-memo route (record a memo, it is transcribed and turned into a draft the rep
reviews before anything is saved). The earlier Call Desk spike lives on as the `/calls` route.

Runs entirely on the Firebase Local Emulator Suite with a `demo-` project id: no Google
account, no cloud project. All data is fictional (a made-up town, 555 numbers, example.com).

![Leads](docs/leads.png)

![Memo review](docs/memo-review.png)

## Screens

| Route | Screen |
|---|---|
| `/login` | Sign in / create account |
| `/leads` | Field list (phone-first) or stage board; search, stage filter, quick add, "Load sample data" |
| `/leads/:id` | Lead detail: stage steps, details form, fixes given (max 3), follow-ups, activity log, "Log outcome" |
| (dialog) | Outcome sheet "How did it go?": per-type chips, note, next follow-up; "Save & Close" / "Skip" |
| `/follow-ups` | Overdue / Today / Upcoming queue; "Done" opens the outcome sheet |
| `/stats` | Active Leads, Pipeline Value, Won Revenue, Overdue Follow-ups, plus a stage table |
| `/memos` | One-tap recorder (time stamp, optional GPS) and "Upload audio file"; memo list with status |
| `/memos/:id` | "Process Transcript" review: accept/edit each field, unsure flags, pick the lead, "Save to CRM", "Skip AI", "Dismiss" |
| `/calls` | The original Call Desk: log calls, callback queue |

## The voice-memo route

1. The client writes `memos/{id}` (status `uploaded`), then uploads the audio to Storage at `memos/{uid}/{id}.{ext}`. Recorded memos and uploaded files take the same path.
2. A TypeScript Cloud Function (`functions/src/index.ts`, `onObjectFinalized`) picks it up and sets `transcribing`.
3. It runs `functions/stt/transcribe.py`: faster-whisper `small.en`, CPU int8, VAD on, at `nice 19`.
4. It sends the transcript to Claude (`claude-haiku-5-5`, cached system prompt in `functions/src/prompt.ts`) for strict-JSON extraction: business, contact, phone, email, decision maker, interest, follow-up date, problems, fixes, summary, visit outcome and "unsure" flags. `parseExtraction` validates it. With no `ANTHROPIC_API_KEY`, or if the call fails, a heuristic extractor fills only what is literally in the text.
5. The memo doc becomes `transcribed` with the transcript, the extraction and which engines ran.
6. The review screen shows the draft. Nothing touches the lead until the rep confirms. `planApply` (pure, unit-tested) decides the change: accepted fields fill the lead without blanking existing values, New moves to Visited, fixes merge (max 3), the outcome and summary go into notes and the activity log, and an accepted date books an In-Person Visit follow-up. "Skip AI" saves the raw transcript as the note.

## Security rules

- **Firestore** (`firestore.rules`): leads, follow-ups, memos and calls are owner-only and shape-checked. A memo can only be created as `uploaded`, pointing at the creator's own Storage path. Afterwards the client may only change `status` (applied/dismissed), `leadId` and `updatedAt`. The transcript and extraction are written by the function alone.
- **Storage** (`storage.rules`): `memos/{uid}/…` is readable and writable only by that user. Uploads must be `audio/*` and under 10 MB. Nothing can be overwritten or deleted from the client.

## Run it

```bash
npm install && (cd functions && npm install && npx tsc -p .)
ANTHROPIC_API_KEY=… npm run emulators   # Auth 4723, Firestore 4724, Functions 4728, Storage 4729
npx ng serve --port 4721                 # http://localhost:4721
npx ng build && npm run serve:prod   # production build at http://localhost:4730 with the CSP from serve.json
npm run test:rules        # 24 rules tests (Firestore + Storage); starts its own emulators, so stop the others first
npx ng test --watch=false # 11 Angular unit tests (planApply, queue, stats, sign-in)
(cd functions && npx vitest run)   # 7 tests for the extraction parser and fallback
```

Needs Node 22, Java 21+ (emulators), Python with `faster-whisper` and `numpy`, and ffmpeg.
Put `STT_PYTHON=/path/to/that/python` in `functions/.env.local` (git-ignored); set `FFMPEG` if ffmpeg is not at `~/.local/bin/ffmpeg`.

Last full check (2026-12-16, production build): create account, load the sample book, reload
(no false empty state), upload a memo, transcribed by faster-whisper on a self-hosted server, extracted by
claude-haiku-5-5, "Save to CRM" filled contact, phone, priority, fixes and notes and moved the
lead to Visited; a second memo through "Skip AI" saved the raw transcript to the activity log.
The CSP in `serve.json` allows the emulators on both `localhost` and `127.0.0.1`.

## Production build and Lighthouse

`ng build` gives a 79 kB (gzip) initial bundle with no Firebase in it. The sign-in page is
Angular and the form; Firebase Auth (`fb.ts`) loads when the form is focused or submitted, or
when a guard has to ask who is signed in. A `bbcrm.signedIn` hint in localStorage lets `/login`
skip loading Auth for signed-out visitors. Firestore and Storage are provided by the lazily
loaded signed-in routes (`crm.routes.ts`), and every screen is its own lazy chunk. Budgets:
initial 500 kB warn / 600 kB error. There is a title per route, a meta description, a
manifest, icons, theme-color and robots.txt.

The fonts (Bricolage Grotesque and Permanent Marker) are self-hosted, the logo is live text,
and Auth is set up with `initializeAuth` and no popup/redirect resolver, so there are no
third-party requests. (Before 2026-12-16 the default `getAuth()` pulled in Google's gapi
iframe on every page, so that claim was not true until then.)

Offline data: live queries go through `serverFirst()` (`data/live-query.ts`), which ignores
snapshots served from the local cache until the server has answered once. An offline or slow
start therefore shows the loading skeleton, never a false "No leads yet". Loading the sample
book also writes a `sampleLoads/{uid}` marker in the same batch; the rules allow it to be
created once and never changed, so the sample data cannot be loaded twice.

Lighthouse 13.8 (Node API, headless Chrome, default simulated throttling) against the
production build served gzip with a CSP (`autoCsp` hashes the inline loader; no violations
logged), on the sign-in page and on the signed-in leads page with data loaded. Three runs per
page and device, each started only when the build server's 1-minute load was under 4 (it is a shared
12-core box that idles at 4-7). Reports: the median run per page and device.

Final run, 2026-12-16 (server load 3.4-3.9 at each start):

| Page | Device | Performance (median; runs) | TBT ms (runs) | Accessibility | Best Practices | SEO |
|---|---|---|---|---|---|---|
| /login | desktop | 100; 100 100 100 | 0 0 0 | 100 | 100 | 100 |
| /login | mobile | 100; 100 99 100 | 51 94 57 | 100 | 100 | 100 |
| /leads (signed in) | desktop | 100; 100 100 100 | 0 0 0 | 100 | 100 | 100 |
| /leads (signed in) | mobile | 100; 99 100 100 | 118 78 77 | 100 | 100 | 100 |

Agentic Browsing (Lighthouse 13.8, `/login`, one run each, 2026-12-16): 100 on mobile and desktop,
with the other four categories still 100. `public/llms.txt` is a plain-text map of the pages for
agents, served as `text/plain`. `serve.json` no longer rewrites `/.well-known/**`, `llms.txt` or
static assets to `index.html`, so `/.well-known/ard.json` returns 404 and Lighthouse marks the ARD
audit not applicable. The app offers no agent tools, so there is no manifest to publish.

Earlier benches the same night, for the spread: mobile /leads ran 96-99 in 9 runs before the sort and
listener changes, and 99/100/99 after them; mobile /login was 100 on 11 of 12 runs.

What is left on mobile `/leads`: total blocking time. Lighthouse's simulation takes each
main-thread task from an unthrottled run and multiplies it by 4. The first load runs Angular
bootstrap, the Firestore chunk, route activation, the first render, the Firestore watch
response and the list render as tasks of 13-34 ms each, which become 52-135 ms simulated, and
nearly all of them land after first paint. Getting TBT reliably under about 80 ms (a rounded
100) would mean cutting every one of them to about 12 ms or taking Firestore off the first-render
path. Two fixes here did measurable work: ISO dates are sorted with a plain comparison instead
of `localeCompare` (whose first call loads ICU collation, a 48 ms task under 4x CPU), and each
Firestore listener starts in its own task.
Cumulative layout shift is 0.0007 on mobile sign-in: the marker headline sits in a fixed-height
line so the late font cannot move the form.

## Brand

The product name is "BuildBridge CRM". It uses the current BuildBridge theme, the one on
buildbridge.agency: ink `#14161f` on cream `#fbf8f1`, Bricolage Grotesque (800 for headings),
pill buttons with a 2.5px ink edge, white cards with 14px corners, and hard offset shadows in
the accent colours (yellow `#ffe600`, pink `#ff2e88`, cyan `#19d3ff`, lime `#b6ff2e`). Focus
rings are violet `#7b3cff`. Permanent Marker appears once, on the sign-in headline. The logo is
the site's text mark ("Buil d/b ridge", pink seam), and the icons are the yellow b/b mark.

Contrast rules followed in the app: yellow, lime and cyan are only ever fills or shadows behind
ink text, never text. Pink is used for fills, dots and the logo seam (large bold text, 3.3:1);
pink as small text would use `#d6176f`. Secondary text is `#4b4f5c` and `#5a5f6e` (at least
5.9:1 on cream). Errors are `#c01d1d`. axe `color-contrast` passes on every route (leads, lead
detail, follow-ups, pipeline, memos, memo review, call log) at 1280 and 390 px wide.

## Coming from React + Supabase

| React / Supabase (original) | Angular / Firebase (this repo) |
|---|---|
| Function components + hooks | Standalone `@Component` classes; `signal()`, `computed()`, `effect()` |
| Context / props for shared state | `@Injectable` store (`CrmStore`) provided on the signed-in route, `inject()` |
| React Router + `lazy()` | Angular Router, `loadComponent` / `loadChildren`, route `title`, guards |
| JSX `{cond && …}`, `.map()` | `@if`, `@for (…; track id)`, `@let` |
| Postgres tables (`leads`, follow-ups, memos) | Firestore collections `leads`, `followUps`, `memos` |
| Row-level security policies | `firestore.rules` + `storage.rules`, tested with `@firebase/rules-unit-testing` |
| Supabase realtime | `collectionData()` live listeners exposed as signals (`toSignal`) |
| Supabase Storage bucket | Firebase Storage (`uploadBytes`) |
| Hub-side Python worker polling the memo table | Storage-triggered Cloud Function that runs the same faster-whisper settings |
| Server proxy route for AI extraction | The same Cloud Function calls Claude with the Anthropic SDK |
| `supabase start` | Firebase Local Emulator Suite |

## Layout

```
src/app/crm/crm.ts            domain types, labels and pure logic (planApply, stats, queue)
src/app/crm/crm.store.ts      Firestore/Storage reads and writes as signals
src/app/crm.routes.ts         lazy signed-in routes + Firestore/Storage providers
src/app/auth.ts, fb.ts        route guards; Firebase Auth loaded on demand
src/app/data/live-query.ts    serverFirst(): live queries that ignore offline cache snapshots
src/app/shell/shell.ts        sidebar / bottom-tab app shell
src/app/{leads,follow-ups,stats,memos,desk,login}/  screens
functions/src/                Cloud Function, prompt, extraction parser
functions/stt/transcribe.py   faster-whisper helper
firestore.rules, storage.rules, tests/   rules + rules tests
```
