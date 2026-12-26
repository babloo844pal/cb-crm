# Voice AI, Telephony & WhatsApp Integration — Complete Dependency & Step-by-Step Setup Guide

> **Audience:** Clear split of responsibilities between **Client (Business Owner)** and **Developer / Technical Team (Your Side)** for taking **Voice AI & SEO Lead Automation** live with `cb-crm` on branch `feature/voice-ai-crm`.

---

## 1. Quick Responsibility Matrix (Who Does What)

| # | Dependency | Who Buys / Owns Account | Who Configures It | Recommended Provider (India) | Est. Monthly Cost (50–60 Calls/Day) |
|---|---|---|---|---|---|
| 1 | **Cloud Telephony & Virtual DIDs** | **Client** (Company KYC + Billing) | **You** (Call flow, DID mapping, Webhooks) | **Exotel** (`exotel.com`) or **Vobiz** / **Plivo** | ₹3,000 – ₹6,000 |
| 2 | **Existing 3+ Regular SEO SIMs** | **Client** (Already owned) | **Client** (Dial `*21*<DID>#` on each SIM) | Existing Jio / Airtel / Vi SIMs | ₹900 – ₹1,800 (existing plans) |
| 3 | **WhatsApp Business API** | **Client** (Already owned) | **You** (Templates + Webhook wiring) | Client's existing BSP (Meta Cloud / Interakt / AiSensy / WATI / Gupshup) | ₹1,200 – ₹2,000 |
| 4 | **Owner Voice Audio** | **Client (Owner)** records audio | **You** upload MP3 (Mode 1) or clone (Mode 2) | **Mode 1:** Real MP3 (**₹0/mo**) · **Mode 2 (Optional):** ElevenLabs / Sarvam | ₹0 (Mode 1) / ₹3k–₹4k (Sarvam) |
| 5 | **AI Brain (Hinglish Chat & Voice)** | **Client** card (or Developer managed) | **You** (API key + system prompt + catalog tool) | **Google Gemini 2.5 Flash** (`aistudio.google.com`) + **Sarvam AI** (`sarvam.ai`, Mode 2 only) | ₹300 – ₹800 (Mode 1) / ₹3.5k–₹4.8k (Mode 2) |
| 6 | **Call Recording Storage (Optional)** | **Client** or **You** | **You** (S3/R2 bucket) | **Cloudflare R2** (`cloudflare.com` — 10 GB Free) | ₹0 – ₹500 |
| 7 | **CRM Hosting & Webhook Setup** | **Client** (Hostinger VPS) | **You** (`.env`, deploy, CRM SEO mapping, QA) | Existing Hostinger VPS (`cb-crm`) | Existing server |

> **Golden Billing Rule for You:** Always open third-party usage accounts (**Exotel/Plivo, WhatsApp API, Sarvam/Bolna, Gemini, ElevenLabs**) on the **Client's business email & card** so usage bills go directly to the client. You charge separately for **Development/Setup** + **Monthly AI Support AMC**.

---

## 2. Dependency-by-Dependency Setup Instructions

### Dependency 1: Indian Cloud Telephony (Exotel / Plivo / Vobiz) + Existing SIM Forwarding

#### What the Client Must Do:
1. **Sign up** at **Exotel** (`https://my.exotel.com/auth/register`) — *preferred for India SMBs* — or **Plivo** (`https://console.plivo.com`) / **Vobiz**.
2. **Submit Indian Business KYC Documents** (required by TRAI telecom rules — takes 1–3 business days):
   - Company PAN Card & GST Certificate (or Proprietorship registration / Shop & Establishment certificate)
   - Business Address Proof & Authorized Signatory Aadhaar/PAN
   - Letter of Authorization on company letterhead
3. **Purchase Virtual Phone Numbers (DIDs):**
   - Buy **1 Virtual DID per SEO SIM** (e.g., if the client has 3 SEO SIMs for South, North, East → buy **3 Virtual DIDs**).
   - Add initial wallet recharge (~₹3,000–₹5,000).
4. **Share with You:**
   - Exotel/Plivo dashboard login (or sub-user admin access) + API Key/Token + the list of Virtual DIDs assigned.
5. **On Go-Live Day (SIM Call Forwarding):**
   - On **each SEO SIM phone**, verify the SIM plan includes free call forwarding to Indian numbers, then dial:
     - **Enable Always Forward:** `*21*<Virtual_DID_Number>#` → Press Call
     - **Disable anytime (Rollback in 5 sec):** `##21#` → Press Call
   - *(Tip: Start by forwarding ONLY **1 pilot SIM** for 3–5 days before enabling the other SIMs!)*

#### What You Must Do:
1. In **Exotel App Bazaar** (or Plivo PHLO/XML):
   - Create an Inbound Call Flow attached to all Virtual DIDs:
     - **Step A (Webhook on Ring):** Call `POST https://<your-crm-domain>/api/voice/webhook` with `eventType: "CALL_STARTED"`, `callerPhone`, and `dialedNumber` (Exotel passes `From` and `To` / `CallTo`).
     - **Step B (Mode 1 — Owner Real Greeting):** Play the branch's 15-second recorded Owner MP3 (*"Namaste, Respectfully Pet Cremation [Branch] ki Google Maps location aur rate list abhi aapke WhatsApp par bhej di gayi hai. Pet ambulance ya manager se baat karne ke liye line par bane rahein..."*).
     - **Step C (Connect to Branch Manager / Mode 2 Voice AI):**
       - In **Mode 1:** Forward the call to that Branch's `managerEscalationPhone` (ring timeout 15s; if unanswered, play polite callback promise + log `ABANDONED` webhook).
       - In **Mode 2:** Connect the SIP/WebSocket stream to **Bolna AI / Sarvam Voice Agent** with `GET /api/voice/catalog` tool and live SIP warm-transfer fallback to `managerEscalationPhone`.
     - **Step D (Post-Call Passthru):** Send `CALL_COMPLETED` webhook with `durationSeconds`, `recordingUrl`, and `outcome`.
   - Include HTTP header `x-voice-api-key: <VOICE_API_SECRET>` on every webhook call.

---

### Dependency 2: WhatsApp Business API (Client Already Has This!)

#### What the Client Must Provide You:
Ask the client for these **4 items** from their existing WhatsApp API provider (**Meta Cloud API / Interakt / AiSensy / WATI / Gupshup**):
1. **Provider Name** (e.g., Interakt, AiSensy, WATI, Gupshup, or Direct Meta Cloud API)
2. **API Key / Permanent Access Token** & **Phone Number ID / WABA ID**
3. **Access to Create & Submit WhatsApp Templates** (Meta takes 5 minutes – 24 hours to approve utility templates)
4. **Permission to Set the Inbound WhatsApp Webhook URL** (needed so when a customer taps buttons or drops a **Live GPS Location Pin** for a Pet Ambulance, `cb-crm` receives it automatically!).

#### Exact 4 WhatsApp Utility Templates to Create & Approve (Meta Category: `UTILITY`):
1. **`site_location_and_rates`** *(Sent immediately after every SEO call)*:
   - Body:
     > *"Namaste {{1}} 🙏 Respectfully Pet Cremation ({{2}}) se sampark karne ke liye dhanyavaad. Hum aapke dukh mein aapke saath hain. Site Location: {{3}} | Starting Service Charges: {{4}}. Kripya neeche apna option chunein:"*
   - Quick Reply Buttons: `📍 Site Directions` | `💰 Full Price List` | `🚑 Need Pet Ambulance` | `📞 Talk to Manager`
2. **`ambulance_pin_request`** *(Sent when customer taps Need Pet Ambulance)*:
   - Body:
     > *"Humari Pet Ambulance seva uplabdh hai 🚑. Kripya WhatsApp mein 📎 (Attach) → Location → Send Your Current Location par tap karke apna pickup pin aur pet ka size bhej dein."*
3. **`ambulance_driver_dispatch`** *(Sent internally to Branch Manager & Ambulance Driver)*:
   - Body:
     > *"🚑 AMBULANCE DISPATCH ({{1}}) | Caller: {{2}} ({{3}}) | Pet: {{4}} | Service: {{5}} | Pickup GPS Pin: {{6}}"*
4. **`missed_call_recovery`** *(Sent automatically if caller hangs up early or manager misses transfer)*:
   - Body:
     > *"Namaste 🙏 Lagta hai aapka call disconnect ho gaya. Respectfully Pet Cremation ({{1}}) 24x7 aapki seva mein hai. Location & charges: {{2}}. Turant callback ke liye yahan reply karein."*

#### What You Must Do (Phase 2 Code Wiring):
- Once the client shares their provider name & API key, we add a tiny provider adapter in `src/lib/server/whatsappApi.ts` and trigger it directly from `POST /api/voice/webhook` (and receive customer GPS pins on `POST /api/whatsapp/webhook`!).

---

### Dependency 3: Owner's Voice Recording (Mode 1 vs. Mode 2)

#### What the Client (Owner) Must Do:
- **For Mode 1 (₹0/month — Recommended Launch):**
  - Record **one 15-second warm MP3 per branch** (plus one 12-second "All lines busy / callback in 5 mins" clip) in a quiet room (fan/AC OFF) using a phone voice memo or basic lapel mic (e.g., Boya BY-M1, ~₹800).
  - Example Hinglish script (15 seconds):
    > *"Namaste, Respectfully Pet Cremation [Branch Name] mein aapka swagat hai. Hum aapke dukh mein aapke saath hain. Humari location aur sabhi sevaon ke charges abhi aapke WhatsApp par bhej diye gaye hain. Pet Ambulance ya manager se seedhe baat karne ke liye kripya line par bane rahein."*
- **For Mode 2 (Optional — Live Conversational AI Voice):**
  - If using **Sarvam AI** (`sarvam.ai`): No recording needed for the conversation voice (uses natural Indian Hinglish voices at ~₹1.80/min) — pair with the Owner's real 15-second greeting clip!
  - If using **ElevenLabs Owner Voice Clone** (`elevenlabs.io`, Pro plan $99/mo): Owner records **15–20 minutes** of clean Hinglish + English speech (WAV/MP3, no echo/background noise) and uploads to ElevenLabs Professional Voice Cloning to generate a `VOICE_ID`.

---

### Dependency 4: AI Brain & Hinglish Voice Models (Where to Buy)

1. **Google Gemini 2.5 Flash API** *(Used in BOTH Mode 1 WhatsApp AI & Mode 2 Voice AI — ~₹300–₹800/month)*:
   - **Where:** `https://aistudio.google.com/apikey` (or Google Cloud Vertex AI for GST invoicing in India)
   - **Setup:** Enable billing on the client's Google Cloud project → Generate API Key → Set monthly budget alert at ₹2,000.
2. **Sarvam AI (Mode 2 Only — India-Built Hinglish STT + TTS, INR Billing)**:
   - **Where:** `https://dashboard.sarvam.ai/`
   - **Setup:** Create client account → Add prepaid INR credits (starts small, ~₹2,000–₹5,000) → Generate API Key.
3. **Bolna AI (Optional Mode 2 Managed Orchestrator — Fastest Setup with Exotel/Plivo)**:
   - **Where:** `https://platform.bolna.ai/`
   - **Setup:** Connect Exotel/Plivo credentials + Gemini Flash key + Sarvam/ElevenLabs key + paste our `cb-crm` catalog & webhook URLs.

---

### Dependency 5: Permanent Call Recording Storage (Optional — Cloudflare R2)

- **Why:** Exotel/Bolna delete call recordings after 30–90 days.
- **Where:** `https://dash.cloudflare.com/` → **R2 Object Storage** (First **10 GB/month is FREE** with zero bandwidth egress fees — easily holds ~15,000+ call MP3s!).
- **Setup (Your Side):** Create bucket `cb-crm-call-recordings`, generate R2 API keys, and mirror recording URLs asynchronously when Phase 2 goes live.

---

## 3. Your Side — `cb-crm` Server & CRM Configuration Checklist (Ready Right Now!)

Everything for **Phase 1** is already built on branch `feature/voice-ai-crm`. Follow these steps to activate it:

### Step 1: Generate & Add `VOICE_API_SECRET` to `.env`
On your server / local machine, generate a strong 64-character hex secret:
```bash
openssl rand -hex 32
```
Add it to `cb-crm/.env` (and `.env.local` for local dev):
```env
VOICE_API_SECRET="<paste-generated-64-char-hex-secret>"
```

### Step 2: Sync MySQL Schema & Seed Default SEO Lines
```bash
npx prisma db push
npm run db:seed
```
*(Docker deployments run both automatically on container startup via `scripts/docker-entrypoint.sh`.)*

### Step 3: Configure Real Branch SEO Numbers Inside `cb-crm`
1. Log in as **Super Admin / Admin**.
2. Open **Sidebar → Voice AI & Leads → SEO Numbers & Webhooks**.
3. Edit the 3 seeded lines (and add any extra SEO numbers):
   - **Published SEO SIM:** Client's actual SEO phone number (e.g., `+91 98xxx xxxxx`)
   - **Cloud Virtual DID:** The Exotel/Plivo DID mapped to that SIM
   - **Mapped Branch:** Exact `Location` in `cb-crm`
   - **Branch Google Maps Site Pin URL:** Exact Google Maps link for that burial/cremation site
   - **Branch Manager Phone:** Mobile number for live escalation / callback alerts
   - **Ambulance Dispatch Phone:** Driver / coordinator WhatsApp number for ambulance pickups
   - **Voice AI Mode:** `Mode 1: Owner Voice + WhatsApp AI` or `Mode 2: Hinglish AI Voice + WhatsApp`

### Step 4: Verify Live Endpoints Before Connecting Exotel/Bolna
1. **In-App Test (Zero External Accounts Needed):**
   - Go to **Voice AI & Leads → Leads & Call Inbox → Click "Test AI Call"**.
   - Test all 3 scenarios (`Self-Visit + Pin`, `Ambulance GPS`, `Human Escalated`).
   - Verify 1-tap **Send Site Pin**, **Dispatch Ambulance**, and **Book & Bill** (confirming auto-fill into the unified Billing Screen and automatic status flip to `BOOKED`!).
2. **External Webhook Curl Test (Simulating Exotel / Bolna):**
   ```bash
   # 1. Test Live Catalog Lookup
   curl -H "x-voice-api-key: $VOICE_API_SECRET" \
     "https://your-crm-domain.com/api/voice/catalog?dialedNumber=+919876500001"

   # 2. Test Inbound Ambulance Pin Webhook
   curl -X POST "https://your-crm-domain.com/api/voice/webhook" \
     -H "Content-Type: application/json" \
     -H "x-voice-api-key: $VOICE_API_SECRET" \
     -d '{
       "eventType": "AMBULANCE_PIN_RECEIVED",
       "callerPhone": "+91 98112 44556",
       "dialedNumber": "+91 98765 00001",
       "customerName": "Rohan Malhotra",
       "petName": "Bruno",
       "petType": "Dog",
       "serviceInterest": "CREMATION",
       "pickupAddress": "GK-1 South Delhi",
       "pickupLatitude": 28.5494,
       "pickupLongitude": 77.2426
     }'
   ```

---

## 4. Safe Go-Live Rollout Checklist

1. **Day 1–2:** Client completes Exotel/Plivo KYC, shares WhatsApp API provider credentials, and records Owner's 15-second branch greeting MP3s.
2. **Day 3–4 (Phase 2 Wiring):** You plug in the WhatsApp API sender + inbound GPS pin receiver + Exotel call flow.
3. **Day 5–7 (1-SIM Pilot):** Turn on `*21*<DID>#` forwarding on **only 1 SEO SIM**. Review every single lead, WhatsApp message, ambulance pin, and escalation in `cb-crm`.
4. **Day 8+ (Full Rollout):** Enable call forwarding on all remaining SEO SIMs. Monitor conversion rate per SEO line directly inside **Voice AI & Leads**!
