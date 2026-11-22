# Schoolday web

Schoolday's browser workspace for parents, students, teachers, principals and administrators. The React application uses the same Supabase Auth users, school memberships, database functions and private file bucket as the [Flutter mobile application](https://github.com/zorox06/school-erp).

## Run locally

Install Node.js 24 and run the following from the repository root.

```sh
npm ci
npm run dev
```

Sign in using your verified school account. The database assigns the role and authorizes each request. The browser refreshes after writes, on returning to the window and periodically while visible. The mobile client receives web changes through its regular refresh or sync.

## Configuration

The tracked file `src/backend.public.json` contains the public endpoint and publishable key copied from the mobile project. To use another installation, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at build time and point the mobile build at that same installation. Only a publishable key belongs in this application. Keep the Flutter repository as the source of truth for schema migrations, storage rules and the notification dispatcher.

Browser sessions are scoped to the tab. The PKCE password-recovery verifier is shared between same-origin tabs so an email link can open separately. School data is held in memory. Attachments use the shared private storage reservation, finalization and authorized download functions. Server-side permissions govern every live operation.

## Open the first school

1. Apply the Flutter repository's migrations to the shared database in order. Existing schools receive IDs automatically. Existing school-level admins keep their current school scope.
2. Enable email/password signup and email confirmation in Supabase Auth. Configure a delivery provider and allow the website origin for confirmation and its recovery URL for password resets. Create and confirm your own account. In the Supabase dashboard, verify its user UUID and email.
3. From a trusted database operator session, run the following once with your verified UUID. Check that it returns your UUID. This account can administer every school.

   ```sql
   insert into public.erp_platform_owners(user_id)
   select id from auth.users
   where id = '<your verified account UUID>'::uuid and email_confirmed_at is not null
   on conflict do nothing
   returning user_id;
   ```

4. Sign in through **Platform admin**, then open **Schools** and select **Register a school**. Each school gets its own ID, such as `SCH-100001`. In its setup page, open **Classes & students** to create classes and enrol students.
5. Open **Member access**, enter a person's email and choose Principal, Teacher or Family. Privately give that person the website address, school ID and one-time activation key. The key expires after seven days. Issuing a new key for the same email and school invalidates the previous one.
6. The recipient creates and confirms a personal account or signs into an existing one. From the school picker, choose **Use an invitation**, enter the school ID, key and name, then activate. A person who already has a school can reach the picker using **Switch school**.
7. In **Member access**, use **Assign classes** for each teacher and **Link children** for each family. Principals immediately have access to their school's classes and student register. Teachers can teach several classes and can be designated class teacher for individual classes. A class teacher can open a student's family contacts, marks, attendance, leave history and fees. A family can switch between its linked children.
8. Use **Revoke access** or **Restore access** on a member, or **Cancel invitation** before activation. Revocation applies to subsequent authorized requests for that school. Restore reactivates the same membership and its current assignments. Previously downloaded files remain on the recipient's device. Changing a person's role requires revoking the previous role and issuing a new invitation.

Platform Admin opens an operations console. **Overview** shows Auth accounts, active school users and access events. **Issues** flags onboarding gaps and push queue failures. **System** shows the latest API check and queue counts. Each school has its own setup page for invitations, access and enrolment.

School members can choose among their active schools on the web. The Android app opens a default school and uses the same access and school data as the web workspace. A platform owner without a school membership opens the first school in the web directory. Invitations and platform operations are web workflows.

## Workflows

- View the daily planner, timetable, notices and class assignments. Switch linked students in the family workspace.
- Publish homework and worksheets, download attachments, submit completed work and give feedback.
- Schedule lessons, mark student attendance, create assessments and enter marks. Version conflicts preserve the server record.
- Start approved conversations, reply, and read older messages. Families can request leave and staff can review requests.
- View linked fee statements. Amounts appear when supplied by the school record.
- Principals and admins can inspect school coverage and audit events, mark staff attendance, assign substitutes and publish emergency notices.

The browser requires connectivity for school records. Mobile offline queues, biometric report locking, native widgets, camera scanning and mobile push delivery remain device-specific. The web app supports additional pages for the student register, learning, attendance, notices, conversations, message history and the audit log.

## Deploy to Vercel

1. The web and Android MVP use the **Schoolday MVP** project in **South Asia (Mumbai)**, region code `ap-south-1`. Its database has the shared migrations and starts with an empty school register. [Supabase project](https://supabase.com/dashboard/project/caiodcgbzndlkgjtnorn)
2. Import this GitHub repo in Vercel. The checked-in configuration uses Vite, builds to `dist`, and connects to the Mumbai project. To connect a different Supabase project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel and use the same project's public values in the Android build.
3. Deploy, then set Supabase Auth's Site URL to the deployment's HTTPS address. Add that address and its `/?recovery=1` URL to Auth's redirect allowlist. Finish **Open the first school** above, then sign in through **Platform admin** at `/?admin=1`. Run the pilot checks below using the same project on web and Android.

## Self-host

```sh
npm ci
npm run build
npm start
```

The included server serves the compiled `dist` directory on `127.0.0.1:4173`. Configure `HOST` and `PORT` for your host, terminate HTTPS at the reverse proxy, and forward requests to the Node process. If overriding the Supabase URL at build time, supply the same URL to the running server for its Content Security Policy. The server sets content type, CSP, frame, referrer and cache headers. On static hosting, configure equivalent headers from `server.mjs`.

Before opening the site to a school:

1. Verify that the intended shared Supabase project resolves and its Auth health endpoint responds.
2. Verify that the mobile repository's migrations and private storage policies are installed on the intended project. Configure the website's HTTPS password recovery URL, ending in `/?recovery=1`, in Supabase Auth's allowed redirects. Preserve the existing mobile redirect settings.
3. Provision a staging school with linked teacher and guardian accounts. Sign into a browser and a physical phone. Publish homework on the web, refresh on the phone, submit an attachment there, and review the submission on the web. Repeat with a second child and verify the correct records appear after switching.
4. Verify the school's email recovery and mobile alert delivery. Production notification transport, backups and service monitoring belong to the shared backend and hosting environment.

## Verification

```sh
npm run build
npx playwright install chromium
npm test
```

The browser suite exercises the production server, phone and desktop sign-in, membership gating, child switching and permission failures. The bidirectional contract test runs on every push against the mobile migrations in `tests/contract`. To test against a checkout directly, set `SCHOOL_ERP_MIGRATIONS` to its `supabase/migrations` directory. It starts an in-memory PostgreSQL instance, applies the real migrations, routes browser RPC requests into it under a fixture teacher identity, and verifies parent reads and writes using the mobile contract. Auth and HTTP transport are simulated in this test. Set `BROWSER_CHANNEL=msedge` to use a locally installed Edge browser.

GitHub Actions runs the production build, production dependency audit and browser suite. Configure a read-only `MOBILE_REPO_READ_TOKEN` repository secret to let Actions check out the private mobile repository and check for drift against the current mobile main branch. Run `node scripts/mobile-contract.mjs "../school erp"` locally to compare the public project, migrations and fee examples. Use `--sync` as the last argument to refresh the snapshots when the mobile contract changes.

