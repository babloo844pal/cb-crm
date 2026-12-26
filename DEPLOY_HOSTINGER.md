# Deploying Peaceful Paws CRM (`cb-crm`) on Hostinger VPS (One-Shot Docker Guide)

Complete, copy-paste-ready deployment runbook for the **combined Frontend + Backend** Next.js 16 + MySQL 8.0 + Firebase Google Auth application on a Hostinger KVM VPS.

---

## Prerequisites

1. **Hostinger KVM VPS** (Ubuntu 22.04 / 24.04 LTS, minimum 2 GB RAM recommended for building the Next.js Docker image).
2. **Domain / Subdomain** (e.g., `crm.yourdomain.com`) with a DNS **A Record** pointing to your VPS public IPv4 address (configure in Hostinger hPanel → **Domains → DNS / Nameservers**).
3. **Firebase Project** (`cb-crm-f4895`):
   - **Authentication → Sign-in method → Google** enabled.
   - **Authentication → Settings → Authorized domains** → add `crm.yourdomain.com`.
   - Service account JSON file (`service-account-cb-crm.json`) downloaded from **Project Settings → Service accounts**.

---

## Step 1: SSH into VPS, Install Dependencies & Configure Firewall

```bash
ssh root@YOUR_VPS_IP
```

Install Git, Nginx, Certbot, UFW, and Docker (if not already installed):

```bash
apt update && apt upgrade -y
apt install -y ca-certificates curl gnupg git ufw nginx certbot python3-certbot-nginx

# Install Docker & Docker Compose plugin (skip if already installed)
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker --version
docker compose version
```

Configure UFW firewall so only SSH (`22`), HTTP (`80`), and HTTPS (`443`) are exposed publicly (application port `3002` and MySQL `3306` remain private):

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status
```

---

## Step 2: Git Clone & Branch Checkout Steps

### 2A. Fresh Clone & Checkout Branch

```bash
mkdir -p /opt/cb-crm
cd /opt/cb-crm

# Clone the repository (use SSH or HTTPS)
git clone https://github.com/babloo844pal/cb-crm.git .

# Fetch all remote branches and checkout the backend deployment branch
git fetch --all --prune
git checkout -b feature/backend-api-security origin/feature/backend-api-security

# Verify you are on the right branch and latest commit
git branch -vv
git log -n 3 --oneline
```

> **Note:** Once `feature/backend-api-security` is merged into `main`, switch with:
> ```bash
> git fetch --all --prune
> git checkout main
> git pull origin main
> ```

### 2B. Pulling Future Updates on an Existing VPS

```bash
cd /opt/cb-crm
git fetch --all --prune
git checkout feature/backend-api-security
git pull origin feature/backend-api-security
git status
```

---

## Step 3: Upload Service Account & Configure `.env`

### 3A. Upload `service-account-cb-crm.json` (Run from your LOCAL machine)

```bash
scp /path/to/service-account-cb-crm.json root@YOUR_VPS_IP:/opt/cb-crm/service-account-cb-crm.json
```

Back **on the Hostinger VPS**, lock permissions so only the container's non-root `nextjs` user (UID `1001`) can read it:

```bash
cd /opt/cb-crm
chown 1001:1001 service-account-cb-crm.json
chmod 400 service-account-cb-crm.json
```

### 3B. Create & Lock `/opt/cb-crm/.env`

```bash
cd /opt/cb-crm
cp .env.example .env
nano .env
```

Set your production values (important: URL-encode `@` as `%40` inside `DOCKER_DATABASE_URL`!):

```env
# --- Option A: Standalone MySQL (docker-compose.yml) ---
MYSQL_DATABASE="cb_crm"
MYSQL_USER="kryda_db_user"
MYSQL_PASSWORD="YOUR_STRONG_DB_PASSWORD"
MYSQL_ROOT_PASSWORD="YOUR_STRONG_ROOT_PASSWORD"
DOCKER_DATABASE_URL="mysql://kryda_db_user:YOUR_URL_ENCODED_PASSWORD@mysql:3306/cb_crm?connection_limit=10"

# --- Option B: Reusing existing safegen-mysql (docker-compose.safegen.yml) ---
# DOCKER_DATABASE_URL="mysql://kryda_db_user:YOUR_URL_ENCODED_PASSWORD@safegen-mysql:3306/cb_crm?connection_limit=10"
# Find exact Docker network name with: docker network ls | grep safegen
# SAFEGEN_NETWORK="safegen-network"

# Firebase Public Web Config (embedded in client bundle during `docker build`)
NEXT_PUBLIC_FIREBASE_API_KEY="YOUR_FIREBASE_WEB_API_KEY"
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="YOUR_PROJECT_ID.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="YOUR_PROJECT_ID"
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="YOUR_PROJECT_ID.firebasestorage.app"
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="YOUR_MESSAGING_SENDER_ID"
NEXT_PUBLIC_FIREBASE_APP_ID="YOUR_FIREBASE_WEB_APP_ID"
NEXT_PUBLIC_APP_URL="https://crm.yourdomain.com"

# Firebase Admin (server-only)
FIREBASE_PROJECT_ID="YOUR_PROJECT_ID"
BOOTSTRAP_ADMIN_EMAIL="krydacloud@gmail.com"
SESSION_COOKIE_DAYS="5"

# Bind only to 127.0.0.1 so Nginx handles public HTTPS on 80/443
APP_BIND_HOST="127.0.0.1"
APP_PORT="3002"
AUTO_DB_PUSH="true"
AUTO_DB_SEED="true"
```

Lock `.env` file permissions:

```bash
chmod 600 /opt/cb-crm/.env
```

---

## Step 4: Docker Build & One-Shot Startup Steps

Check that your chosen `APP_PORT` (default `3002`) is free on the VPS:

```bash
ss -tulpn | grep :3002 || echo "Port 3002 is free"
```
*(If `3002` is already used by another app, change `APP_PORT="3010"` in `.env` and use `3010` in Nginx below.)*

### Option A — Fresh VPS (Builds combined `cb-crm` Frontend+Backend + starts MySQL 8.0)

```bash
cd /opt/cb-crm

# 1. Build the combined multi-stage Docker image (passes NEXT_PUBLIC_FIREBASE_* build args from .env)
docker compose build

# 2. Start MySQL + cb-crm app in detached mode (automatically runs prisma db push & seed on boot)
docker compose up -d

# 3. Watch startup logs until "Ready" appears
docker compose logs -f cb-crm
```

*(For a clean rebuild without Docker cache after changing `.env` `NEXT_PUBLIC_*` vars: `docker compose build --no-cache && docker compose up -d`.)*

### Option B — VPS Already Running `safegen-mysql` on `safegen-network`

1. Create the `cb_crm` database and grant privileges to `kryda_db_user`:
   ```bash
   docker exec -i safegen-mysql mysql -uroot -p'YOUR_ROOT_PASSWORD' <<'SQL'
   CREATE DATABASE IF NOT EXISTS cb_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   GRANT ALL PRIVILEGES ON cb_crm.* TO 'kryda_db_user'@'%';
   FLUSH PRIVILEGES;
   SQL
   ```
2. Find the exact Docker network name used by `safegen-mysql` and set `SAFEGEN_NETWORK` in `.env`:
   ```bash
   docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' safegen-mysql
   ```
3. Build and start the combined `cb-crm` container:
   ```bash
   cd /opt/cb-crm
   docker compose -f docker-compose.safegen.yml build
   docker compose -f docker-compose.safegen.yml up -d
   docker compose -f docker-compose.safegen.yml logs -f cb-crm
   ```

---

## Step 5: Nginx Reverse Proxy & HTTPS (Let's Encrypt) Setup Steps

### 5A. Create the Nginx Server Block

Replace `crm.yourdomain.com` with your domain (and `3002` if you changed `APP_PORT` in `.env`):

```bash
cat <<'EOF' > /etc/nginx/sites-available/cb-crm
server {
    listen 80;
    listen [::]:80;
    server_name crm.yourdomain.com;

    # Reject oversized payloads at the edge
    client_max_body_size 5M;

    # Hide Nginx version
    server_tokens off;

    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_connect_timeout 30s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
EOF
```

### 5B. Enable Site, Test Syntax & Reload Nginx

```bash
# Enable site symlink
ln -sf /etc/nginx/sites-available/cb-crm /etc/nginx/sites-enabled/cb-crm

# Optional: disable default catch-all site if unused
rm -f /etc/nginx/sites-enabled/default

# Validate Nginx config before reloading
nginx -t

# Reload Nginx
systemctl enable --now nginx
systemctl reload nginx
```

### 5C. Issue & Auto-Renew Free Let's Encrypt HTTPS Certificate

```bash
certbot --nginx \
  -d crm.yourdomain.com \
  --non-interactive \
  --agree-tos \
  -m krydacloud@gmail.com \
  --redirect

# Verify automatic SSL renewal works
certbot renew --dry-run
```

> **Important:** Session cookies (`__session`) are marked `Secure` in production, so always open the CRM over **`https://crm.yourdomain.com`**.

---

## Step 6: Verify the Running Instance (Full Checklist)

Run these verification checks on the VPS (and from your local machine) to confirm every layer—Docker, MySQL, Firebase Admin, Nginx HTTPS, and security controls—is working properly.

### 6A. Verify Docker Container & Boot Logs

```bash
# Container must show Status: Up ... (healthy)
docker ps --filter name=cb-crm-app

# Confirm Prisma sync, seed, and Next.js startup succeeded
docker logs cb-crm-app --tail 40
```

Expected log lines:
```text
[cb-crm] Syncing Prisma schema with MySQL...
[cb-crm] Running idempotent baseline seed...
[seed] Bootstrap Admin ready: krydacloud@gmail.com
[cb-crm] Starting Peaceful Paws CRM fullstack server on 0.0.0.0:3000...
✓ Ready
```

### 6B. Verify Local Container Endpoint (Before/Behind Nginx)

```bash
curl -sS -w "\nHTTP %{http_code}\n" http://127.0.0.1:3002/api/health
```
Expected: `HTTP 200` with `{"status":"ok","database":"connected","firebaseAdminConfigured":true,...}`.

### 6C. Verify Public HTTPS Endpoint via Nginx

```bash
# 1. Health check over HTTPS -> expect HTTP 200
curl -sS -w "\nHTTP %{http_code}\n" https://crm.yourdomain.com/api/health

# 2. Unauthenticated API access -> expect HTTP 401 UNAUTHORIZED
curl -sS -w "\nHTTP %{http_code}\n" https://crm.yourdomain.com/api/bootstrap

# 3. Cross-origin CSRF protection -> expect HTTP 403 CSRF_ORIGIN_MISMATCH
curl -sS -w "\nHTTP %{http_code}\n" -X POST \
  -H "Origin: https://evil.example.com" \
  -H "Content-Type: application/json" \
  -d '{}' \
  https://crm.yourdomain.com/api/bookings

# 4. Security headers on main page -> verify CSP, HSTS, X-Frame-Options, nosniff
curl -sSI https://crm.yourdomain.com/ | grep -iE "^(HTTP/|content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|x-powered-by)"
```

### 6D. Verify MySQL Tables & Seeded Admin User

```bash
# Replace `cb-crm-mysql` with `safegen-mysql` if using Option B
docker exec cb-crm-mysql mysql -ukryda_db_user -p'YOUR_DB_PASSWORD' -e "
  USE cb_crm;
  SHOW TABLES;
  SELECT uid, email, role, status FROM users;
"
```

### 6E. Verify Live Browser Login & Fullstack Flow

1. Open **`https://crm.yourdomain.com`** in your browser.
2. Verify the **Sign In with Authorized Google Account** gate appears (no public dashboard or demo role switcher).
3. Click **Sign In with Authorized Google Account** and log in with **`krydacloud@gmail.com`**.
4. Confirm:
   - Dashboard loads live MySQL stats & branches (`South Peaceful Haven`, `North Paws Memorial Park`, `East Tranquil Pet Crematorium`).
   - Creating a test booking persists across a full browser refresh (`Ctrl+Shift+R`).
   - Signing in with any uninvited Google account is rejected with `403`.

---

## Step 7: Redeploy Updates & Automated Daily MySQL Backups

### Zero-Friction Redeploy (After Pushing New Code)

```bash
cd /opt/cb-crm
git pull origin feature/backend-api-security   # or `main` once merged
docker compose build && docker compose up -d
# (If using shared safegen-mysql: docker compose -f docker-compose.safegen.yml build && docker compose -f docker-compose.safegen.yml up -d)
curl -s https://crm.yourdomain.com/api/health
```

### Automated Daily MySQL Backups (14-Day Retention)

```bash
mkdir -p /opt/backups/cb-crm && chmod 700 /opt/backups/cb-crm

cat <<'EOF' > /etc/cron.daily/cb-crm-mysql-backup
#!/bin/sh
set -e
. /opt/cb-crm/.env
STAMP=$(date +%Y%m%d-%H%M%S)
# Change `cb-crm-mysql` to `safegen-mysql` if using Option B
docker exec cb-crm-mysql mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction cb_crm \
  | gzip > "/opt/backups/cb-crm/cb_crm-${STAMP}.sql.gz"
find /opt/backups/cb-crm -type f -name "*.sql.gz" -mtime +14 -delete
EOF

chmod 700 /etc/cron.daily/cb-crm-mysql-backup
```
