# Call Desk: an Angular + Firebase spike

A small call log for a vacation-booking phone team, built to learn Angular and Firebase.
Agents sign in, log each call (booked, callback, no sale), work a callback queue,
and see their numbers update live.

Runs entirely on the Firebase Local Emulator Suite with a `demo-` project id:
no Google account, no cloud project, no cost. Guest names in the screenshots are made up.

![Desk](docs/desk.png)

## What it shows

- **Angular 22**: standalone components, signals and `computed()`, the `@if` / `@for` control flow, reactive forms, `inject()` for dependency injection.
- **Firebase Auth**: email and password sign-in (emulator).
- **Cloud Firestore**: a live query (`collectionData`) so the list, queue and stats update without a refresh.
- **Security rules**: each agent sees and edits only their own calls; the shape of every write is checked (allowed fields, outcome values, a callback needs a time, server-set timestamps). 11 rules tests run against the emulator.

## Run it

```bash
npm install
npm run emulators            # Auth :4723, Firestore :4724
npx ng serve --port 4721     # http://127.0.0.1:4721
npm run test:rules           # 11 security-rules tests (starts its own emulator; stop `npm run emulators` first)
npm run test:rules:live      # same tests against already-running emulators (clears their data)
npx ng test --watch=false    # Angular unit test
```

Needs Node 22 and Java 21+ (for the emulators).

## Layout

```
src/app/app.ts              shell: sign-in or desk, from the live auth state
src/app/login/login.ts      email/password form
src/app/desk/desk.{ts,html} log a call, callback queue, stats
src/app/data/call.service.ts Firestore reads and writes
firestore.rules             who may read and write what
tests/firestore.rules.test.ts rules tests
```

## Coming from React + Supabase

| React / Supabase | Angular / Firebase (this repo) |
|---|---|
| Function components + hooks | Classes with `@Component`; state in `signal()`, derived state in `computed()` |
| `useContext` / props drilling for services | `@Injectable` services + `inject()` (built-in dependency injection) |
| JSX `{cond && …}`, `.map()` | Template `@if`, `@for (… ; track id)` |
| Postgres rows and SQL | Firestore documents in collections; queries with `where` / `orderBy` |
| Row-level security policies | `firestore.rules` (`allow read: if …`) |
| Supabase realtime channel | `collectionData()` live listener |
| `supabase start` local stack | Firebase Local Emulator Suite |
