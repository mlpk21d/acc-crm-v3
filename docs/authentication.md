# Authentication deployment

## Model

Better Auth manages passwords, sessions, and verification in PostgreSQL. The admin
plugin supports first-account provisioning; CRM permissions remain in
`public.crm_users`. Each protected request must resolve a live, active CRM user
by `auth_user_id`. All future APIs and server actions must also enforce permissions.

Public registration is disabled. Do not expose database or authentication secrets
in client-side environment variables.

## Super Admin

Migration 0031 grants Super Admin to the first CRM profile by creation time,
using the profile ID to break ties. If that profile is inactive or deleted, the
migration stops for account review. It does not restore an account or select a
later profile. For a new database, the first profile provisioned through
`auth:bootstrap-admin` or `auth:link-admin` receives the role.

The Super Admin has all CRM permissions. User Management and the database protect
the profile from demotion, permission restrictions, reassignment and deletion.
The sign-in record remains managed by Better Auth. A password reset uses the
existing linked credential and preserves the CRM role.

## One-time development initialization

1. Pull `main`, run `npm install`, and configure `.env.local` with
   `DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET`. Generate the
   secret using `openssl rand -base64 32`.
2. From a trusted local terminal, run `npm run auth:schema`. This writes
   `src/db/migrations/0002_better_auth.sql`. **Review the generated SQL carefully**
   and commit it before applying `npm run db:migrate`. Do not modify applied
   migration 0001. Never overwrite migration 0002 after it has been applied.
   Better Auth may evolve its own schema across package versions.
3. Run `npm run auth:admin -- --email admin@example.com --name "Administrator" --role admin`
   after schema installation. Follow the command's secure password prompt.
   Never paste passwords into shell commands, source files, or SQL scripts.
4. Link that verified auth account to the CRM profile, using the exact same email:
   `ADMIN_EMAIL=admin@example.com npm run auth:link-admin`. Existing CRM profiles that
   are inactive, deleted, already linked elsewhere, or lack an administrator role
   will be rejected. The first linked CRM profile receives Super Admin on an empty CRM database.
5. Run `npm run check`, `npm run build`, start locally and confirm that
   an anonymous request to `/` redirects to `/login`, valid admin credentials
   permit access, and a disabled CRM profile is rejected.

Authentication schema generation and user provisioning are **not yet run** by
the GitHub-connected development session.

## Preferred one-time .env.local bootstrap

Configure these values in `.env.local` (never commit this file):

```dotenv
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=use-a-long-random-private-password
INITIAL_ADMIN_NAME=Administrator
```

The minimum password length is **8 characters** for both Better Auth and the bootstrap script. Use a longer, unique password for any real deployment.

Then run `npm run auth:bootstrap-admin`. This command refuses to operate if
either Better Auth users or CRM users already exist. It creates the
Better Auth administrator through the supported CLI, verifies the account,
and links it into `crm_users` as Super Admin. There is no automatic admin creation when
the web server starts.

**Security limitation:** The Better Auth CLI accepts unattended passwords
as an argument, meaning the password can briefly appear in local process
argument listings. Run only on a trusted local machine; secure `.env.local`
(permission `chmod 600 .env.local`) and delete the
`INITIAL_ADMIN_PASSWORD` line after a successful bootstrap. Do not store
the actual password in Git. For higher-security environments, use the
interactive `npm run auth:admin` workflow and then `auth:link-admin`.

If Better Auth account creation succeeds but CRM linkage fails, do not rerun
the bootstrap or reset records blindly. Inspect the existing records and use
the separate `auth:link-admin` recovery command only after verifying the
authentication account and expected authorization.

## Security checklist

- Keep the PostgreSQL role limited to the `acc_crm` database, not superuser.
- Never enable public sign-up as a shortcut to bootstrap.
- Verify permissions in route handlers/server actions; layout checks alone
  are insufficient.
- Avoid leaking whether a particular email is registered.
- Implement logout, session revocation, rate-limiting policy, tests, and
  first-user recovery procedures before production deployment.

## CLI dependency

The deprecated `@better-auth/cli` package was replaced by the `auth` CLI.
The `auth` executable is provided by the installed `auth` devDependency.
The `auth` CLI and `better-auth` runtime versions are pinned together to
avoid drift. Re-run `npm install` after pulling the updated package.json.

## CLI and server-only imports

Use `scripts/auth/cli-config.ts` for schema generation rather than
`src/lib/auth.ts`. The runtime auth module and database client retain their
`server-only` guards. The CLI uses shared `src/lib/auth-options.ts` so plugin
and password settings remain aligned. `npm run auth:schema` reads `.env.local`
with Node 24 before invoking the CLI. Do not remove `server-only` imports.

## Local development CSRF policy

Runtime Better Auth leaves CSRF protection enabled except when **all** of these
conditions are true:

- Next.js runs with `NODE_ENV=development` (normally `npm run dev`).
- Both `APP_URL` and `BETTER_AUTH_URL` (or its APP_URL fallback) use `http:`.
- Both URLs have the **same origin** (scheme, hostname, and port).
- The hostname is exactly `localhost`, `127.0.0.1`, or IPv6 loopback `[::1]`.

The decision is in `src/lib/auth-security.ts` and covered by
`tests/auth-security.test.mjs`. The runtime uses the Better Auth
`advanced.disableCSRFCheck` option; the separate trusted-origin check
remains enabled. Production processes never disable CSRF checks, even if
configured for a loopback URL. Do **not** run the development server on a
public network when using this exception.

For local setup, use the **same** URL for both variables, e.g.:

```dotenv
APP_URL=http://localhost:3000
BETTER_AUTH_URL=http://localhost:3000
```

Restart the development server after modifying environment configuration.
Use `npm run check` to run the security policy tests with the rest of the
validation suite. This exception is a local-development workaround and does
not establish the root cause of any observed cross-site navigation error.

## Recover an existing local administrator password

Use the interactive local recovery command rather than rerunning
`auth:bootstrap-admin` or creating a second account:

```bash
npm run auth:reset-password
```

It prompts for the existing administrator email and new password twice without
echoing password input. To approve the reset, type `YES` at the final
confirmation prompt (case-insensitive; surrounding whitespace is ignored). This command
requires an interactive terminal, matching loopback HTTP `APP_URL` and
`BETTER_AUTH_URL`, a local PostgreSQL connection, and a process not running
with `NODE_ENV=production`. It refuses missing, inactive, banned, unlinked, or
non-administrator accounts and refuses missing or ambiguous existing credential
rows. The replacement password is hashed with Better Auth's exported
`hashPassword` implementation, then only the existing credential row is
updated and that administrator's sessions are revoked in one transaction.
The command does not delete CRM business data, migrate the schema, or reset
other users.

Never put the password on a command line or commit it in environment files.
Run the script only on your trusted local development machine. There is no
production password recovery bypass in this command; configure a secure,
verified reset-email workflow for production use.

A previously observed `CROSS_SITE_NAVIGATION_LOGIN_BLOCKED` response happens
before checking the password and **will not** be resolved merely by a
credential reset. Investigate the exact failed request's headers and runtime
logging if it persists.

## Diagnose persistent local sign-in CSRF errors

The sign-in HTTP route logs one sanitized line to the `npm run dev`
**server terminal** for each `POST /api/auth/sign-in/email`:

```text
[ACC CRM auth diagnostic] {"csrfCheckDisabled":true,"requestMethod":"POST","secFetchSite":"same-origin","secFetchMode":"cors","secFetchDest":"empty","origin":"http://localhost:3000","originMatchesRequest":true,"status":401,"errorCode":"INVALID_EMAIL_OR_PASSWORD"}
```

That line is an **illustrative example**, not the result of a live test.
It includes only request metadata, the effective local CSRF setting,
response status, and the error code. It does not log credentials,
cookies, authorization headers, user email, or raw request/response bodies.
This instrumentation runs only with `NODE_ENV=development`.

Run `npm run dev`, submit the login form once, then inspect the
`[ACC CRM auth diagnostic]` line. If `csrfCheckDisabled` is false
while using localhost, compare `APP_URL`, `BETTER_AUTH_URL`, and
`NODE_ENV` with the local-only policy above. If the error code is
`CROSS_SITE_NAVIGATION_LOGIN_BLOCKED` but the server reports
`secFetchSite: same-origin` and `secFetchMode: cors`, inspect
whether the browser and terminal refer to the same app instance and
whether the installed Better Auth version matches `package.json`.
Do not bypass production CSRF protection to suppress the error.

See `src/lib/auth-diagnostics.ts` and `tests/auth-diagnostics.test.mjs`.

## Verify a locally reset password (read-only)

If the reset command succeeded but browser sign-in still returns
`INVALID_EMAIL_OR_PASSWORD`, run:

```bash
npm run auth:verify-password
```

Enter the *existing administrator email* and the password you are entering in
the browser. The script reads the active, linked administrator's credential
record (including Better Auth's required `accountId = user.id` mapping) and
uses Better Auth 1.7.10's exported `verifyPassword` function. It **does not**
update credentials or revoke sessions. It prints:

- `Database used: host:port/database` (never credentials)
- `Existing administrator credential: found/not found or ambiguous`
- `Stored password matches entered password: YES/NO`

Compare `Database used` with `runtimeDatabase` on the
`[ACC CRM auth diagnostic]` line printed by the development server at login.
If the database locations differ, reconcile the running Next.js environment
with `.env.local` and restart. If both match but the CLI says YES while the
browser continues to get 401, check whether Firefox autofill is sending the
old password and enter the new password manually in a private window.
If it says NO, the stored credential differs from the password typed at the
terminal; use `npm run auth:reset-password` again after checking the email.

These commands are local-terminal-only; do not paste passwords or secret
credentials into chat, logs, or shell command arguments.

## Recover if a prior reset reported success but verification says NO

If `npm run auth:verify-password` reports an existing credential but
`Stored password matches entered password: NO`, the password entered at
that prompt does not verify against the selected administrator credential.

The local `auth:reset-password` command now does two cryptographic self-checks
before committing changes: it verifies the newly generated Better Auth hash
and reads the updated hash back from PostgreSQL to verify the new password.
A failed check rolls the transaction back and does not revoke sessions.
The credential query also requires `accountId = user.id`, matching Better Auth's
sign-in lookup.

To recover, run `npm run auth:reset-password` again and look for:

```text
Administrator password updated and verified against its stored hash. Existing sessions have been revoked.
```

Then immediately run `npm run auth:verify-password` and enter the *exact same*
password without browser autofill. The expected result is `YES`.
If the command still says `NO`, report the safe status lines and compare its
`Database used` with the Next.js `runtimeDatabase` value. Avoid sending
passwords, password hashes, or database connection strings.

A `Reset cancelled` message indicates that the confirmation was not accepted;
no database credential change is attempted. After the reset reports success,
run `npm run auth:verify-password` to check that the new password matches the
stored credential.

## My Profile

Run `npm run db:migrate` for migration 0035. Users can open **My Profile** above
**Sign Out** to view their username, email, first and last name, role, and member
date. Edit Profile saves name changes and uses Better Auth for password changes.
Changes to a password or email address require the current password.

Set `RESEND_API_KEY` and `PROFILE_EMAIL_FROM` to enable email changes. The sender
must belong to a Resend-verified domain. Set `APP_URL` or `BETTER_AUTH_URL` to
the deployed HTTPS origin so confirmation links resolve to the CRM. The old
email stays active until the new address is confirmed. The confirmation link
expires after one hour.
