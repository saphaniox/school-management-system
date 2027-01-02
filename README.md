# Saptech School Management System

The application is split into two workspaces:

- `frontend/`: React, TypeScript, Vite, and Tailwind CSS.
- `backend/`: TypeScript, Node.js, Express MVC, and PostgreSQL.

School registration and settings use the maintained `countries-list` ISO data for country and currency choices. Currency display follows the user's browser locale and each currency's standard decimal precision. Fee and payment values retain up to four decimal places for currencies and units that require them; `npm run db:migrate` applies the precision upgrade to existing school databases without losing current values.

School settings also store an IANA time zone, week start day, and configurable grading bands. User language preferences currently cover English, Swahili, French, Arabic, Spanish, Portuguese, Chinese, Hindi, Bengali, Urdu, German, Dutch, Japanese, Korean, and Russian. Navigation, page titles, common actions, key form labels, and statuses are localized; longer explanatory copy remains English and should be translated before claiming full localization. Arabic and Urdu set right-to-left document direction. Have the current translations reviewed by fluent speakers before production. School and contact phone numbers accept international and national forms, with browser telephone autofill support. Tax rates and inclusive/exclusive tax amounts are configured per school and snapshotted on invoices. Payments can be entered in any supported ISO currency with a manually supplied exchange rate; the school’s accounting currency remains the reporting currency. Pending registry and school migrations apply automatically at backend startup. School password recovery uses the configured email provider and one-time reset links that expire after 30 minutes. Currency cannot be changed after financial records exist.

Each school gets its own PostgreSQL database and dedicated runtime login on one PostgreSQL server. Dokploy needs one `DATABASE_URL` for that server; the registry database stores school routing and directory metadata, platform-admin accounts and sessions, and platform audit events. It does not store student, academic, staff, or finance records. The Express API owns authentication, authorization, validation, database access, audit records, and private file storage. The browser never connects directly to PostgreSQL.

## Local setup

Requirements: Node.js 20+, npm, and PostgreSQL 15+.

1. Create a non-superuser provisioner role with `CREATEDB` and `CREATEROLE`, but without `BYPASSRLS`. Do not use the PostgreSQL superuser for the API.
2. Copy `backend/.env.example` to `backend/.env` and set one `DATABASE_URL` to that server, plus `TENANT_RUNTIME_SECRET`, `CLIENT_URL`, and `STORAGE_DIR`. Generate a secret with at least 32 characters and keep it stable; school and registry runtime passwords are derived from it.
3. From the repository root, install dependencies and initialize the registry database and schema:

   ```sh
   npm install
   npm run db:migrate
   ```

4. Start both applications:

   ```sh
   npm run dev
   ```

   Vite runs on `http://localhost:5173` and proxies `/api` to Express on port `4000`. School registration automatically creates a separate database and least-privilege runtime login for that school.

5. After the registry migration has completed, build the backend and create the first platform super-admin from an interactive terminal:

   ```sh
   npm run build --workspace @saptech/backend
   npm run platform-admin:bootstrap --workspace @saptech/backend
   ```

   The command prompts for the admin email, name, and password; password input is hidden. It refuses to create another initial super-admin after one exists. Then open `/#/platform/login`. Create any additional platform admins from the dashboard, and share temporary passwords only through a secure channel.

The first school director is created through the registration screen. A new five-digit numeric school code is shown in Settings and is required at sign-in; staff also need it when signing in. Previously issued codes remain valid. The code identifies the school but is not a password. Passwords must be at least 4 characters. School directors/admins can provision staff accounts with a temporary password (staff must change it at first sign-in) or send a one-time email invitation. Invitation links include the school code. School directors/admins can also invite parent and student portal accounts for a specific active student; parent invitations require an authorization acknowledgement. Families can view linked students' attendance, marks, fee statements, and school announcements. Family access is read-only, and an administrator can link an existing family account to another student.

## Database accounts

Configure one PostgreSQL server URI and the runtime secret before starting the API:

- `DATABASE_URL`: one URI pointing to the PostgreSQL server's `postgres` database, using a dedicated non-superuser provisioner role with `CREATEDB` and `CREATEROLE`, without `BYPASSRLS`. This role creates the registry and per-school databases and their restricted runtime roles. It is privileged; protect the Dokploy environment and never commit the URI.
- `TENANT_RUNTIME_SECRET`: stable secret used to derive the registry and each school's unique runtime database password. Rotating it requires coordinated password updates for every runtime role.

The application creates the `school_registry` database and each `school_<school-id>` database on that same server. Runtime accounts are generated automatically with limited privileges. For a local PostgreSQL setup, create the provisioner account (replace the example password):

```sql
CREATE ROLE saptech_provisioner LOGIN CREATEDB CREATEROLE NOBYPASSRLS PASSWORD 'replace-with-a-strong-password';
```

Set `DATABASE_URL` to `postgresql://saptech_provisioner:<password>@<private-host>:5432/postgres`. The API derives a separate registry login and one runtime login per school, each without `CREATEDB`, `CREATEROLE`, superuser, or `BYPASSRLS`. Keep PostgreSQL bound to localhost or a private network and firewall its port from the public internet.

### Safe schema changes

The API applies pending SQL migrations automatically before it starts: on Dokploy container start, with `npm start`, and before the backend development server starts. The migration runner records each filename in `schema_migrations` for the registry and separately in every school database. Applied migrations are skipped, and migrations run in a transaction with a database lock so multiple API replicas do not apply the same file at once.

To add a field, create a new, uniquely named SQL file in `backend/registry-migrations/` for registry data or `backend/migrations/` for school data. Use an `ALTER TABLE ... ADD COLUMN` statement. Do not edit or reuse a migration filename that has already run; create another numbered file instead. New files are applied once on the next backend startup to the registry and existing active or suspended school databases. New schools receive the full migration history during provisioning. Existing columns and rows are left in place. For a required field on a populated table, add it nullable or with a safe default first, backfill it, then add `NOT NULL` in a later migration if needed. TypeScript changes alone do not create database columns; a SQL migration is required.

Student records are retained through graduation, transfer, or withdrawal. New admissions receive an initial lifecycle event; class and status changes are logged, while attendance, marks, fee statements, and payments remain attached to the student. The student history page brings those records together. Withdrawing a student closes their class assignment and keeps their existing records. Student detail edits are listed in the school audit history. Existing student rows receive a baseline lifecycle event when migration `011_student_lifecycle_calendar_timetable.sql` first runs; earlier changes cannot be reconstructed if they were never recorded.

The school workspace includes academic calendars, class timetables, filtered CSV and print reports, an admissions pipeline with private document attachments, and batch student promotion and graduation. Student status and class changes remain in the student history. Family messages are restricted to linked students and authorized school contacts. Families can reserve library books for linked students; staff can configure circulation, renewals, and overdue fines. Support requests are stored in the platform registry with school and requester details; do not include passwords or sensitive student information in a request.

For an existing deployment, use the existing PostgreSQL server in `DATABASE_URL`, keep the same `TENANT_RUNTIME_SECRET`, and ensure the provisioner role can manage the existing registry and school databases. Back up the registry and school databases before changing the environment variables.

## Email delivery

Saptech sends branded HTML and plain-text emails for school welcome, staff invitations, invitation acceptance, password reset, and password changes. Set provider credentials in Dokploy or `backend/.env`, then choose the primary and optional fallback provider in the platform dashboard under **Email delivery**. By default, automatic mode chooses the first configured provider in this order: Brevo, Resend, then SMTP; the next configured provider is used as fallback. Set `EMAIL_PROVIDER=auto` to use automatic mode explicitly. A saved superadmin dashboard selection takes precedence over the environment default, and only superadmins can change that selection:

- **Resend:** set `RESEND_API_KEY`.
- **Brevo:** set `BREVO_API_KEY`.
- **SMTP:** set `SMTP_HOST`, `SMTP_PORT`, and `SMTP_SECURE`; set both `SMTP_USER` and `SMTP_PASSWORD` when the server requires authentication. SMTP is considered by automatic mode only when neither Brevo nor Resend is configured. The superadmin can also select SMTP in the dashboard and may use `SMTP_FROM` as a sender fallback for older deployments.

For all providers, set `EMAIL_FROM="Saptech School Management System <accounts@sapsms.com>"`. Replies default to `support@saptechug.com`; override this with `EMAIL_REPLY_TO` only if you use another monitored support inbox. The superadmin's dashboard selection is saved in the registry database and takes precedence over `EMAIL_PROVIDER` after it is saved.

Optionally set `EMAIL_REPLY_TO` to a monitored support address. Add the chosen provider's API key only to the backend service environment in Dokploy; never put it in Vercel or commit it to the repository. Verify the sending domain with the provider and publish the DNS records it gives you before sending production mail. Use a verified sender address on that domain. `EMAIL_FROM` accepts an address such as `accounts@sapsms.com` or a display name such as `Saptech School Management System <accounts@sapsms.com>`.

The provider configuration indicator only confirms that the backend has the required environment values; it does not validate DNS or inbox placement. Authenticate the sender domain with every selected provider, including a fallback, and publish the provider's SPF and DKIM records plus a DMARC record. Keep a single SPF record for each DNS hostname and combine provider mechanisms only as their setup guides direct. Ensure the visible From domain aligns with SPF or DKIM, and make links use the same branded client domain where possible. Send test messages to Gmail and Outlook and confirm SPF, DKIM, and DMARC pass in the received headers. Use a monitored reply address, send only expected account and school notices, and increase volume gradually on a new sending domain. Inbox placement depends on authentication, recipient expectations, and domain reputation; no app template can guarantee that every provider places a message in the inbox.

For provider failover, set both provider credentials and choose the desired combination in **Email delivery**, such as Resend primary with Brevo fallback or Brevo primary with Resend fallback. The API keys remain in Dokploy; the registry database stores only the provider selection. The selection changes without an application redeploy and is recorded in the platform audit log.

The platform console also has **Web push**. Generate a VAPID key pair in PowerShell with `npm run push:keys --workspace backend`; copy both generated values into the API service environment in Dokploy and set `WEB_PUSH_SUBJECT=mailto:no-reply@saptechug.com`. Keep the private key only in Dokploy. Restart or redeploy the API. Signed-in users can opt in under **Notifications**. Visitors receive one small opt-in prompt on the homepage. If they choose Not now, the prompt stays dismissed for 7 days; visitors who enable push receive no automated welcome or follow-up messages. Superadmins can edit and send from 20+ push templates to user roles or opted-in visitors. Visitor subscriptions are stored separately from school account data, and expired endpoints are removed. School user subscriptions remain in each school database under RLS. This is standards-based browser push for supported HTTPS browsers, including Android browsers that support PWA push; native Android app notifications can be added later as a separate delivery channel.

The homepage footer includes a double opt-in newsletter form. Subscribers confirm by email, and each newsletter issue includes an unsubscribe link. Superadmins can review the confirmed subscriber count and send an issue from **Platform → Newsletter**. Newsletter email delivery uses the provider selected in the platform email settings; public signup is unavailable until email delivery is configured.

Successful school and platform sign-ins send an account security email when email delivery is configured. Failed password attempts for a known account send an alert at most once per hour per account and school/platform. Authentication endpoints also apply rate limits. Emails include the event time and request IP/device details when available.

Delivery tracking uses the public endpoint `https://api.sapsms.com/api/webhooks/email/resend` or `/brevo`. Set `RESEND_WEBHOOK_SECRET` to the signing secret from the Resend webhook setup. For Brevo, set `BREVO_WEBHOOK_SECRET` to a random value with at least 32 characters and configure the Brevo webhook to send that value in the `x-saptech-webhook-token` header. Subscribe to sent, delivered, delayed/soft bounce, hard bounce, complaint, blocked, and failed events where available. The platform Email delivery page shows provider, status, and time only; recipient addresses are not stored in delivery logs. Resend signatures are checked against the raw request body and timestamp. Brevo supports custom authentication headers on webhooks. See [Resend webhook signature guidance](https://resend.com/changelog/managing-webhooks-via-api) and [Brevo secured webhooks](https://developers.brevo.com/docs/secured-webhooks).

Temporary-password staff accounts work without an email provider. Staff setup links expire after 48 hours and password reset links after 30 minutes. Welcome and security notification messages are best-effort, so provider downtime does not block account creation or password changes. Do not send temporary passwords by email or chat.

## Architecture and security

- Backend MVC boundaries are in `backend/src/models`, `services`, `controllers`, `routes`, `middleware`, and `validators`.
- Every school has its own database and a dedicated runtime role that can connect only to that database. Tenant database names are generated from server-side UUIDs; request parameters cannot select a database.
- PostgreSQL row-level security is enabled and forced on school-owned tables. Each query runs with a transaction-local school context derived from the registry and authenticated session; missing context fails closed. Composite database constraints also prevent cross-school references within a tenant database.
- Resource lists support bounded server-side pages (`page`, `limit`) and return `items`, `total`, `page`, and `pageSize`; student list search and class/status filters are applied by the API. Attendance and marks batches accept up to 1,000 records and are written in one database statement per batch.
- The registry contains tenant routing metadata, not school records. RLS is defense in depth; database-per-school separation and per-tenant database roles are the primary isolation boundaries.
- Platform admins use a separate login at `/#/platform/login` and an independent eight-hour, HttpOnly session. The registry stores their accounts and the platform audit log. Support admins are read-only; only super-admins can manage accounts or suspend/reactivate schools. Suspension blocks school access but does not delete tenant data. Admin password resets revoke existing sessions and require a password change at next sign-in.
- The platform dashboard reports each tenant database's presence and approximate PostgreSQL storage size; this is not a full database health check and does not expose operational school records. Keep platform admin accounts tightly restricted and review the audit log regularly.
- Each API instance caches at most 24 tenant pools, with up to 2 connections per pool (48 tenant connections maximum), leaving PostgreSQL capacity for registry access and administration. Monitor connection utilization before increasing this bound.
- Sessions use random opaque tokens in `HttpOnly`, `SameSite=Strict` cookies; only SHA-256 token hashes are stored in the database. Production cookies require HTTPS.
- Login and registration are rate-limited. Requests are schema-validated, state-changing requests require the configured exact `CLIENT_URL`, and Express uses Helmet and credentialed CORS.
- Sensitive finance, student, academic, and staff endpoints enforce role checks. Mutations write audit records.
- Uploads are size-limited, scanned by ClamAV before storage, and signature-checked. JPEG, PNG, WebP, GIF, TIFF, AVIF, HEIC, and HEIF images are decoded and normalized to lossless WebP without resizing; decoded pixels and embedded color profiles are preserved. Lossless encoding reduces some files, but already-compressed photos may not shrink. PDFs remain downloads. Corrupt, unsupported, or malware-flagged files are rejected. SVG is not accepted because it can contain active content. Uploads are stored outside the public web root with generated names and served only after authentication and same-school/owner checks.
- Uploaded image bytes are stored in the private uploads volume; PostgreSQL stores their metadata and automatically compresses large field values with TOAST. Small relational values remain in normal PostgreSQL row storage because wrapping every value in compression would add overhead without reliably saving space. PostgreSQL custom-format backups are compressed by `pg_dump`.
- Student and staff profile images and school logos use private file storage. Image links are tied to records in the same school, and old profile images are removed after a successful replacement or removal.
- The family portal returns only records for student IDs linked to the signed-in parent/student account. General staff APIs do not expose the school-wide user directory to family accounts.
- Attendance status changes for absences/late arrivals, new invoices, recorded payments, and new announcements send optional family emails to linked, active parent portal accounts. A guardian contact email alone does not receive these notices. Notification email failures do not block the school action.
- The public landing page links to the privacy notice, terms, and support page. Review the notice against the actual operating entity, hosting locations, retention policy, consent process, and local obligations before onboarding student data.

## Coolify Docker deployment

The root `docker-compose.yml` uses the root `Dockerfile` to build the API and frontend as separate services. In Coolify, deploy the repository as a Docker Compose resource, select the `web` service on port `80` for the public domain, and keep the `api` service private. The frontend proxies `/api` requests to the API, so both use the same HTTPS origin.

Before deploying:

1. Create a PostgreSQL 15+ resource on the same deployment server, with persistent storage and public access disabled.
2. Create the dedicated non-superuser provisioner role described in the database accounts section. The API must not use the PostgreSQL superuser; the provisioner needs `CREATEDB` and `CREATEROLE`, and must not have `BYPASSRLS`.
3. Connect the application containers to PostgreSQL through Coolify's private connection details. Set `DATABASE_URL`, `TENANT_RUNTIME_SECRET`, and `CLIENT_URL` in the Compose resource. Keep `DATABASE_SSL=false` for a private same-server connection; use a trusted certificate if the database is remote. URL-encode special characters in database credentials.
4. Set `CLIENT_URL` to the exact HTTPS origin users will visit. Keep `TRUST_PROXY=1`; the Compose file defaults it to `1`.
5. The API container applies unapplied registry and school migrations before it starts. Once the API is healthy, create the initial super-admin through its interactive terminal:

   ```sh
   docker compose exec -it api node dist/database/bootstrap-platform-admin.js
   ```

   In Coolify, use an interactive terminal for the running API container and run the same Node command. The first super-admin is created only once; use **Admin accounts** in the platform console to add other administrators. Open `/#/platform/login` on the deployed HTTPS origin to sign in.

The API applies pending migrations automatically each time the Dokploy container starts, before accepting requests. The `api` service health check requires a working registry database. The `private_uploads` volume persists uploaded files across deployments. The private `clamav` service scans each accepted upload; the `clamav_database` volume keeps its signature database between restarts. The API health dashboard reports scanner availability. Uploads fail closed while ClamAV is unavailable. Email defaults to Brevo; set the provider API keys and sender address in the API service, then manage the selected provider and fallback from the superadmin dashboard. Do not publish the PostgreSQL or ClamAV port or put database credentials in the repository.

## Dokploy API with a Vercel frontend

This setup runs the API and migrations on your VPS and serves the React frontend from Vercel. Vercel forwards `/api` requests to the Dokploy API while keeping the browser on the Vercel origin. This preserves the app's `HttpOnly`, `SameSite=Strict` session cookie behavior.

1. Point a public hostname such as `api.example.com` at your VPS. Create a Dokploy Docker Compose application from this repository and select `docker-compose.dokploy.yml` as its Compose file. The API builds from the `backend` directory using its `Dockerfile`. Add a Dokploy domain for the `api` service on container port `4000`, with HTTPS enabled. The PostgreSQL port must stay private.
2. Add `DATABASE_URL` and `TENANT_RUNTIME_SECRET` from `backend/.env.example` in Dokploy. Set `CLIENT_URL` to the exact production frontend origin, for example `https://school.example.com` or the stable `https://your-project.vercel.app` address. Do not add a trailing slash. Use `DATABASE_SSL=true` with certificate verification when PostgreSQL is remote. Set `TRUST_PROXY=1` behind Dokploy's proxy.
3. Deploy the Dokploy application. The API applies pending migrations automatically during startup and then serves requests. Its readiness check requires the registry database and migration table. The Compose file mounts `private_uploads` at `/app/private-uploads` and starts a private ClamAV service with persistent signatures. If deploying the API directly from `backend/Dockerfile`, add a separate ClamAV container to the same private Dokploy network, do not publish port `3310`, and set `CLAMAV_HOST` to that service's internal hostname and `CLAMAV_PORT=3310` on the API. Uploads are scanned before storage and fail closed if ClamAV is unavailable. The `backup` service creates nightly PostgreSQL custom-format dumps and an uploads archive under `saptech_backups`, retaining 14 days by default. It sets each tenant ID for row-level-security-aware dumps. When configuring the Compose backup service, set `BACKUP_S3_URI` to an S3-compatible bucket and provide its restricted access key and secret; the service copies completed backups with server-side AES-256 encryption. Set a bucket lifecycle rule for offsite retention. The API checks backup freshness when the same named volume is mounted at `/app/backup-status`.
4. To enable full backups and in-app recovery for super-admins, configure a dedicated, non-superuser `RESTORE_DATABASE_URL` in the restore-worker service. The restore login needs `CREATEDB` and `BYPASSRLS`, plus membership in the normal `DATABASE_URL` provisioner role so it can transfer restored database objects to that role. Never put this restore credential in the API or frontend. The migration provisioner must be a non-superuser with `CREATEDB` and `CREATEROLE`, and without `BYPASSRLS`; migration validation intentionally rejects bypass roles. The worker validates these permissions and only reports restore as available when its heartbeat is current. Set `BACKUP_RESTORE_ENABLED=true` only after that worker and the shared restore-jobs volume are running. The System backups page downloads the latest completed full backup and accepts that `.tar.gz` archive for either a full Replace or a school-level Merge. Restore jobs put the API into maintenance. Replace restores the whole backup, including platform accounts and uploads. Merge replaces each backed-up school's database, adds those schools to the registry, preserves schools absent from the backup, and leaves current platform-admin settings intact. Matching school-code or database-name conflicts are rejected. The maximum upload size defaults to 20 GB (`MAX_BACKUP_UPLOAD_GB`); expanded backup contents are limited to 100 GB by default (`MAX_BACKUP_EXPANDED_GB`).
5. After the migration succeeds and the `api` service is healthy, open its Dokploy terminal and create the first platform super-admin once:

   ```sh
   node dist/database/bootstrap-platform-admin.js
   ```

   Enter the admin email, name and password at the prompt. Then sign in at `https://sapsms.com/#/platform/login` (or the Vercel URL until the domain is connected). Create additional platform admins from the platform dashboard.
6. Import the repository into Vercel with `frontend` as the Root Directory. The checked-in `frontend/vercel.json` uses `npm run build` and publishes `dist`. Add `SERVER_URL` to Vercel's Production environment, using only the API origin, for example `https://api.sapsms.com`. Do not set `VITE_API_URL`; browser requests should stay on the Vercel origin and use the `/api` routes.
7. Deploy the Vercel project. Set Dokploy `CLIENT_URL` to the exact production browser origin (for example `https://sapsms.com`, without a trailing slash) and redeploy the API. API requests from other Vercel preview hostnames will fail the backend's exact-origin check unless you configure a matching staging API and origin.

Configure Resend, Brevo, or SMTP in Dokploy if you need staff invitation email or school-account password recovery. Use a persistent volume backup for uploads and a separate PostgreSQL backup for the database records.

## VPS deployment checklist

- Serve the app over HTTPS behind a maintained reverse proxy. Set `NODE_ENV=production`, `CLIENT_URL` to the exact browser origin, and `TRUST_PROXY=1` only when Express is behind your trusted proxy.
- Keep `.env` files and credentials out of Git; use restricted environment files or a secrets manager.
- Restrict PostgreSQL to the application host/private network. Use TLS verification for remote database connections (`DATABASE_SSL=true`).
- Treat `DATABASE_URL` and `TENANT_RUNTIME_SECRET` as high-impact secrets. Use a dedicated non-superuser provisioner and restrict who can read the API environment.
- Back up the registry database and every tenant database; test restore and tenant database provisioning before onboarding schools.
- Use a separate, tightly controlled PostgreSQL backup/DBA identity for complete backups because forced RLS also applies to ordinary database owners. Never use that identity for the API.
- Place uploads on a persistent private volume, not in a public static directory. Back up uploaded files and PostgreSQL consistently; test restores.
- Configure automated encrypted database backups, monitoring, log rotation, OS/Node updates, and disk-space alerts.
- Review retention, access, consent, and breach-response requirements for student and guardian data in your jurisdiction before onboarding real records.
- Existing data in the former shared database is not automatically split into tenant databases. Back it up and migrate it before switching any installation that already contains school records.

`ops/backup.sh` validates each database archive, validates the upload archive, writes a SHA-256 manifest, and publishes a backup directory only after those checks pass. Set `BACKUP_DATABASE_URL` only if you use a separate backup identity; otherwise it uses the provisioner URI with each tenant ID set for row-level-security-aware dumps. The backup volume is on the same VPS unless `BACKUP_S3_URI` is configured. `ops/restore.sh` verifies a backup and performs a dry run by default. Run it from a PostgreSQL tools container with the backup and private uploads volume mounted. Set `RESTORE_FROM` and `RESTORE_DATABASE_URL`; this restore-only credential must bypass forced row-level security to restore complete tenant dumps. Keep it out of the API service. In-app restore uses the separate `restore-worker` service and automatically blocks API traffic while it is restoring. Before migrations run, the worker transfers restored object ownership to the ordinary `DATABASE_URL` provisioner. A failed operation after data changes leaves maintenance enabled so a super-admin can upload a verified backup and choose Replace to recover. The worker runs backend migrations before reopening traffic.

`ops/restore-drill.sh` uses the same `RESTORE_DATABASE_URL` privilege to restore every backup into generated temporary databases, check restored tenant tables, and remove only its temporary databases. Do not point this URL at the API or put it in the Vercel environment.

For public deployment checks in PowerShell, set `$env:API_URL="https://api.sapsms.com"` and `$env:CLIENT_URL="https://sapsms.com"`, then run `npm run smoke`. For authenticated checks, use dedicated test accounts and configure `E2E_OWNER_SCHOOL_CODE`, `E2E_OWNER_EMAIL`, and `E2E_OWNER_PASSWORD`. Optionally configure a second school's `E2E_SECOND_*` credentials to check tenant separation, a teacher or bursar's `E2E_READONLY_*` credentials to check write denial, and `E2E_PLATFORM_EMAIL` / `E2E_PLATFORM_PASSWORD` for superadmin dependency checks. The script never creates school records; use test schools and never production accounts for destructive test work.

The API exposes `/api/health/live` and `/api/health/ready`. Schedule `npm run monitor:check` from a host or monitoring service with `API_URL`; set `MONITOR_WEBHOOK_URL` for transition-only Slack/Discord-compatible JSON alerts and persist `MONITOR_STATE_FILE` between runs. The superadmin health page checks actual runtime connections to school databases, email provider connectivity and delivery failures, upload volume capacity, web push setup, and backup freshness. Configure the offsite bucket on both the backup service and API as `BACKUP_S3_URI`; the API only reads that setting and the backup freshness marker.

## Search indexing after domain setup

The frontend uses `https://sapsms.com/` as its canonical public address. After the domain points to Vercel and HTTPS works, add the domain as a Domain property in Google Search Console, verify ownership with its DNS TXT record, and submit `https://sapsms.com/sitemap.xml`. Use URL Inspection to request a crawl of the homepage. The site includes public page titles and descriptions, organization and software structured data, a crawlable sitemap, and a white-backed favicon/PWA icon set. These help search engines understand the site, but do not guarantee indexing or a particular rank; keep the homepage and help guides useful and earn links from real school and education sites.

The frontend build generates crawlable HTML for the homepage, help, support, privacy, and terms pages, including route-specific titles, descriptions, canonicals, and visible page content. Edit `frontend/src/lib/public-seo-pages.json` to update those public-page summaries; the build uses it for the client metadata, static page output, and sitemap. Login, registration, and school workspace routes are intentionally excluded from the sitemap.

To test a completed backup without overwriting production databases, run `ops/restore-drill.sh` from a PostgreSQL tools container with `RESTORE_FROM` and `DATABASE_URL` set. The script restores the registry and every tenant dump into uniquely named temporary databases, checks key tables, extracts uploads into a temporary directory, then removes only databases bearing its generated drill prefix. Keep the provisioner role limited to the backup/restore container and run drills against a staging PostgreSQL server where possible.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```
