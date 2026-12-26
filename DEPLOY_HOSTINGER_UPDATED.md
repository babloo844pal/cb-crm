# Peaceful Paws CRM (`cb-crm`) — VPS Deployment & Operations Runbook

> **Purpose:** Single source of truth for deploying, updating, troubleshooting, and maintaining the Peaceful Paws CRM on the Kryda Cloud Hostinger VPS.
>
> **Last verified:** 23 December 2026  
> **Application:** Next.js 16 full-stack application + Prisma + MySQL 8 + Firebase Google Authentication  
> **Production URL:** `https://cb-crm.krydacloud.com`

---

## 1. Production topology — use this, not the old generic example

The live deployment is **not** located at `/opt/cb-crm`, and it is **not** using a separate `safegen-mysql` container. The actual deployment details established during troubleshooting are:

| Component | Actual production value |
|---|---|
| VPS account | `kryda_user1` |
| VPS hostname | `srv995469` |
| Project directory | `~/kryda_dir/clients/ronit/cb-crm` |
| Expanded project path | `/home/kryda_user1/kryda_dir/clients/ronit/cb-crm` |
| Public hostname | `cb-crm.krydacloud.com` |
| VPS public IPv4 | `82.112.234.93` |
| Docker application container | `cb-crm-app` |
| Docker Compose service | `cb-crm` |
| Host application port | `127.0.0.1:3002` |
| Container application port | `3000` |
| Database container | Existing shared container named `mysql` |
| Docker network | `common_net` (verify before changing network configuration) |
| Prisma database name | `cb_crm` (underscore) |
| Database user | `kryda_db_user` |
| Nginx site file | `/etc/nginx/sites-available/cb-crm.krydacloud.com` |
| TLS certificate | `/etc/letsencrypt/live/cb-crm.krydacloud.com/fullchain.pem` |
| TLS private key | `/etc/letsencrypt/live/cb-crm.krydacloud.com/privkey.pem` |

The request path is:

```text
Browser
  |
  | HTTPS :443
  v
Nginx on VPS
  |
  | proxy_pass http://127.0.0.1:3002
  v
Docker: cb-crm-app (container port 3000)
  |
  | MySQL connection over Docker network
  v
Existing Docker container: mysql
  |
  v
Database: cb_crm
```

**Important:** The shared MySQL container supports other applications. Do not remove, recreate, restart, or run broad Compose teardown commands against it as part of a CRM deployment.

---

## 2. Important corrections to the original generic deployment guide

The earlier one-shot guide used example paths, hostnames, and optional database arrangements. Do not blindly reuse those instructions on this VPS.

1. Use `/home/kryda_user1/kryda_dir/clients/ronit/cb-crm`, not `/opt/cb-crm`.
2. Use `cb-crm.krydacloud.com`, not `crm.yourdomain.com`.
3. Use the existing `mysql` container, not `cb-crm-mysql` or `safegen-mysql`.
4. The actual application database is `cb_crm` (underscore). The old database name `cb-crm` (hyphen) is different.
5. The application is published on `127.0.0.1:3002`; Nginx forwards to that port. Do not expose port 3002 publicly.
6. The current Nginx site already has a working HTTPS configuration. Do not run Certbot or replace the Nginx file during an ordinary code deployment.
7. Firebase Admin service-account file handling in the old guide is not confirmed as part of the current deployment. The service-account setup was removed from the current runtime configuration during troubleshooting. Do not upload or configure a service-account JSON file unless the current code explicitly requires it.
8. Do not assume `AUTO_DB_PUSH=true` and `AUTO_DB_SEED=true` are safe for every production release. Review the entrypoint and Prisma changes before allowing schema changes or seed operations.
9. Do not use `docker compose down` for routine deployments. Recreate only the CRM application service.

---

## 3. One-time server and project checks

SSH into the VPS:

```bash
ssh kryda_user1@82.112.234.93
```

Set the project directory and inspect the deployment files:

```bash
cd ~/kryda_dir/clients/ronit/cb-crm
pwd
ls -la
git status
git branch --show-current
git log -5 --oneline
```

Confirm the actual Compose filename before running Compose commands:

```bash
ls -l compose.yaml compose.yml docker-compose.yml docker-compose.yaml 2>/dev/null
```

The examples below use `docker compose`. If this project uses a non-default Compose filename, add `-f <actual-filename>` to every Compose command.

Check the relevant containers and network:

```bash
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker network ls
docker inspect -f '{{json .NetworkSettings.Networks}}' mysql
docker inspect -f '{{json .NetworkSettings.Networks}}' cb-crm-app
```

Confirm the shared network exists and both containers can communicate through it. Do not connect containers to a different network or rename the shared network without checking other applications first.

---

## 4. DNS, domain and HTTPS — verified production configuration

### 4.1 DNS

The hostname must have this A record:

| Type | Name | Value |
|---|---|---|
| A | `cb-crm` | `82.112.234.93` |

The following checks were successful on 23 December 2026:

```bash
dig +short cb-crm.krydacloud.com A
dig @8.8.8.8 cb-crm.krydacloud.com A +short
dig @1.1.1.1 cb-crm.krydacloud.com A +short
```

All returned:

```text
82.112.234.93
```

There is no AAAA record. This is why `curl -6` reports that it cannot resolve the hostname. That is expected while IPv6 DNS is not configured; it does not mean IPv4/HTTPS is broken.

```bash
dig +short cb-crm.krydacloud.com AAAA
```

Expected currently: no output.

### 4.2 Current Nginx configuration

File:

```text
/etc/nginx/sites-available/cb-crm.krydacloud.com
```

The verified configuration is:

```nginx
# HTTP - Redirect all traffic to HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name cb-crm.krydacloud.com;
    return 301 https://$host$request_uri;
}

# HTTPS - Main Application Server
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name cb-crm.krydacloud.com;

    ssl_certificate /etc/letsencrypt/live/cb-crm.krydacloud.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cb-crm.krydacloud.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 5M;
    server_tokens off;

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_types
        text/plain
        text/css
        application/json
        application/javascript
        text/xml
        application/xml
        application/xml+rss
        text/javascript
        image/svg+xml;

    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

The `www.cb-crm.krydacloud.com` hostname is deliberately not included. Do not add it unless its DNS record and certificate coverage have been configured and verified.

Validate and reload Nginx after any Nginx change:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Do not reload if `nginx -t` fails. Fix the reported configuration error first.

A warning has been observed from the separate shared site configuration:

```text
protocol options redefined for [::]:443 in /etc/nginx/sites-enabled/krydacloud.com:23
```

This warning is from the main KrydaCloud site configuration, not the CB-CRM server block. It did not prevent CB-CRM from serving HTTPS. Do not edit the shared site merely to silence this warning without assessing its impact.

### 4.3 TLS certificate

Verified certificate path:

```text
/etc/letsencrypt/live/cb-crm.krydacloud.com/fullchain.pem
/etc/letsencrypt/live/cb-crm.krydacloud.com/privkey.pem
```

Certificate was verified with OpenSSL and was valid through **23 March 2027** at the time of the check.

Check certificate and renewal:

```bash
sudo certbot certificates
sudo certbot renew --dry-run
```

Do not request a new certificate on every deployment.

### 4.4 HTTPS checks

```bash
curl -I http://cb-crm.krydacloud.com
curl -I https://cb-crm.krydacloud.com
curl -4 -I https://cb-crm.krydacloud.com
```

Expected:
- HTTP redirects to HTTPS with `301`.
- HTTPS returns `200` when the application is healthy.
- The response is served by Nginx and the TLS certificate verifies successfully.

---

## 5. Environment variables — where to make configuration changes

Production environment file:

```text
/home/kryda_user1/kryda_dir/clients/ronit/cb-crm/.env
```

Edit it only on the VPS:

```bash
cd ~/kryda_dir/clients/ronit/cb-crm
nano .env
chmod 600 .env
```

The application configuration established so far includes:

```env
DOCKER_DATABASE_URL="mysql://kryda_db_user:URL_ENCODED_PASSWORD@mysql:3306/cb_crm?connection_limit=10"

NEXT_PUBLIC_APP_URL="https://cb-crm.krydacloud.com"

BOOTSTRAP_ADMIN_EMAIL="krydacloud@gmail.com"
SESSION_COOKIE_DAYS="5"

AUTO_DB_PUSH="true"
AUTO_DB_SEED="true"
```

The actual `.env` may contain additional Firebase values and application-specific variables. **Do not replace the complete file with this abbreviated example.** Preserve existing required values and update only the relevant key.

### 5.1 Password URL encoding

If a database password contains characters such as `@`, `#`, `/`, `:`, `?`, or `%`, encode the password before putting it in the connection URL. Encode only the password component, not the whole URL.

Use this interactive command so the password is not written into shell history:

```bash
python3 -c "import urllib.parse; print(urllib.parse.quote(input('Enter MySQL password: '), safe=''))"
```

Then update `DOCKER_DATABASE_URL` in `.env`. Do not paste passwords into chat or commit `.env` to Git.

### 5.2 Which variables require a rebuild?

| Variable type | Where used | Rebuild required? |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_*` | Client-side browser bundle, supplied as Docker build arguments | **Yes** |
| `NEXT_PUBLIC_APP_URL` | May be compiled into the client bundle and/or read at runtime depending on code | Rebuild if passed as a build argument or referenced in client code |
| `DOCKER_DATABASE_URL` | Container runtime environment | No image rebuild; recreate app container |
| `BOOTSTRAP_ADMIN_EMAIL` | Container runtime / bootstrap logic | Usually no image rebuild; recreate app container |
| `SESSION_COOKIE_DAYS` | Container runtime | Usually no image rebuild; recreate app container |
| `AUTO_DB_PUSH`, `AUTO_DB_SEED` | Container startup behaviour | No image rebuild; recreate app container |

Check the Compose file and Dockerfile to confirm which values are build arguments versus runtime environment variables. In Next.js, `NEXT_PUBLIC_*` values are normally embedded during build.

After changing runtime `.env` values, recreate the application container so it receives the updated environment:

```bash
docker compose up -d --no-deps --force-recreate cb-crm
```

After changing build-time values or code:

```bash
docker compose build cb-crm
docker compose up -d --no-deps cb-crm
```

Use `--no-cache` only when a normal rebuild is insufficient or when you specifically need to invalidate Docker build cache.

---

## 6. MySQL — current database and permissions

### 6.1 Critical database-name distinction

Two different database names appeared during troubleshooting:

- `cb-crm` — old database name with a hyphen.
- `cb_crm` — application database name with an underscore.

The Prisma connection URL must point to:

```text
cb_crm
```

Do not change it to `cb-crm` unless the application schema and deployment configuration are intentionally changed together.

### 6.2 Existing database container

The current shared MySQL container is:

```text
mysql
```

The application connects to it using Docker DNS:

```text
mysql:3306
```

The application database user is:

```text
kryda_db_user
```

The database must exist and the user must have privileges on `cb_crm`.

Inspect the database container:

```bash
docker ps --filter name=mysql
docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' mysql
```

### 6.3 Create database / grant application permissions if needed

Run only if the database or grant is missing. Use the actual MySQL root password securely; do not expose it in shared logs or chat.

```bash
docker exec -it mysql mysql -uroot -p
```

Then execute:

```sql
CREATE DATABASE IF NOT EXISTS cb_crm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON cb_crm.* TO 'kryda_db_user'@'%';

SHOW GRANTS FOR 'kryda_db_user'@'%';
```

The earlier `cb-crm` database grant was intentionally revoked. Preserve that separation unless there is a specific reason to restore it.

### 6.4 Diagnose Prisma P1010 / access denied

If the app logs show Prisma `P1010` or a database access-denied error:

1. Confirm the connection URL uses `mysql:3306/cb_crm`.
2. Confirm the password is correctly URL-encoded.
3. Confirm the database exists.
4. Confirm the `kryda_db_user` grant applies to `cb_crm`.
5. Confirm `mysql` and `cb-crm-app` share a Docker network.

Useful commands:

```bash
docker logs cb-crm-app --tail 150
docker exec -it mysql mysql -uroot -p
```

Inside MySQL:

```sql
SHOW DATABASES LIKE 'cb_crm';
SHOW GRANTS FOR 'kryda_db_user'@'%';
```

Do not solve a missing `cb_crm` grant by granting the user access to every database on the server.

### 6.5 Never do this during an ordinary CRM deployment

- Do not run `docker compose down` if it could include shared infrastructure.
- Do not delete or recreate the `mysql` container.
- Do not run `docker volume prune` or `docker system prune --volumes`.
- Do not change MySQL root credentials without planning the impact on every application using the shared server.
- Do not drop or rename `cb_crm` as a troubleshooting shortcut.

---

## 7. Docker application — build, start, inspect

### 7.1 Confirm the Compose service and container

```bash
cd ~/kryda_dir/clients/ronit/cb-crm
docker compose config --services
docker ps --filter name=cb-crm-app
```

The service is expected to be `cb-crm`; the container is expected to be `cb-crm-app`.

### 7.2 Build and start the application

For a normal first deployment or code release:

```bash
cd ~/kryda_dir/clients/ronit/cb-crm
docker compose build cb-crm
docker compose up -d --no-deps cb-crm
```

If the Compose service name differs, use the exact name returned by `docker compose config --services`.

### 7.3 Watch logs

```bash
docker logs -f --tail 150 cb-crm-app
```

Look for Prisma startup/schema messages and Next.js readiness. The exact log text can vary by code version; do not treat an expected sample line as proof of health.

### 7.4 Verify port binding

```bash
docker port cb-crm-app
ss -lntp | grep ':3002'
```

Expected host binding:

```text
127.0.0.1:3002
```

The application port should not be publicly exposed on `0.0.0.0:3002`.

### 7.5 Test the application directly, bypassing Nginx

```bash
curl -sS -i http://127.0.0.1:3002/api/health
```

If this fails, troubleshoot Docker, application startup, environment variables, and database connectivity before investigating Nginx.

---

## 8. Nginx and application verification

### 8.1 Health endpoint

Test the local app:

```bash
curl -sS -w '\nHTTP %{http_code}\n' http://127.0.0.1:3002/api/health
```

Test the public HTTPS endpoint:

```bash
curl -sS -w '\nHTTP %{http_code}\n' https://cb-crm.krydacloud.com/api/health
```

A successful result should return HTTP 200 and the health response expected by the current application version. Do not assume optional response fields such as `firebaseAdminConfigured` unless the current health endpoint actually returns them.

### 8.2 Main page and headers

```bash
curl -I https://cb-crm.krydacloud.com
curl -s https://cb-crm.krydacloud.com | grep -o '<title>[^<]*</title>'
```

The observed page title was:

```text
Peaceful Paws CRM — Pet Memorial & Name Plate Subscription Platform
```

Check a current static asset path from the returned HTML, for example:

```bash
curl -I https://cb-crm.krydacloud.com/_next/static/chunks/2kglnxwobxw23.css
```

Asset filenames change between builds. If that exact filename no longer exists, copy the current CSS/JS path from the page HTML and test that path instead.

### 8.3 Nginx logs

```bash
sudo tail -n 100 /var/log/nginx/access.log
sudo tail -n 100 /var/log/nginx/error.log
```

For a live browser test:

```bash
sudo tail -f /var/log/nginx/access.log
```

Keep this running, refresh the exact production URL in the browser, and check whether a new request appears. Stop the log stream with `Ctrl+C`.

---

## 9. Browser shows Hostinger parking page — troubleshooting record

This issue was reported after DNS, Nginx, and HTTPS tests were already successful.

### Facts established on 23 December 2026

- `cb-crm.krydacloud.com` A record resolved to `82.112.234.93`.
- Google DNS and Cloudflare DNS returned the same IPv4 address.
- No AAAA record existed; IPv6 lookup failure was expected.
- `curl -4 -I https://cb-crm.krydacloud.com` returned HTTP 200 from Nginx.
- TLS verification succeeded.
- Fetching the page returned the actual Peaceful Paws CRM Next.js HTML and its expected page title.
- The returned HTML initially displayed a client-side loading message: `Verifying secure session...`.
- Nginx access logs showed successful curl requests and crawler requests. A controlled browser refresh was not yet conclusively correlated with a browser access-log entry.

### Interpret the result correctly

There are two different problems that must not be confused:

**A. Browser displays a Hostinger parking page**

The server-side tests prove that the VPS serves the CRM HTML for the hostname. If a browser still displays a Hostinger page, determine whether that browser request is reaching this VPS. Possible causes include browser/network DNS caching, cached site data, a service worker, a different hostname, or a proxy/VPN/network resolver.

Do not randomly change DNS or Nginx while the authoritative checks continue to pass.

**B. Browser displays `Verifying secure session...` indefinitely**

That is the CRM's own HTML/client application, not the Hostinger parking page. It points to a separate client-side startup/authentication issue. Inspect browser DevTools Console and Network, Firebase client configuration, authorized domains, JavaScript asset loading, and relevant authentication/session API responses.

### Exact diagnostic procedure

1. Open this exact URL in a private/incognito window:

   ```text
   https://cb-crm.krydacloud.com
   ```

2. On the VPS, run:

   ```bash
   sudo tail -f /var/log/nginx/access.log
   ```

3. Refresh the browser once while the log is running.

4. Interpret the result:

| Observation | Meaning / next action |
|---|---|
| A new `GET /` with browser user-agent and status 200 appears | Browser reached this VPS. Investigate browser cache or the app/client rendering state. |
| No matching request appears | Browser request did not reach this Nginx instance. Check exact hostname, VPN/proxy, browser DNS, local/network resolver, and test from mobile data. |
| Browser receives CRM HTML but remains on verification spinner | Investigate client JavaScript, Firebase config/auth, session bootstrap API, and browser console/network errors. |
| Browser still shows Hostinger page and no request reaches VPS | Do not edit the CRM app. Investigate the browser/network route or stale DNS/site cache first. |

5. Clear site data for this hostname if required:

   - Open `chrome://settings/content/all`.
   - Search for `cb-crm.krydacloud.com`.
   - Remove its stored site data.
   - Close the tab and reopen the exact HTTPS URL.

6. Test using a separate network, such as mobile data, to distinguish local browser/network caching from server-side configuration.

7. If the app is stuck on session verification, open browser DevTools:
   - **Console:** identify JavaScript errors.
   - **Network:** check failed `/_next/static/...` assets and failed `/api/...` requests.
   - Check whether Firebase Authentication requests are blocked or return configuration/authorization errors.
   - Confirm `cb-crm.krydacloud.com` is listed in Firebase Authentication → Settings → Authorized domains.

Do not claim the browser issue is fixed until the browser itself loads the correct app and the login flow has been tested.

---

## 10. Firebase Google Authentication checks

The project has used Firebase project ID `cb-crm-f4895` in the deployment documentation. Verify this against the actual production `.env` and Firebase Console before changing anything.

Check:

1. Firebase Console → Authentication → Sign-in method → Google is enabled.
2. Firebase Console → Authentication → Settings → Authorized domains contains:

   ```text
   cb-crm.krydacloud.com
   ```

3. The `NEXT_PUBLIC_FIREBASE_*` values in the production `.env` belong to the same Firebase project.
4. Those public values are passed into the Docker build as build arguments.
5. If any `NEXT_PUBLIC_FIREBASE_*` value changes, rebuild the application image and recreate the app container.
6. Test sign-in in a private browser window and inspect browser Console/Network if it fails.

Firebase web configuration values are client-side configuration, not server secrets. Never expose private service-account JSON or private keys in frontend code, Git, or chat.

The current deployment notes say Firebase Admin service-account configuration was removed from the runtime during troubleshooting. Therefore, do not assume the old `FIREBASE_PROJECT_ID` / service-account setup is active. Inspect the current code and health endpoint before reintroducing Firebase Admin credentials.

---

## 11. Standard release procedure — deploying new code

This is the normal procedure after code has been pushed to the intended Git branch.

### 11.1 Confirm branch and working tree

```bash
cd ~/kryda_dir/clients/ronit/cb-crm
git status
git branch --show-current
git remote -v
```

Do not overwrite uncommitted server-side changes. Review them first.

### 11.2 Pull the intended branch

Use the actual release branch. Do not assume the old example branch is still the production branch.

```bash
git fetch --all --prune
git branch -vv
```

Then, for example, if production uses `main`:

```bash
git checkout main
git pull --ff-only origin main
```

If production uses another branch, substitute that exact branch.

### 11.3 Review deployment-impacting changes

Before rebuilding, inspect:

```bash
git diff --stat HEAD@{1} HEAD
git diff HEAD@{1} HEAD -- Dockerfile
git diff HEAD@{1} HEAD -- docker-compose.yml compose.yaml prisma scripts
```

Some paths may not exist; inspect the repository's actual file names.

Pay particular attention to:
- `Dockerfile` and Node version.
- Compose service name, port, network, environment, and build args.
- `prisma/schema.prisma` and migration files.
- `scripts/docker-entrypoint.sh`.
- Firebase authentication/session changes.
- New required environment variables.

### 11.4 Back up the database before schema changes

Use the backup procedure in Section 14 before any release that changes database schema or data.

### 11.5 Build and recreate only the CRM app

```bash
docker compose build cb-crm
docker compose up -d --no-deps cb-crm
```

Do not run `docker compose down`.

For a build-time environment change or a suspicious stale build cache:

```bash
docker compose build --no-cache cb-crm
docker compose up -d --no-deps cb-crm
```

### 11.6 Verify after release

```bash
docker ps --filter name=cb-crm-app
docker logs cb-crm-app --tail 150
curl -sS -i http://127.0.0.1:3002/api/health
curl -sS -i https://cb-crm.krydacloud.com/api/health
curl -I https://cb-crm.krydacloud.com
```

Then test the actual browser login and one safe application workflow.

---

## 12. Change matrix — where to edit what

| Requirement | Change this | Follow-up action |
|---|---|---|
| Change DB password | `.env` → `DOCKER_DATABASE_URL` | Recreate `cb-crm` container; no image rebuild normally |
| Change DB name | `.env` → `DOCKER_DATABASE_URL`, create DB/grants, and review Prisma/app assumptions | Backup, controlled schema migration, recreate app |
| Change DB host/container | `.env` connection host and Compose network | Verify network/DNS and connectivity; recreate app |
| Change public site hostname | `.env` → `NEXT_PUBLIC_APP_URL`, Nginx `server_name`, DNS, Firebase authorized domains, TLS certificate | Rebuild if public URL is compiled into client; configure DNS/TLS; test redirects |
| Change host application port | Compose `ports` mapping and Nginx `proxy_pass` | Ensure port free; recreate app; `nginx -t` and reload |
| Change container port | Dockerfile/app `PORT`, Compose port mapping, health check, Nginx upstream | Coordinate all references; rebuild/recreate and verify |
| Change Firebase web project/config | `.env` → `NEXT_PUBLIC_FIREBASE_*` and Compose build args | Rebuild image; recreate app; verify Firebase authorized domain |
| Change bootstrap admin email | `.env` → `BOOTSTRAP_ADMIN_EMAIL` | Understand seed/bootstrap behaviour first; recreate app |
| Change session lifetime | `.env` → `SESSION_COOKIE_DAYS` | Recreate app; verify cookie behaviour |
| Change Prisma schema | `prisma/schema.prisma` and migration/entrypoint strategy | Database backup; reviewed migration; deploy app |
| Change application feature/API | Source code in repository | Git push/pull, build, recreate app, smoke test |
| Change Nginx/SSL | `/etc/nginx/sites-available/cb-crm.krydacloud.com` | `sudo nginx -t`, then reload |
| Change startup/seed behaviour | `scripts/docker-entrypoint.sh` and Compose variables | Review production data impact before deployment |

---

## 13. Troubleshooting quick reference

### App container is stopped or restarting

```bash
docker ps -a --filter name=cb-crm-app
docker logs cb-crm-app --tail 200
docker inspect cb-crm-app --format '{{.State.Status}} {{.State.ExitCode}} {{.State.Error}}'
```

Fix the underlying error before repeatedly restarting it.

### Port 3002 is not listening

```bash
docker ps --filter name=cb-crm-app
docker port cb-crm-app
sudo ss -lntp | grep ':3002'
```

Check Compose port mapping and container health.

### Local endpoint works but public URL fails

```bash
curl -I http://127.0.0.1:3002
sudo nginx -t
sudo systemctl status nginx --no-pager
sudo tail -n 100 /var/log/nginx/error.log
```

Check Nginx upstream port and site symlink:

```bash
ls -l /etc/nginx/sites-enabled/ | grep cb-crm
```

### Redirect loop

Inspect the active Nginx site configuration:

```bash
sudo nginx -T | grep -n -A35 -B5 'server_name cb-crm.krydacloud.com'
```

The HTTPS server block must not redirect HTTPS requests back to the same HTTPS URL. The working configuration has the redirect only in the port 80 server block.

### Prisma P1010 / database access failure

Use Section 6. Check database spelling, encoded password, grants, and Docker network. Do not recreate MySQL.

### CSS/JS assets return 404 after deployment

Fetch the current HTML and inspect the exact asset paths:

```bash
curl -s https://cb-crm.krydacloud.com | grep -oE '/_next/static/[^"]+'
```

Test a current asset path with `curl -I`. Rebuild/recreate the app if the deployed HTML references assets that are not present in the running image. Do not assume an old hashed asset filename remains valid after a new build.

### Hostinger parking page appears

Follow Section 9. First prove whether the browser request appears in this VPS's Nginx access log. Do not change DNS or Nginx without evidence.

### Session verification spinner never ends

This is an application/client-side issue if the CRM HTML is being served. Inspect browser Console and Network, Firebase configuration/authorized domains, static assets, and session bootstrap APIs.

---

## 14. Database backup and restore

### 14.1 Create a manual backup before a risky release

Create a private backup directory:

```bash
sudo mkdir -p /var/backups/cb-crm
sudo chmod 700 /var/backups/cb-crm
```

Run a database dump. The command prompts for the database user's password:

```bash
STAMP=$(date +%Y%m%d-%H%M%S)
docker exec -it mysql mysqldump \
  -ukryda_db_user -p \
  --single-transaction --routines --triggers \
  cb_crm | gzip > "/var/backups/cb-crm/cb_crm-${STAMP}.sql.gz"
```

Check the file:

```bash
ls -lh /var/backups/cb-crm/
gzip -t "/var/backups/cb-crm/cb_crm-${STAMP}.sql.gz"
```

If `docker exec -it` causes a TTY/pipe issue, use `docker exec -i` instead. Ensure the dump command succeeds before treating the backup as valid.

### 14.2 Restore

**Warning:** Restore overwrites database contents. Confirm the target and take a fresh backup before proceeding.

```bash
gunzip -c /var/backups/cb-crm/backup-file.sql.gz | \
  docker exec -i mysql mysql -ukryda_db_user -p cb_crm
```

For interactive password handling, the MySQL CLI may prompt depending on invocation. Do not put a production password directly in a command that can be captured in shell history or process listings. For a controlled restore, use a protected MySQL client option file or an interactive MySQL session.

### 14.3 Automated backups

Automate only after manual backup and restore have been tested. The old sample cron script assumed a standalone `cb-crm-mysql` container and sourced `.env` as a shell script; those assumptions are not valid for this deployment without adjustment.

A production backup job must:
- dump from the actual `mysql` container;
- target only `cb_crm`;
- handle credentials securely;
- fail loudly if `mysqldump` fails;
- write to a private directory;
- retain a defined number of backups;
- log failures and be tested with a restore.

Do not install the old cron example unchanged.

---

## 15. Rollback procedure

A rollback should restore the last known-good application image and, if required, a compatible database backup.

Before each release, record the currently running image ID:

```bash
docker inspect cb-crm-app --format '{{.Image}}'
```

Also record the Git commit:

```bash
git rev-parse HEAD
```

If a new release fails:

1. Inspect logs and health endpoint.
2. Do not delete the database or volumes.
3. Rebuild/redeploy the previous known-good Git commit, or retag/run the saved image according to the actual Compose configuration.
4. If a schema migration was applied, confirm whether the previous application version is compatible with the new schema.
5. Restore a database backup only when necessary and only after confirming the target database.

A Git rollback alone does not reverse database schema or data changes.

---

## 16. Security and operational rules

- Keep `.env` permission at `600`.
- Keep database port 3306 private; do not publish it to the public internet.
- Keep application port 3002 bound to `127.0.0.1`.
- Do not commit `.env`, private keys, Firebase service-account JSON, or database backups to Git.
- Do not paste credentials into chat, tickets, or shell commands that may be retained in shell history.
- Do not run destructive Docker cleanup commands on a VPS hosting multiple applications.
- Do not restart shared MySQL to fix a single CRM application issue.
- Back up before schema/data changes.
- Validate Nginx syntax before reload.
- Verify both local and public health endpoints after each release.
- Test the browser login and a real application workflow after deployment.

---

## 17. Copy-paste standard deployment checklist

Use this checklist for a routine code-only deployment. If the release includes DB schema changes, use the backup and migration procedure first.

```bash
# 1. Enter project
cd ~/kryda_dir/clients/ronit/cb-crm

# 2. Confirm current state
git status
git branch --show-current
docker ps --filter name=cb-crm-app

# 3. Fetch and update the intended production branch
git fetch --all --prune
# Replace main if production uses a different branch:
git checkout main
git pull --ff-only origin main

# 4. Build and recreate only the CRM application
docker compose build cb-crm
docker compose up -d --no-deps cb-crm

# 5. Inspect startup
docker logs cb-crm-app --tail 150

# 6. Verify local and public endpoints
curl -sS -i http://127.0.0.1:3002/api/health
curl -sS -i https://cb-crm.krydacloud.com/api/health
curl -I https://cb-crm.krydacloud.com
```

If the production branch is not `main`, use the confirmed branch instead. If the Compose service name is not `cb-crm`, use the service name shown by `docker compose config --services`.

---

## 18. Outstanding verification items

These items must be confirmed from the live server/repository before treating the runbook as a fully reproducible clean-server installation guide:

- [ ] Confirm the actual production Git branch and repository remote.
- [ ] Confirm the actual Compose filename and service definitions.
- [ ] Confirm the current `scripts/docker-entrypoint.sh` behaviour, especially Prisma schema push and seed operations.
- [ ] Confirm the exact current Firebase client environment variable names and build-argument wiring.
- [ ] Confirm whether any Firebase Admin credentials are required by the current code path.
- [ ] Confirm the current health endpoint response contract.
- [ ] Test a manual database backup and restore procedure.
- [ ] Complete the controlled browser test to distinguish the previously reported Hostinger parking page from the CRM session-verification spinner.
- [ ] Complete Google sign-in and a safe create/read/update workflow in the production browser.

**Do not use the old generic `/opt/cb-crm` one-shot guide as the production update procedure.** The standard operating path for this VPS is the existing project directory, existing shared MySQL container, current Nginx site, and app-only Compose deployment documented above.
