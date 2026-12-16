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
npm run test:rules        # 23 rules tests (Firestore + Storage); starts its own emulators, so stop the others first
npx ng test --watch=false # 11 Angular unit tests (planApply, queue, stats, sign-in)
(cd functions && npx vitest run)   # 7 tests for the extraction parser and fallback
```

Needs Node 22, Java 21+ (emulators), Python with `faster-whisper` and `numpy`, and ffmpeg.
Put `STT_PYTHON=/path/to/that/python` in `functions/.env.local` (git-ignored); set `FFMPEG` if ffmpeg is not at `~/.local/bin/ffmpeg`.

## Production build and Lighthouse

`ng build` gives a 117 kB (gzip) initial bundle. Only Firebase App + Auth load up front.
Firestore and Storage are provided by the lazily loaded signed-in routes (`crm.routes.ts`),
and every screen is its own lazy chunk. Budgets: initial 500 kB warn / 600 kB error.
There is a title per route, a meta description, a manifest, icons, theme-color and robots.txt.
The fonts (Bricolage Grotesque and Permanent Marker) are self-hosted and the logo is live text, so there are no third-party requests.

Lighthouse 13.8 (Node API, headless Chrome) against the production build served gzip with a
CSP (`autoCsp` hashes the inline loader; no violations logged), on the sign-in page and on the
signed-in leads page with data loaded. Mobile Performance moves between 97 and 100 from run to
run on a shared box; what it loses is total blocking time under 4x CPU throttling (120-180 ms).
Cumulative layout shift is 0.0007 on mobile sign-in: the marker headline sits in a fixed-height
line so the late font cannot move the form.

| Page | Device | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|---|
| /login | desktop | 100 | 100 | 100 | 100 |
| /login | mobile | 98-100 | 100 | 100 | 100 |
| /leads (signed in) | desktop | 100 | 100 | 100 | 100 |
| /leads (signed in) | mobile | 97-99 | 100 | 100 | 100 |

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
src/app/shell/shell.ts        sidebar / bottom-tab app shell
src/app/{leads,follow-ups,stats,memos,desk,login}/  screens
functions/src/                Cloud Function, prompt, extraction parser
functions/stt/transcribe.py   faster-whisper helper
firestore.rules, storage.rules, tests/   rules + rules tests
```
