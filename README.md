# Saptech School Management System

The application is split into two workspaces:

- `frontend/`: React, TypeScript, Vite, and Tailwind CSS.
- `backend/`: TypeScript, Node.js, Express MVC, and PostgreSQL.

School registration and settings use the maintained `countries-list` ISO data for country and currency choices. Currency display follows the user's browser locale and each currency's standard decimal precision. Fee and payment values retain up to four decimal places for currencies and units that require them; `npm run db:migrate` applies the precision upgrade to existing school databases without losing current values.

School settings also store an IANA time zone, week start day, and configurable grading bands. User language preferences currently cover English, Swahili, French, Arabic, Spanish, Portuguese, Chinese, Hindi, Bengali, Urdu, German, Dutch, Japanese, Korean, and Russian. Navigation, page titles, common actions, key form labels, and statuses are localized; longer explanatory copy remains English and should be translated before claiming full localization. Arabic and Urdu set right-to-left document direction. Have the current translations reviewed by fluent speakers before production. School and contact phone numbers accept international and national forms, with browser telephone autofill support. Tax rates and inclusive/exclusive tax amounts are configured per school and snapshotted on invoices. Payments can be entered in any supported ISO currency with a manually supplied exchange rate; the school’s accounting currency remains the reporting currency. Apply migrations `005` and `006` to each existing tenant database before using these features. Currency cannot be changed after financial records exist.

Each school gets its own PostgreSQL database and dedicated runtime login. The registry database stores school routing and directory metadata, platform-admin accounts and sessions, and platform audit events; it does not store student, academic, staff, or finance records. The Express API owns authentication, authorization, validation, database access, audit records, and private file storage. The browser never connects directly to PostgreSQL.

## Local setup

Requirements: Node.js 20+, npm, and PostgreSQL 15+.

1. Create a registry database and separate registry runtime and migration roles. Create a tenant provisioner role with `CREATEDB` and `CREATEROLE`, but **not** superuser or `BYPASSRLS`. Do not use the PostgreSQL superuser for the API.
2. Copy `backend/.env.example` to `backend/.env` and configure the registry URLs, tenant database connection URL, provisioner URL, `TENANT_RUNTIME_SECRET`, `APP_ORIGIN`, and `STORAGE_DIR`. Generate a secret with at least 32 characters and keep it stable; tenant runtime passwords are derived from it.
3. From the repository root, install dependencies and initialize the registry schema:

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

The first school owner is created through the registration screen. A new 16-character school code is shown in Settings and is required at sign-in; staff also need it when signing in. Previously issued 10-character codes remain valid. The code identifies the school but is not a password. Passwords must be at least 12 characters. School owners/admins can provision staff accounts with a temporary password (staff must change it at first sign-in) or send a one-time email invitation. Invitation links include the school code. Email invitations are enabled after SMTP is configured below. Parent and student accounts are not enabled until record-specific access controls are implemented.

## Database accounts

Configure these PostgreSQL roles and databases before starting the API:

- `REGISTRY_DATABASE_URL`: runtime account for the registry database; it receives access only to the tenant registry table.
- `REGISTRY_MIGRATIONS_DATABASE_URL`: deployment/migration account for the registry database. It may fall back to the runtime URL for local development only.
- `TENANT_DATABASE_PROVISIONER_URL`: non-superuser account with `CREATEDB` and `CREATEROLE`, used by school registration to create a database and its runtime role. This is a privileged API secret; restrict access to it and keep it out of Git.
- `TENANT_DATABASE_URL`: PostgreSQL host/port connection template. The API replaces its database, username, and password with the tenant-specific values.
- `TENANT_RUNTIME_SECRET`: stable secret used to derive each school's unique runtime database password. Rotating it requires coordinated rotation of every tenant role.

For a local PostgreSQL setup, create separate accounts (replace the example passwords and database name):

```sql
CREATE ROLE registry_migrator LOGIN PASSWORD 'replace-with-a-strong-password';
CREATE ROLE registry_app LOGIN PASSWORD 'replace-with-a-strong-password';
CREATE ROLE tenant_provisioner LOGIN CREATEDB CREATEROLE NOBYPASSRLS PASSWORD 'replace-with-a-strong-password';
CREATE DATABASE school_registry OWNER registry_migrator;
GRANT CONNECT ON DATABASE school_registry TO registry_app;
```

Set `REGISTRY_MIGRATIONS_DATABASE_URL` to `registry_migrator` and `REGISTRY_DATABASE_URL` to `registry_app`, both targeting `school_registry`. Point `TENANT_DATABASE_PROVISIONER_URL` at `tenant_provisioner`; `TENANT_DATABASE_URL` uses the same PostgreSQL host/port, and the API replaces its database and login credentials with each tenant's values. Create these roles with your secret manager or another secure method for production. Keep PostgreSQL bound to localhost or a private network and firewall its port from the public internet. The tenant runtime roles must not own tenant tables and must not have `CREATEDB`, `CREATEROLE`, superuser, or `BYPASSRLS` privileges.

## Staff invitation email

Temporary-password staff accounts work without an email provider. To enable invitation links, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, and `SMTP_FROM` in `backend/.env`; set both `SMTP_USER` and `SMTP_PASSWORD` when the SMTP server requires authentication. The one-time setup link expires after 48 hours. Do not send temporary passwords by email or chat.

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
- Login and registration are rate-limited. Requests are schema-validated, state-changing requests require the configured exact `APP_ORIGIN`, and Express uses Helmet and credentialed CORS.
- Sensitive finance, student, academic, and staff endpoints enforce role checks. Mutations write audit records.
- Uploads are size-limited, signature-checked (JPEG, PNG, WebP, PDF), stored outside the public web root with generated names, and served only after authentication and same-school/owner checks. Set `STORAGE_DIR` to a persistent private disk location.

## Coolify Docker deployment

The root `docker-compose.yml` uses the root `Dockerfile` to build the API and frontend as separate services. In Coolify, deploy the repository as a Docker Compose resource, select the `web` service on port `80` for the public domain, and keep the `api` service private. The frontend proxies `/api` requests to the API, so both use the same HTTPS origin.

Before deploying:

1. Create a PostgreSQL 15+ resource on the same deployment server, with persistent storage and public access disabled.
2. Create the registry runtime, registry migration, and tenant provisioner roles described in the database accounts section. The API must not use the PostgreSQL admin account. The tenant provisioner must be a non-superuser with `CREATEDB` and `CREATEROLE`, and without `BYPASSRLS`.
3. Connect the application containers to the database through Coolify's private connection details. Set the required variables from `backend/.env.example` in the Compose resource: `APP_ORIGIN`, `REGISTRY_DATABASE_URL`, `REGISTRY_MIGRATIONS_DATABASE_URL`, `TENANT_DATABASE_URL`, `TENANT_DATABASE_PROVISIONER_URL`, and `TENANT_RUNTIME_SECRET`. Keep `DATABASE_SSL=false` for a private same-server connection; use a trusted certificate if the database is remote. URL-encode special characters in database credentials.
4. Set `APP_ORIGIN` to the exact HTTPS origin users will visit. Keep `TRUST_PROXY=1`; the Compose file defaults it to `1`.
5. After the `migrate` service completes successfully, create the initial super-admin through an interactive terminal attached to the API container:

   ```sh
   docker compose exec -it api node backend/dist/database/bootstrap-platform-admin.js
   ```

   In Coolify, use an interactive terminal for the running API container and run the same Node command. The first super-admin is created only once; use **Admin accounts** in the platform console to add other administrators. Open `/#/platform/login` on the deployed HTTPS origin to sign in.

The `migrate` service applies registry and active-tenant migrations before the API starts. The `api` service health check requires a working registry database. The `private_uploads` volume persists uploaded files across deployments. To enable invitation email, add the SMTP variables from `backend/.env.example` to the Compose resource; leave them unset otherwise. Do not publish the PostgreSQL port or put database credentials in the repository.

## VPS deployment checklist

- Serve the app over HTTPS behind a maintained reverse proxy. Set `NODE_ENV=production`, `APP_ORIGIN` to the exact browser origin, and `TRUST_PROXY=1` only when Express is behind your trusted proxy.
- Keep `.env` files and credentials out of Git; use restricted environment files or a secrets manager.
- Restrict PostgreSQL to the application host/private network. Use TLS verification for remote database connections (`DATABASE_SSL=true`).
- Treat `TENANT_DATABASE_PROVISIONER_URL` and `TENANT_RUNTIME_SECRET` as high-impact secrets. Use a dedicated non-superuser provisioner and restrict who can read the API environment.
- Back up the registry database and every tenant database; test restore and tenant database provisioning before onboarding schools.
- Use a separate, tightly controlled PostgreSQL backup/DBA identity for complete backups because forced RLS also applies to ordinary database owners. Never use that identity for the API.
- Place uploads on a persistent private volume, not in a public static directory. Back up uploaded files and PostgreSQL consistently; test restores.
- Configure automated encrypted database backups, monitoring, log rotation, OS/Node updates, and disk-space alerts.
- Review retention, access, consent, and breach-response requirements for student and guardian data in your jurisdiction before onboarding real records.
- Existing data in the former shared database is not automatically split into tenant databases. Back it up and migrate it before switching any installation that already contains school records.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```
