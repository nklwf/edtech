# SPMCoach frontend

Next.js 14 App Router, React 18, TypeScript and Tailwind. Stage B adds Supabase Auth and completed-session persistence. The 249-question JSON bank and public PNG images remain local and unchanged.

## Local setup

From `frontend`:

```sh
npm install
cp .env.example .env.local
# Fill in your project's URL and publishable key in .env.local.
npm run dev
```

Open http://localhost:3000. Restart the dev server after changing environment variables. Without configuration the app builds and renders, but practice/auth report a configuration error instead of creating unsaved work.

Required public variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (a legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also accepted)
- `SUPABASE_SERVICE_ROLE_KEY` — server-only, required for self-service account deletion

Never put a service-role/secret key in a `NEXT_PUBLIC_*` variable. In Vercel, configure `SUPABASE_SERVICE_ROLE_KEY` as a server-side environment variable for Production and Preview as appropriate. Production hosting needs these variables **at build time** too.

## Supabase setup (manual)

1. Create/select the intended Supabase project. Apply `../supabase/migrations/202609260001_stage_b_progress.sql` using Supabase migrations or the SQL editor. It creates new tables/functions; apply once to a project without these Stage B objects. No database changes are automatically run by Next.js.
2. Enable anonymous sign-ins and the Email provider. Enable manual identity linking. Keep email confirmation enabled. Social providers are not used.
3. Configure the Site URL to your deployment origin. Allow these redirect URLs:
   - `http://localhost:3000/auth/confirm`
   - `https://YOUR-DOMAIN/auth/confirm`
   - `http://localhost:3000/update-password`
   - `https://YOUR-DOMAIN/update-password`
   Add the matching localhost origin/port if developing on another port.
4. For the **Change Email Address** email template, use this link so verification finishes in the application:
   `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change">Verify email</a>`
   For local testing, set Site URL to `http://localhost:3000` (use a separate development project). The route also supports Supabase's PKCE `code` callback with the configured `emailRedirectTo` URL.
5. Configure SMTP for production email delivery; verify the email arrives and returns to `/auth/set-password`.
6. Review anonymous signup rate limits before public launch. If you enable CAPTCHA/Turnstile, a token-producing UI must also be wired into `signInAnonymously`; Stage B does not include that widget. Do not enable the CAPTCHA requirement without integrating it.

Password recovery calls `resetPasswordForEmail` with `/update-password` as its redirect. Add every deployed origin for that path to **Authentication → URL Configuration → Redirect URLs** in Supabase. The update page only enables its form after Supabase emits a `PASSWORD_RECOVERY` session and then changes the password with `updateUser`.

References: [SSR setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [anonymous upgrades](https://supabase.com/docs/guides/auth/auth-anonymous).

## Authentication

The provider restores sessions on the client. Anonymous users are created only by Start Practice, Start Mock, the direct-session Start button, or explicitly submitting signup. Rendering pages, middleware and image requests never create users. Next.js 14 middleware refreshes existing cookie sessions and excludes image/static assets.

Signup links an email to the existing anonymous user, verifies it, then sets a password. Passwords are never saved in localStorage. Optional profile writes are bounded and cannot block progress or account upgrade. The user ID remains unchanged, so sessions and attempts keep the same owner.

Logging into an existing account does not merge guest history. The login form explains this. Guest database rows and owner-scoped local pending records remain intact, but a signed-out anonymous identity cannot be recovered through a password login. Upgrade it before switching accounts if you need ongoing access. Logout clears the current browser's auth session, not historical data. User-specific React state remounts when the identity changes.

## Question reports

Apply `../supabase/migrations/202609290001_question_reports.sql` after the Stage B migration. It creates the `question_reports` table and the authenticated `submit_question_report` RPC. Practice feedback, practice review and mock review can submit reports; anonymous Auth users are supported. The RPC validates payloads, limits each user to ten new reports per hour and returns an existing open report for duplicate question/category submissions.

Review reports in **Supabase Dashboard → Table Editor → question_reports**. Ordinary clients can read only their own reports and cannot insert directly or change status. Use the Supabase dashboard or another trusted administrative connection to change `status` to `reviewing`, `resolved` or `dismissed`; set `reviewed_at` when resolving or dismissing a report. No additional frontend environment variables are required.

## Account deletion

Permanent users can delete their own account at `/settings`. `POST /api/account/delete` validates the same-origin request, derives the user from the authenticated Supabase cookie, rejects anonymous users and deletes only that Auth user through a server-only admin client. The browser never supplies a user ID or receives the service-role key.

No additional SQL migration is required. `profiles`, `sessions`, `attempts` and `question_reports` already use `ON DELETE CASCADE` relationships to `auth.users` (attempts also cascade through sessions). Deleting the Auth user therefore deletes all owned application data, including question reports. The route and browser both clear the former session; the deleted credentials cannot authenticate again.

## Database and persistence

- `profiles`: optional display name, auth-user ID, timestamps.
- `sessions`: one row per completed run, owning user, completion time, config and optional mock metadata.
- `attempts`: ordered question occurrences with answer/chapter/difficulty snapshots. Repeated questions in different sessions remain separate rows.

RLS restricts reads/profiles to the current user. Session/attempt ownership policies also exist, but direct client history writes are revoked: clients write through `complete_session` only. This SECURITY DEFINER RPC has a fixed search path, checks `auth.uid()` against the expected owner, serialises a stable session ID, compares retry contents, and inserts the session plus every attempt in one transaction. Invalid answers roll back the entire operation. Identical retries succeed; conflicting retries fail. History cannot be updated or deleted by ordinary clients.

The RPC validates answer consistency but trusts submitted question/answer snapshots, matching the current personal-practice model. It does not provide tamper-proof exam scoring.

`lib/progress-store.ts` pages database history, reconstructs the existing `PracticeSessionRecord[]`, and deduplicates pending records by session ID. `summarizeProgress()` is unchanged. Snapshot chapter assignments and all ranking rules remain intact. Question selection is frozen once practice starts.

Before a completion request, `lib/progress-persistence.ts` writes a durable pending record under `spmcoach.pending.v2.<user-id>.<session-id>`. Network failure leaves it available for retry. Retry runs when a page mounts, connectivity returns, or the student clicks Retry sync. A storage failure leaves the current session on screen with an error; keep that page open. Conflicting remote content remains pending for investigation instead of being overwritten. Supabase wins once acknowledged.

Active mocks use `spmcoach.mock.active.v2.<user-id>`. A durable completed mock replaces its own active draft; completed mock results are reconstructed from database session metadata and attempts. No second new local completed-history store is maintained. Unfinished practice still lives only in React state and is lost on refresh.

Legacy keys are untouched and not imported or included in Stage B summaries:

- `spmcoach.practice.sessions.v1`
- `spmcoach.mock.history.v1`
- `spmcoach.mock.active.v1`

Old progress therefore remains available for Stage C import, but is not automatically shown in the new account dashboard. Active mocks remain browser-local. Historical mock review continues resolving answer keys/taxonomy from the current JSON; the aggregate dashboard continues using saved snapshots, as before.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Unit tests use Node's built-in runner and the existing TypeScript compiler. They cover the adapter, pending recovery, ownership switching, stable retries, progress equivalence, ranking rules, anonymous auth initiation and upgrade orchestration.

`tests/supabase.integration.test.cjs` is opt-in and **skips** without all three variables below. Use only a disposable test project with the migration applied:

- `SUPABASE_TEST_URL`
- `SUPABASE_TEST_PUBLISHABLE_KEY`
- `SUPABASE_TEST_SERVICE_ROLE_KEY` — test process only, used for test-user confirmation/cleanup; never part of application configuration

Run `npm test` with those variables in the environment. The live suite checks atomic rollback, concurrent idempotency, repeat attempts, 40-question mocks, RLS, profile isolation, email/password identity retention and fresh-client login. It deletes its test users in `finally`. It uses admin email confirmation, so actual email delivery/callback handling still needs the manual check below.

Manual end-to-end checks before deployment:

1. Open a fresh browser; merely loading the home page must not create an Auth user.
2. Start practice without credentials; finish five questions; verify 1 session and 5 attempts. Retry as a new run: 2 sessions, 10 attempts.
3. Complete a mock with unanswered questions; verify 40 attempts and resume the results on another logged-in browser.
4. Go offline after a session starts, finish it, refresh, reconnect, retry: exactly one completed session should exist.
5. Start signup from the guest identity, follow the real email verification link, set a password, and check the Auth user ID is unchanged.
6. Log in on another browser and compare dashboard totals. Log out/switch users: no prior-user history or active mock should be visible.
7. Verify all existing question images, practice feedback, timer, flags, seen/unseen selection and dashboard rankings.

## Stage C

Add explicit legacy-history import with ownership confirmation, stable-ID deduplication, mock metadata reconciliation and an import report. Keep local originals until verified. Cross-account guest merging, cloud draft sync, CAPTCHA UI and trusted server grading are separate follow-ups, not part of this migration.

## Stage B file inventory

Modified:

```text
frontend/README.md
frontend/app/dashboard/page.tsx
frontend/app/layout.tsx
frontend/app/login/page.tsx
frontend/app/mock/page.tsx
frontend/app/page.tsx
frontend/app/practice/page.tsx
frontend/app/signup/page.tsx
frontend/components/app-header.tsx
frontend/components/mock/mock-exam-flow.tsx
frontend/components/mock/mock-results.tsx
frontend/components/page-shell.tsx
frontend/components/practice/practice-flow.tsx
frontend/lib/mock-exam.ts
frontend/lib/progress.ts
frontend/package-lock.json
frontend/package.json
```

Added:

```text
frontend/.env.example
frontend/app/auth/confirm/route.ts
frontend/app/auth/set-password/page.tsx
frontend/components/auth-form.tsx
frontend/components/auth-provider.tsx
frontend/components/progress-status.tsx
frontend/lib/auth.ts
frontend/lib/local-progress.ts
frontend/lib/progress-model.ts
frontend/lib/progress-persistence.ts
frontend/lib/progress-store.ts
frontend/lib/supabase/client.ts
frontend/lib/supabase/config.ts
frontend/lib/supabase/server.ts
frontend/lib/use-progress.ts
frontend/middleware.ts
frontend/tests/auth.test.cjs
frontend/tests/fixtures.cjs
frontend/tests/progress.test.cjs
frontend/tests/register.cjs
frontend/tests/supabase.integration.test.cjs
supabase/migrations/202609260001_stage_b_progress.sql
```

## Feedback and requests

Signed-in users, including anonymous guest identities, can submit structured feedback from `/settings`. Apply `supabase/migrations/202609290002_feedback_requests.sql` before deploying the feature. Submissions appear in Supabase Table Editor under `feedback_requests`; only administrators can change their review status.
