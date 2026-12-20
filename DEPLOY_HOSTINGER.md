# Deploying Peaceful Paws CRM (`cb-crm`) on Hostinger VPS (One-Shot Docker Guide)

This guide deploys the **combined Frontend + Backend** Next.js 16 application + MySQL 8.0 in one shot with HTTPS (Let's Encrypt), UFW firewall hardening, and Firebase Google Authentication.

---

## Prerequisites

1. A **Hostinger KVM VPS** (Ubuntu 22.04 or 24.04 LTS; minimum 2 GB RAM recommended for building Next.js images).
2. A **domain or subdomain** (for example, `crm.yourdomain.com`) pointed via an **A Record** to your Hostinger VPS public IPv4 address (in Hostinger hPanel → **Domains → DNS / Nameservers**).
3. Your **Firebase project** (`cb-crm-f4895`) with **Authentication → Sign-in method → Google** enabled and your service account JSON (`service-account-cb-crm.json`).

---

## Step 1: Add Your Production Domain to Firebase Authorized Domains

Before logging in on your live domain, Firebase must allow OAuth popups from it:

1. Open [Firebase Console](https://console.firebase.google.com/) → select **`cb-crm-f4895`**.
2. Go to **Authentication → Settings → Authorized domains**.
3. Click **Add domain** and add `crm.yourdomain.com` (and `yourdomain.com` if applicable).

---

## Step 2: Connect to Hostinger VPS & Harden OS / Firewall

SSH into your Hostinger VPS:

```bash
ssh root@YOUR_VPS_IP
```

Update packages and configure **UFW firewall** so ONLY SSH (`22`), HTTP (`80`), and HTTPS (`443`) are reachable from the internet (port `3002` and MySQL `3306` remain private on localhost/Docker network):

```bash
apt update && apt upgrade -y
apt install -y ca-certificates curl gnupg git ufw nginx certbot python3-certbot-nginx

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status
```

---

## Step 3: Install Docker & Docker Compose (Skip if already installed on Hostinger Docker VPS)

```bash
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker --version
docker compose version
```

---

## Step 4: Clone the Repository on Hostinger VPS

```bash
mkdir -p /opt/cb-crm
cd /opt/cb-crm
git clone -b feature/backend-api-security https://github.com/babloo844pal/cb-crm.git .
```
*(Once merged to `main`, clone `main` instead. Use an SSH deploy key or fine-grained read-only GitHub token—never embed a personal admin PAT in git URLs.)*

---

## Step 5: Upload Firebase Service Account & Configure `.env`

### 5A. Upload `service-account-cb-crm.json` securely from your local machine
Run this **from your local computer**:

```bash
scp /path/to/service-account-cb-crm.json root@YOUR_VPS_IP:/opt/cb-crm/service-account-cb-crm.json
```

Back **on the VPS**, lock down file ownership so ONLY the container's non-root `nextjs` user (UID `1001`) can read it:

```bash
cd /opt/cb-crm
chown 1001:1001 service-account-cb-crm.json
chmod 400 service-account-cb-crm.json
```

### 5B. Create `/opt/cb-crm/.env`

```bash
cp .env.example .env
nano .env
```

Fill in the production values (remember: if your MySQL password contains `@`, URL-encode it as `%40` in `DOCKER_DATABASE_URL`!):

```env
# --- Scenario A: Standalone MySQL (using docker-compose.yml) ---
MYSQL_DATABASE="cb_crm"
MYSQL_USER="kryda_db_user"
MYSQL_PASSWORD="YOUR_STRONG_DB_PASSWORD"
MYSQL_ROOT_PASSWORD="YOUR_STRONG_ROOT_PASSWORD"
DOCKER_DATABASE_URL="mysql://kryda_db_user:YOUR_URL_ENCODED_PASSWORD@mysql:3306/cb_crm?connection_limit=10"

# --- Scenario B: Reusing existing safegen-mysql (using docker-compose.safegen.yml) ---
# DOCKER_DATABASE_URL="mysql://kryda_db_user:YOUR_URL_ENCODED_PASSWORD@safegen-mysql:3306/cb_crm?connection_limit=10"
# Check exact network name with `docker network ls | grep safegen`
# SAFEGEN_NETWORK="safegen-network"

# Firebase Public Web Config (baked into browser bundle at build time)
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

# Bind only to localhost; Nginx proxies public HTTPS -> 127.0.0.1:3002
APP_BIND_HOST="127.0.0.1"
APP_PORT="3002"
AUTO_DB_PUSH="true"
AUTO_DB_SEED="true"
```

Lock `.env` permissions:

```bash
chmod 600 /opt/cb-crm/.env
```

---

## Step 6: One-Shot Docker Build & Launch

### Option A — Fresh VPS (starts MySQL 8.0 + combined `cb-crm` Frontend/Backend + pushes schema + seeds Admin):

```bash
cd /opt/cb-crm
docker compose up -d --build
```

### Option B — Same VPS already running `safegen-mysql` on `safegen-network`:

First ensure the `cb_crm` database exists and `kryda_db_user` has privileges on it:

```bash
docker exec -i safegen-mysql mysql -uroot -p'YOUR_ROOT_PASSWORD' <<'SQL'
CREATE DATABASE IF NOT EXISTS cb_crm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON cb_crm.* TO 'kryda_db_user'@'%';
FLUSH PRIVILEGES;
SQL
```

Then launch the combined `cb-crm` container connected to `safegen-network`:

```bash
cd /opt/cb-crm
docker compose -f docker-compose.safegen.yml up -d --build
```

### Verify Container Health

```bash
docker ps
docker logs -f cb-crm-app --tail 50
curl -s http://127.0.0.1:3002/api/health
```

Expected response:
```json
{"status":"ok","database":"connected","firebaseAdminConfigured":true,"timestamp":"..."}
```

---

## Step 7: Configure Nginx Reverse Proxy + Free HTTPS SSL (Let's Encrypt)

Create `/etc/nginx/sites-available/cb-crm`:

```bash
cat <<'EOF' > /etc/nginx/sites-available/cb-crm
server {
    listen 80;
    server_name crm.yourdomain.com;

    # Limit body size to prevent payload abuse
    client_max_body_size 5M;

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
        proxy_read_timeout 60s;
    }
}
EOF

ln -sf /etc/nginx/sites-available/cb-crm /etc/nginx/sites-enabled/cb-crm
nginx -t && systemctl reload nginx
```

Issue an automatic HTTPS certificate with Certbot (auto-renews via systemd timer):

```bash
certbot --nginx -d crm.yourdomain.com --non-interactive --agree-tos -m krydacloud@gmail.com --redirect
```

> **Important:** Because `__session` cookies use `Secure` in production, always access the deployed CRM over **`https://crm.yourdomain.com`** (never plain HTTP).

---

## Step 8: Post-Deployment Security & Verification Checklist

1. Open `https://crm.yourdomain.com` → Sign in with **`krydacloud@gmail.com`** via Google.
2. Verify security checks from your local terminal:
   ```bash
   # Health check
   curl -s https://crm.yourdomain.com/api/health

   # Unauthenticated API must return 401
   curl -i https://crm.yourdomain.com/api/bootstrap

   # Cross-origin POST must return 403
   curl -i -X POST -H "Origin: https://evil.example" https://crm.yourdomain.com/api/bookings

   # Verify CSP, HSTS, X-Frame-Options headers
   curl -sI https://crm.yourdomain.com/
   ```
3. **Rotate exposed keys before public launch:** If you pasted your Firebase service account key or GitHub PAT anywhere during development, generate a fresh Firebase service account key in Firebase Console and update `/opt/cb-crm/service-account-cb-crm.json`.

---

## Step 9: Routine Updates & Automated Daily MySQL Backups

### Redeploy latest code in one shot
```bash
cd /opt/cb-crm
git pull origin main
docker compose up -d --build
# (or: docker compose -f docker-compose.safegen.yml up -d --build)
```

### Automated Daily MySQL Backup (Cron)
```bash
mkdir -p /opt/backups/cb-crm && chmod 700 /opt/backups/cb-crm

cat <<'EOF' > /etc/cron.daily/cb-crm-mysql-backup
#!/bin/sh
set -e
source /opt/cb-crm/.env
STAMP=$(date +%Y%m%d-%H%M%S)
docker exec cb-crm-mysql mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction cb_crm \
  | gzip > "/opt/backups/cb-crm/cb_crm-${STAMP}.sql.gz"
find /opt/backups/cb-crm -type f -name "*.sql.gz" -mtime +14 -delete
EOF

chmod 700 /etc/cron.daily/cb-crm-mysql-backup
```
*(If using `safegen-mysql`, replace `cb-crm-mysql` with `safegen-mysql` in the backup script.)*
