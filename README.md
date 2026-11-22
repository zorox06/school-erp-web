# Schoolday web

Schoolday's browser workspace for parents, students, teachers, principals and administrators. The React application uses the same Supabase Auth users, school memberships, database functions and private file bucket as the [Flutter mobile application](https://github.com/zorox06/school-erp).

## Run locally

Install Node.js 24 and run the following from the repository root.

```sh
npm ci
npm run dev
```

Select **Preview** on the sign-in page to explore an isolated sample teacher workspace. For school records, sign in using an existing school account. The database assigns the role and authorizes each request. The web workspace refreshes after writes, on returning to the window and periodically while visible. The mobile client receives web changes through its regular refresh or sync.

## Configuration

The tracked file `src/backend.public.json` contains the public endpoint and publishable key copied from the mobile project. To use another installation, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at build time and point the mobile build at that same installation. Only a publishable key belongs in this application. Keep the Flutter repository as the source of truth for schema migrations, storage rules and the notification dispatcher.

Browser sessions are scoped to the tab. The PKCE password-recovery verifier is shared between same-origin tabs so an email link can open separately. School data is held in memory. Attachments use the shared private storage reservation, finalization and authorized download functions. Server-side permissions govern every live operation.

## Workflows

- View the daily planner, timetable, notices and class assignments. Switch linked students in the family workspace.
- Publish homework and worksheets, download attachments, submit completed work and give feedback.
- Schedule lessons, mark student attendance, create assessments and enter marks. Version conflicts preserve the server record.
- Start approved conversations, reply, and read older messages. Families can request leave and staff can review requests.
- View linked fee statements. Amounts appear when supplied by the school record.
- Principals and admins can inspect school coverage and audit events, mark staff attendance, assign substitutes and publish emergency notices.

The browser requires connectivity for school records. Mobile offline queues, biometric report locking, native widgets, camera scanning and mobile push delivery remain device-specific. The web app inherits the mobile backend's provisioning process and initial workspace result limits. It supports additional pages for learning, attendance, notices, conversations, message history and the audit log.

## Production hosting

```sh
npm ci
npm run build
npm start
```

The included server serves the compiled `dist` directory on `127.0.0.1:4173`. Configure `HOST` and `PORT` for your host, terminate HTTPS at the reverse proxy, and forward requests to the Node process. If overriding the Supabase URL at build time, supply the same URL to the running server for its Content Security Policy. The server sets content type, CSP, frame, referrer and cache headers. On static hosting, configure equivalent headers from `server.mjs`.

Before opening the site to a school:

1. Verify that the configured shared Supabase project resolves and that its Auth health endpoint responds. The endpoint checked during initial implementation failed DNS resolution. Check the project status in the owning Supabase account.
2. Verify that the mobile repository's migrations and private storage policies are installed on the intended project. Configure the website's HTTPS password recovery URL, ending in `/?recovery=1`, in Supabase Auth's allowed redirects. Preserve the existing mobile redirect settings.
3. Provision a staging school with linked teacher and guardian accounts. Sign into a browser and a physical phone. Publish homework on the web, refresh on the phone, submit an attachment there, and review the submission on the web. Repeat with a second child and verify the correct records appear after switching.
4. Verify the school's email recovery and mobile alert delivery. Production notification transport, backups and service monitoring belong to the shared backend and hosting environment.

## Verification

```sh
npm run build
npx playwright install chromium
npm test
```

The browser suite exercises the production server, a phone viewport, the isolated preview, membership gating, child switching and permission failures. The bidirectional contract test runs on every push against the mobile migrations in `tests/contract`. To test against a checkout directly, set `SCHOOL_ERP_MIGRATIONS` to its `supabase/migrations` directory. It starts an in-memory PostgreSQL instance, applies the real migrations, routes browser RPC requests into it under a fixture teacher identity, and verifies parent reads and writes using the mobile contract. Auth and HTTP transport are simulated in this test. Set `BROWSER_CHANNEL=msedge` to use a locally installed Edge browser.

GitHub Actions runs the production build, production dependency audit and browser suite. Configure a read-only `MOBILE_REPO_READ_TOKEN` repository secret to let Actions check out the private mobile repository and check for drift against the current mobile main branch. Run `node scripts/mobile-contract.mjs "../school erp"` locally to compare the public project, migrations and fee examples. Use `--sync` as the last argument to refresh the snapshots when the mobile contract changes.

