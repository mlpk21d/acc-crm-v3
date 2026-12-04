# Deploy ACC CRM V3

ACC CRM V3 uses the boilerplate's DigitalOcean deployment layout. Build on your local Linux or WSL machine with Node.js 24 and the Droplet's CPU architecture and libc. The server runs the prebuilt Next.js standalone package. Use the same SSH host and deployment user as the boilerplate.

## One-time server setup

Run your existing site-provisioning scripts for a separate site named `acc-crm-v3`. Give it its own PostgreSQL database and role, public hostname, TLS certificate, systemd service, and unused localhost port. The examples use `crm.example.com` and port `3001`. Use the port assigned by your provisioning script consistently in systemd, Nginx, and `APP_PORT` in `/etc/acc-crm-v3/site.conf`. The boilerplate's default Nginx upload alias should be omitted for CRM. Proposal images and invoice logos are stored in PostgreSQL and delivered through application routes.

| Server path | Purpose |
| --- | --- |
| `/etc/acc-crm-v3/acc-crm-v3.env` | Production settings from [the env example](../deploy/env/acc-crm-v3.env.example) |
| `/etc/acc-crm-v3/site.conf` | Provisioning metadata containing `APP_PORT=3001` or the assigned port |
| `/etc/systemd/system/acc-crm-v3.service` | [systemd template](../deploy/systemd/acc-crm-v3.service) using the shared `appuser` |
| `/etc/nginx/sites-available/acc-crm-v3` | [Nginx template](../deploy/nginx/acc-crm-v3.conf) before enabling HTTPS |
| `/var/www/acc-crm-v3/releases/` | Versioned standalone releases owned by the deployment user |
| `/var/www/acc-crm-v3/current` | Symlink to the active release |
| `/var/www/acc-crm-v3/backups/` | Pre-release database dumps readable by the deployment user |

Set both `APP_URL` and `BETTER_AUTH_URL` to the exact public HTTPS origin. Use CRM's database credentials and a unique Better Auth secret. Keep the environment and site metadata readable by the deployment user and the systemd runtime, with access limited to the operators and runtime that need it. Grant the deployment user passwordless `systemctl restart acc-crm-v3` and `systemctl stop acc-crm-v3` for activation and first-release recovery. The deployer, `appuser`, and Nginx need their respective access to the release tree. The host uses Node.js 24 at `/usr/bin/node`, PostgreSQL client tooling with `pg_dump`, rsync, curl, and the standard Ubuntu shell utilities.

For an empty CRM database, set `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` before the first release. The installer creates the linked Better Auth credential and CRM Super Admin in one transaction. After confirming sign-in, remove `INITIAL_ADMIN_PASSWORD` from the production environment. Subsequent releases verify the existing linked administrator and preserve existing credentials.

## Run a deployment

Set these in your local `.env.local` alongside the CRM's development configuration. Existing shell environment variables take precedence.

```dotenv
DEPLOY_HOST=203.0.113.10
DEPLOY_USER=deploy
DEPLOY_PORT=22
```

Then run locally from the CRM repository.

```bash
git switch main
git pull --ff-only
npm ci
npm run typecheck
npm run build
npm run deploy:package
```

Run the exact command printed by the package step.

```bash
npm run deploy:release -- .deploy/acc-crm-v3-20261203190000-abcd1234abcd-example1.tar.gz
```

The archive includes the standalone server, static assets, the CRM migration runner and SQL, and the bundled administrator check. The release client uploads over rsync/SSH and streams `install-release-remote.sh` to the shared server. The installer accepts the boilerplate's existing arguments and bootstrap bundle format. CRM releases supply a CRM-specific account check. Server-side migrations use the production CRM database and preserve its version/checksum history.

The installer keeps the newest ten deployment dumps by default. It activates the release only after the backup, migrations, and account check succeed. It switches `current`, restarts systemd, and checks `/api/health/database` on the assigned localhost port. If startup or health verification fails, the installer restores the previous application release when available. Applied database migrations remain in place. Review migration compatibility with the previous release and use the pre-release dump for database recovery if needed.

Optional overrides are `APP_ROOT`, `SERVICE_NAME`, `HEALTH_URL`, `ENV_FILE`, `SITE_CONFIG_FILE`, `BACKUP_DIR`, and `BACKUP_KEEP`. Use the per-site defaults when both apps share the server.

## Deploy only the application

For an existing database that already has the schema required by the release,
set `DEPLOY_SKIP_DB=1` in your local `.env.local` to make app-only deployments
the default for that checkout. You can also prefix a single release command
with `DEPLOY_SKIP_DB=1`.

App-only deployment uploads and activates the release, restarts systemd, and
runs the database connectivity health check. It skips the deployment backup,
SQL migrations, and administrator check or creation. For a release that needs
database setup or schema changes, use `DEPLOY_SKIP_DB=0` on the command line
to run the backup and migration workflow, even if `.env.local` sets it to `1`.
The health check verifies PostgreSQL connectivity. Confirm schema compatibility
before selecting app-only deployment.

## Verify on the server

```bash
systemctl status acc-crm-v3
curl -fsS http://127.0.0.1:3001/api/health/database
```

Use the provisioned CRM port. Verify public HTTPS, login, a representative CRM record, and an authenticated proposal or invoice download. Confirm the login response carries `X-Robots-Tag: noindex, nofollow, noarchive` so the private CRM is excluded from search indexing.

## Image Vault

Deploy with `DEPLOY_SKIP_DB=0` to apply migrations `0036_image_vault_permission.sql`, `0037_image_vault_catalog.sql`, and `0038_image_vault_edit_details_permission.sql` before using the Image Vault catalog and publishing controls. Authenticated and Admin accounts retain their default access. Use the Image Vault toggle to revoke or restore access for an editable account.

Before the first upload, create a private directory outside the release tree and give the service user access. Use the actual systemd user and group if they differ from `appuser`.

```bash
sudo install -d -o appuser -g appuser -m 0750 /var/www/acc-crm-v3/shared/image-vault
```

Add `IMAGE_VAULT_DIR=/var/www/acc-crm-v3/shared/image-vault` to the active service's environment file and restart the service. Copy the exact-match `/api/image-vault/upload` location from the [Nginx template](../deploy/nginx/acc-crm-v3.conf) into the active HTTPS server block. Reuse its actual upstream port. Run `sudo nginx -t && sudo systemctl reload nginx`. For this location, Nginx caps each request at 95 MB (95,000,000 bytes) and streams the request body to Next.js. Keep the vault directory private and include it in server file backups. PostgreSQL backup and release archives omit vault images and Used status.

Administrators can drop or select up to 95 MB of images per batch in the upload dialog. The browser checks the combined size before sending any files and queues one streamed request per image. The server enforces the same byte limit on each upload request. Supported formats are JPEG, PNG, WebP, GIF, and AVIF, up to 100 megapixels per image for thumbnail processing. Other proxies in front of Nginx, including Cloudflare, may impose their own per-request limits.

New uploads store an optimized JPEG at quality 82 with a maximum edge of 2,400 pixels, plus a 480 × 480 WebP thumbnail. The input is temporary and is removed before the files are published in the vault. The gallery retains the upload name for filename deduplication, and full-image downloads use the JPEG extension. The JPEG uses a white background for transparent pixels and the first frame of animated sources.

### Publishing photos

In List view, select the photos and click **Make Public**. The globe beside a
public image copies its JPEG URL. **Make Private** revokes the URL at the
origin. A previously cached response may remain available for up to five
minutes with the default cache policy. Republishing issues a fresh URL.

The public route is `/media/image-vault/<token>.jpg`. It serves the JPEG by
token without a login, and the rest of Image Vault requires CRM access.
Configure `APP_URL` to the public HTTPS CRM origin. Any optional proxy cache
for vault images should be scoped to this public path.

Grant **Image Vault** and **Edit Image Vault Details** in Edit User to allow
an authenticated account to edit photo details, assign projects, publish, and
unpublish images. Grid cards provide actions for individual images, and List view
provides bulk actions. Uploading and deleting images require an administrator. Use
**Publish Vault Images** when an account only needs access to publishing actions.

Use **Assign Project** to apply a CRM project to selected images. **Edit
Details** lets you add a builder, designer, town, Instagram handles, and
caption notes. These fields and the publication records live in PostgreSQL.
The JPEGs and thumbnails are stored in the vault directory and need a separate
filesystem backup.

### Bot access

Sign in with an active CRM account with Image Vault access and send its Better Auth session cookie with requests. Keep the cookie private. Private image paths are relative to the CRM origin. Public URLs are absolute.

| Operation | Request |
| --- | --- |
| List images | `GET /api/image-vault?page=1`. Results include `images`, `total`, `page`, and `lastPage`. Each image includes `id`, `name`, `mime`, `used`, `downloadUrl`, `thumbnailUrl`, `details`, and `publicUrl`. The response includes assigned project options. Use `projectId=<uuid>` and `unused=true` to filter. |
| Publish selected images | `POST /api/image-vault/bulk` with JSON `{"action":"make-public","ids":["<image-id>"]}` and `X-Image-Vault: 1`. An account with **Image Vault** and either **Publish Vault Images** or **Edit Image Vault Details** can generate JPEG links. Send `make-private` with the same IDs to revoke them. |
| Download | `GET` the returned `downloadUrl` to receive the full web image. New uploads return optimized JPEGs. |
| Mark used after posting | `PATCH /api/image-vault/{id}?used=true` with `X-Image-Vault: 1`. A successful update returns HTTP 204. Pass `used=false` to clear the shared status. |
