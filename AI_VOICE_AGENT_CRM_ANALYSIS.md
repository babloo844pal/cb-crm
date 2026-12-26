# AI Voice Agent + Multi-Number SEO Lead Automation — Deep Analysis & Solution Blueprint

> **Scope:** Strategic & technical architecture analysis for automating high-volume inbound SEO calls across **3+ business phone numbers** using a **Multi-Language AI Voice Agent** (with **Local Owner Voice**), **WhatsApp automation**, **live human fallback**, and **end-to-end CRM lead tracking** inside `cb-crm`.  
> *(Analysis & recommendation only — no code written.)*

---

## 1. Deep Problem Diagnosis (Why Current Human Calling Leaks Revenue)

In **Pet Memorial Services (Cremation & Burial)**, inbound SEO calls are completely different from ordinary sales calls:

1. **High Emotion & Immediate Urgency:** A pet parent calls right after losing a beloved companion — often early morning, late night, or weekends. They need **calm empathy, clear pricing, and immediate reassurance** within the first 15 seconds.
2. **Zero Tolerance for Missed or Poor Calls:** If a call rings out, goes to busy tone, or is answered by an untrained staff member who sounds hurried/confused about burial vs. cremation pricing, the caller immediately dials the next Google search result.
   - **Cost of 1 missed lead:** ₹8,000 – ₹17,500 initial booking **+ ₹5,000/yr recurring Name Plate renewal**. Losing just **5 leads/month = ₹50,000–₹90,000+ lost monthly revenue**.
3. **Multi-Number SEO Blind Spot (3+ Numbers):** When multiple numbers are listed across Google Business Profiles, website pages, and city landing pages:
   - Calls scatter across different phones/SIMs.
   - Nobody knows **which SEO number** produced how many calls, how many were missed, or how many converted to paid bills.
   - Staff forget to follow up on WhatsApp or enter leads into the CRM.
4. **High Staff Cost + Inconsistent Quality:** Hiring trained, empathetic, bilingual (Hindi + English) receptionists 24×7 across 3+ numbers costs ₹60,000–₹1,20,000+/month and still suffers from attrition, mood variations, and night-shift gaps.

---

## 2. Target Solution Architecture (End-to-End Flow)

Every single inbound call across **all 3+ SEO numbers** flows into one unified AI + Human Hybrid Engine connected directly to **Peaceful Paws CRM** and **WhatsApp**.

```mermaid
flowchart TD
    SEO["3+ SEO Phone Numbers\n(South / North / East / Google Ads / Website)"] --> TEL["Indian Cloud Telephony / SIP Layer\n(Exotel / Plivo / Vobiz / Tata Tele)\nCaptures Caller ID + Dialed SEO Number (DID)"]

    TEL --> AI["AI Voice Agent Orchestrator\n• Multi-Language (Hindi / English / Hinglish / Regional)\n• Cloned Owner Voice (Warm, Calm, Empathetic)\n• Sub-second Latency + Interruption (Barge-In) Handling"]

    AI --> KB["Live CRM Knowledge Sync\n• Branch Addresses & Supported Services\n• Active Packages & Pricing\n• Pickup / Viewing Room / Urn FAQs"]

    AI --> DEC{"Caller Satisfied?\nIntent & Sentiment Check"}

    DEC -->|"Yes — Info / Booking Intent"| WA["Instant WhatsApp Automation\n• Condolence Message + Pricing Card\n• Google Maps Location Pin\n• Booking / Pickup Confirmation"]
    DEC -->|"Dissatisfied / Complex Query /\nAsks for Human / High Distress"| ESC["Live Warm Transfer\n(Backend Support / Branch Manager)"]

    ESC -->|"Human Answers (<15s)"| HUMAN["Support Staff Receives Call\n+ Instant WhatsApp/CRM Brief\n(Caller Name, Pet, Summary)"]
    ESC -->|"Human Busy / Unanswered"| CATCH["AI Catches Call Back Gracefully\nPromises 5-Min Callback\nFlags URGENT Alert to Manager/Owner"]

    AI --> CRM["Peaceful Paws CRM (cb-crm)\n• Auto-Creates Lead (ZERO Dropped Leads)\n• Saves Recording, Transcript & SEO Source\n• 1-Click 'Convert Lead -> Billing Screen'"]
    WA --> CRM
    HUMAN --> CRM
    CATCH --> CRM
```

---

## 3. Core Capabilities Mapped to Every Business Requirement

### A. Keeping All 3+ Existing SEO Numbers (Zero SEO Ranking Loss)
- **Do NOT change published SEO phone numbers.**
- Either **port/connect** those numbers to an Indian cloud telephony provider (**Exotel / Plivo / Tata Tele / Vobiz**) OR set **unconditional/no-answer call forwarding** from each existing SIM/landline to dedicated virtual DID numbers mapped 1-to-1 (`SEO-South`, `SEO-North`, `SEO-East`, `Website-Main`).
- **Result:** The system knows *exactly* which SEO campaign/city brought every call, and **100% of calls are answered on the 1st ring — 24×7 — even if 10 people call at the exact same second!**

### B. Multi-Language + Natural Hinglish (Critical for India)
- Indian callers rarely speak textbook Hindi or pure English — they naturally switch mid-sentence (*"Bhaiya mera dog expire ho gaya hai, South Delhi mein cremation ka kya charge hai?"*).
- The voice agent auto-detects language from the caller's **first sentence** and replies naturally in the same style (**Hindi, English, Hinglish**, plus Punjabi/Marathi/Gujarati/Tamil if expanding to other cities).
- **Important nuance:** Use **Indian-accent-tuned STT (Speech-to-Text)** such as **Sarvam AI (Saarika/Bulbul)** or **Deepgram Nova-3**, NOT generic US-only speech recognition, so Indian names, localities, and emotional speech are understood cleanly.

### C. Local Owner Voice Cloning (Trust & Empathy)
- Record **15–30 minutes** of clean, calm, warm audio from the business owner (speaking naturally in both English and Hindi/Hinglish) to create a **Professional Voice Clone** (e.g., **ElevenLabs Professional Voice Cloning** or **Cartesia**).
- **Why this works so well:** Every caller hears the owner's familiar, reassuring, dignified tone — eliminating rude/untrained staff impressions completely.
- > [!IMPORTANT]
  > **Transparency & Trust Best Practice:** Always obtain explicit written consent from the owner for voice cloning, and design the greeting gracefully (e.g., *"Namaste, welcome to Respectfully Pet Cremation, I am the virtual assistant speaking on behalf of [Owner Name]'s desk — how may I help you and your pet right now?"*). This builds instant trust while avoiding awkwardness if transferred to a different human voice later.

### D. Smart Human Escalation (Zero Frustration Guarantee)
The AI must **never trap** an upset or grieving caller. Live **Warm Transfer** triggers automatically on any of these **6 conditions**:
1. **Explicit Request:** Caller says *"human se baat karao"*, *"owner/manager se connect karo"*, *"real person"*.
2. **Dissatisfaction / Negative Sentiment:** AI detects frustration, anger, or confusion in tone/words.
3. **Repeated Misunderstanding:** AI fails to understand the caller **2 times in a row**.
4. **High Distress / Special Case:** Urgent home pickup coordination, veterinary hospital referral, large/unusual animal, or VIP custom request.
5. **Price Negotiation / Discount Request:** Anything outside standard tariff cards.
6. **Ready-to-Dispatch Confirmation:** Caller wants to immediately schedule a pickup van right now.

**What makes the transfer feel "human" (Warm Handoff):**
- Before bridging the call to the backend support team, the system fires a **real-time WhatsApp/CRM summary** to the support agent:  
  `[URGENT TRANSFER] Caller: Ramesh (+91 98xxx) | Pet: Bruno (Dog) | Need: Cremation + Urn | Area: South Delhi | Reason: Asked for pickup timing`
- The support agent greets the caller by name **without forcing a grieving family to repeat their story**.
- **Safety Net:** If the support team doesn't pick up within **12–15 seconds**, the AI seamlessly catches the call back, reassures the caller (*"Our support specialist is on another family call — I've marked your number as Priority #1 and sent our details on WhatsApp; they will call you back within 5 minutes"*), and triggers an **URGENT RED ALERT** in the CRM + owner's WhatsApp.

### E. Zero Lead Drop + Deep Integration with `cb-crm`
Every single call — even a 10-second hangup or missed transfer — creates/updates a **Lead** inside `cb-crm` (reusing your existing MySQL + Prisma + Next.js backend!):

| New CRM Module / Entity | What It Tracks Automatically |
|---|---|
| **`Lead` & `CallLog` Tables** | Caller phone, **Dialed SEO Number / Source**, detected language, branch, Pet Name & Type, Service Interest (`BURIAL` / `CREMATION`), pickup area, AI call summary, full transcript, audio recording URL, sentiment (`CALM / DISTRESSED / DISSATISFIED`), escalation flag, and Lead Status (`NEW → AI_HANDLED → ESCALATED → FOLLOW_UP → BOOKED / LOST`). |
| **Live Lead Inbox in `cb-crm`** | Branch Managers & Admins see every call in real time, listen to recordings, read Hindi/English summaries, and track unresolved callbacks. |
| **1-Click "Convert Lead → Billing Screen"** | Just like our unified Renewal flow in [CustomerBooking.tsx](src/components/CustomerBooking.tsx), clicking **"Book Lead"** opens the **exact same single Billing Screen** with Customer Name, Phone, Pet Name, Service Type & Branch **pre-filled from the AI call**! |
| **SEO Attribution Analytics on Dashboard** | Owner finally sees true ROI per number: *e.g., South SEO Number → 180 calls → 142 qualified leads → 58 paid bills (₹7.1L revenue) → 40.8% conversion rate*. |

### F. Official WhatsApp Integration (Closing the Loop)
Connected via **WhatsApp Business Cloud API** (Meta Official API / Interakt / AiSensy / Gupshup — avoids WhatsApp number bans!):
- **During / Immediately After Call:** Auto-sends polite condolence message + chosen branch Google Maps pin + transparent service brochure/pricing + callback confirmation.
- **If Caller Hung Up Early (Abandoned Call):** Within 30 seconds, sends a gentle WhatsApp message (*"We noticed your call got disconnected. Whenever you're ready, reply here or tap to request an immediate callback — we're here 24/7."*). **Recovers 20–35% of dropped calls automatically!**
- **Automated Follow-Up:** If a lead hasn't booked within 2 hours (and wasn't marked lost), sends one gentle check-in — never spammy.

---

## 4. Deep Comparison of 3 Technical Approaches (And Which Approach Is Best)

| Criteria | **Approach 1: Managed Voice AI Platform + Indian SIP** *(Retell AI / Bolna AI / Vapi + Exotel/Plivo + ElevenLabs)* | **Approach 2: Custom Self-Hosted AI Stack** *(LiveKit Agents / Pipecat + Sarvam/Deepgram + Gemini Live/OpenAI + Exotel SIP)* | **Approach 3: Traditional IVR + WhatsApp Chatbot** *(Press 1 for Burial, Press 2 for Cremation)* |
|---|---|---|---|
| **Conversation Quality & Empathy** | **Excellent** — natural turn-taking, barge-in handling, <800ms latency, smooth warm transfer built-in | **Excellent** — full low-level tuning for Indian accents & custom prompts | **Poor** — feels cold & robotic to grieving pet parents; high hangup rate |
| **Hindi / Hinglish Support** | **Very Good–Excellent** (Bolna AI is India-built with Sarvam/Deepgram + Exotel native support; Retell AI supports multilingual + ElevenLabs Flash v2.5) | **Best possible** (can combine Sarvam AI Indian STT/TTS + Gemini/GPT-4o-mini directly) | Basic menu prompts only |
| **Owner Voice Cloning** | **Built-in** (plug ElevenLabs Voice ID directly in minutes) | **Supported** (via ElevenLabs / Cartesia API) | Pre-recorded static clips only (cannot answer questions dynamically) |
| **Time to Launch** | **2 – 3 weeks** (fastest time-to-value) | **6 – 8 weeks** (requires dedicated voice infra engineering & WebRTC/SIP maintenance) | 1 week |
| **Ongoing Engineering Overhead** | **Low** — platform handles VAD, interruption, jitter, SIP keepalive, call recording | **High** — you must maintain SIP servers, audio streaming, barge-in, retries, scaling | Low |
| **Per-Minute Running Cost (India)** | **~₹9 – ₹15 / min** (Telephony + AI Platform + LLM + ElevenLabs Voice) | **~₹5 – ₹8 / min** (Raw APIs + Telephony + VPS hosting) | ~₹1.5 – ₹2 / min (but loses high-value leads!) |
| **CRM & Warm Transfer Integration** | **Native Webhooks + Function Calling + SIP Transfer** straight into `cb-crm` | Full custom control via `cb-crm` APIs | Limited |

---

### Recommended Approach & WHY It Is the Best Choice

> [!TIP]
> **Recommended Strategy: Approach 1 First (Managed India-Ready Voice AI Platform + Exotel/Plivo SIP + ElevenLabs Owner Voice + `cb-crm` Lead Hub), with Clean Webhook Abstraction so you can migrate to Approach 2 later ONLY if volume exceeds ~5,000+ minutes/month.**

**Why this hybrid phased approach beats every alternative:**
1. **Production Reliability in Weeks, Not Months:** Voice AI has tricky real-world edge cases (background noise, crying/pauses, phone line echo, user interrupting mid-sentence, SIP transfer drops). Platforms like **Bolna AI** (India-focused, native Exotel/Plivo + Indian languages) or **Retell AI** (enterprise-grade warm transfers, ultra-reliable barge-in, native ElevenLabs) have already solved these telecom headaches.
2. **Zero Vendor Lock-In for Your Business Data:** All **Leads, Recordings, Transcripts, SEO Attribution, WhatsApp logs, Bookings, and Bills** live inside **your own MySQL database (`cb-crm`)**. The Voice AI layer is just a pluggable frontend connected via clean API webhooks — if you ever want to switch from Retell/Bolna to self-hosted LiveKit/Pipecat later to cut per-minute costs at scale, **your CRM, WhatsApp, and SEO numbers stay 100% untouched!**
3. **Best Possible Indian Hinglish + Owner Voice Combo:**
   - **Telephony:** **Exotel** or **Plivo** or **Vobiz** (Indian local `+91` numbers, TRAI-compliant, clean SIP trunking, warm call transfer to Indian mobile/landline support numbers).
   - **Speech-to-Text (STT):** **Deepgram Nova-3 (Multilingual)** or **Sarvam AI** (specifically trained on Indian English & Hindi accents).
   - **LLM Brain:** **Gemini 2.5 Flash** or **GPT-4o-mini** (ultra-fast `<400ms` first token, strong Hindi/Hinglish reasoning, reliable tool calling to query `cb-crm` live pricing & trigger warm transfers).
   - **Voice (TTS):** **ElevenLabs Flash v2.5** with the **Owner's Professional Voice Clone** (low latency + warm, natural Indian English & Hindi pronunciation).
   - **WhatsApp:** **Meta WhatsApp Business Cloud API** (via AiSensy / Interakt or direct Meta Cloud API from `cb-crm` backend).

---

## 5. Expected Cost vs. Business ROI (Realistic India Estimate)

Assume the business receives **~1,000 inbound SEO calls/month** across 3+ numbers, averaging **2.5 minutes/call = 2,500 AI voice minutes/month**:

| Cost Component | Estimated Monthly Cost (INR) | Notes |
|---|---|---|
| Indian Cloud Telephony (Exotel/Plivo/Vobiz, 3–5 numbers + minutes) | ₹4,500 – ₹7,000 | Inbound calls + human transfer legs |
| Voice AI Stack (Orchestrator + STT + LLM + ElevenLabs Owner Voice Clone) | ₹18,000 – ₹28,000 | ~₹7–₹11/min (drops further if switching to Approach 2 at scale) |
| WhatsApp Business API (1,000–1,500 utility/service conversations) | ₹1,000 – ₹2,000 | Service replies within 24h window are mostly free; utility templates ~₹0.15–₹0.35 |
| **Total AI Automation Running Cost** | **~₹24,000 – ₹37,000 / month** | Covers **24×7×365**, unlimited simultaneous calls, all 3+ numbers |

**Compare Against Current Human-Only Model & Lead Recovery:**
- **Staffing Saved:** Replacing or downsizing 2–3 shifts of dedicated phone operators (typically ₹45,000–₹90,000/month) → **immediate operational savings**, while keeping just **1–2 trained backend support staff** exclusively for **high-intent escalations & dispatch**!
- **Leads Saved (The Biggest ROI!):** Even if AI captures just **10 previously missed/poorly-handled calls/month** that convert at an average ticket of **₹12,000**, that alone adds **+₹1,20,000/month in recovered revenue** — paying for the entire AI system **3×–5× over every single month!**

---

## 6. Risk Analysis & Practical Guardrails

| Risk | How Our Design Prevents It |
|---|---|
| **AI quotes wrong price or unavailable service** (e.g., offers Burial at a Cremation-only branch) | AI does **not** guess from static text — it calls a live `cb-crm` read-only tool (`GET /api/voice/catalog`) to read exact active branches, supported services, and current tariffs! |
| **Grieving caller feels uncomfortable talking to AI** | Soft, empathetic script + immediate 1-phrase escape (*"If you'd prefer speaking directly with our support coordinator, just say 'connect me' anytime"*) + auto-escalation on distress/frustration. |
| **High latency / awkward pauses on Indian mobile networks** | Use streaming STT + fast Flash LLM + ElevenLabs Flash v2.5 + regional Mumbai/Singapore servers to keep response latency under **700–900ms**. |
| **Support team misses a transferred call** | 12–15s ring timeout → AI gracefully catches the call back + sends WhatsApp confirmation + fires urgent alert to Manager & Owner. |
| **WhatsApp number gets banned** | Use **Official Meta WhatsApp Business Cloud API** (never unofficial WhatsApp Web scrapers) with pre-approved utility templates. |

---

## 7. Recommended Phased Rollout (Zero-Risk Implementation Plan)

| Phase | Timeline | Scope & Goal |
|---|---|---|
| **Phase 1: CRM Lead Hub & Call Tracking Foundation** | Week 1 | Add `Lead` & `CallLog` tables + **Leads Inbox** + **SEO Source Analytics** + **1-Click "Convert Lead → Unified Billing Screen"** inside `cb-crm`. |
| **Phase 2: Pilot on 1 SEO Number + After-Hours/Overflow** | Week 2 | Connect Exotel/Plivo + Voice AI (Hindi/English/Hinglish) + Owner Voice Clone + WhatsApp auto-message on **1 SEO number** first. Monitor every recording & tune prompt empathy/pronunciation. |
| **Phase 3: Live Warm Transfer + Backend Support Desk** | Week 3 | Enable sentiment/dissatisfaction escalation + live warm transfer with pre-call WhatsApp/CRM brief + missed-transfer AI catchback + urgent callback alerts. |
| **Phase 4: Rollout to All 3+ SEO Numbers + Optimization** | Week 4+ | Route all remaining SEO numbers through the engine. Review conversion analytics by SEO number; if volume grows past ~5,000 mins/month, optionally evaluate Approach 2 (self-hosted LiveKit/Sarvam) to cut per-minute costs by ~40%. |

---

## 8. Tailored Execution Blueprint (Calibrated to Your Exact Inputs)

> **Confirmed Client Profile:**
> - **Volume:** **50–60 calls/day** across all numbers (**~1,650 calls/month** ≈ **~3,500–4,200 voice mins/month**)
> - **Existing Numbers:** **3+ Regular SIM Cards** (Jio / Airtel / Vi)
> - **Languages:** **Hinglish & English**
> - **Voice:** Owner ready to record **15–20 minutes** of clean voice audio
> - **WhatsApp:** **Official WhatsApp Business API already active**

### 8.1 How to Connect Regular SIM Cards with Zero SEO Impact (Day-1 Architecture)

Do **not** change any phone numbers on Google Business Profiles or SEO pages. Instead, use **1-to-1 SIM Call Forwarding → Dedicated Cloud Virtual DIDs**:

```mermaid
flowchart LR
    SIM1["Regular SIM #1\n(SEO South)"] -->|"Call Forward (*21*)"| DID1["Cloud Virtual DID #1\n(Tagged: SEO-SOUTH)"]
    SIM2["Regular SIM #2\n(SEO North)"] -->|"Call Forward (*21*)"| DID2["Cloud Virtual DID #2\n(Tagged: SEO-NORTH)"]
    SIM3["Regular SIM #3\n(SEO East / Web)"] -->|"Call Forward (*21*)"| DID3["Cloud Virtual DID #3\n(Tagged: SEO-EAST)"]

    DID1 --> TELE["Exotel / Plivo / Vobiz\n(Passes Caller + Which DID Was Dialed)"]
    DID2 --> TELE
    DID3 --> TELE

    TELE --> VOICE["AI Voice Agent\n(Bolna AI or Retell AI)\nHinglish + English\nOwner Cloned Voice"]
    VOICE --> CRM["Peaceful Paws CRM (cb-crm)\nLeads Inbox + SEO ROI + 1-Click Billing"]
    VOICE --> WA["Client's Existing\nWhatsApp Business API"]
    VOICE -->|"Dissatisfied / Complex"| SUP["Backend Human Support\n(Live Warm Transfer + WhatsApp Brief)"]
```

**Why 1-to-1 Call Forwarding works cleanly at 50–60 calls/day:**
- 50–60 calls/day averages **~4–6 calls/hour** across 3+ SIMs (~1.5–2 calls/hour per SIM).
- Each SIM stays active (keeps receiving SMS/OTPs normally), while **Unconditional Call Forwarding (`*21*<VirtualDID>#`)** instantly sends every voice call to its matching Virtual DID in `<1 second`.
- Because each SIM maps to its own Virtual DID, **`cb-crm` knows with 100% accuracy which exact SEO SIM generated every call and booking**.
- **Bonus:** You can toggle forwarding ON/OFF on any SIM in 5 seconds during pilot testing (zero risk!).

---

### 8.2 Exact Recommended Tech Stack for This Profile

| Layer | Recommended Choice | Why This Exact Choice Fits Best |
|---|---|---|
| **Cloud Telephony (India)** | **Exotel** or **Vobiz / Plivo** (3–5 Virtual DIDs + SIP) | Native Indian `+91` numbers, reliable TRAI-compliant warm transfer to Indian support mobiles, low latency to Mumbai servers. |
| **Voice AI Platform** | **Bolna AI** *(best India-native option)* **OR Retell AI** *(best enterprise warm-transfer UX)* | **Bolna AI** has out-of-the-box Exotel/Plivo + Sarvam/Deepgram + ElevenLabs integration built for Indian Hinglish. **Retell AI** shines for ultra-smooth barge-in + warm transfer whisper. *(Recommend testing both with a 15-min live Hinglish call test before locking in!)* |
| **Speech Recognition (STT)** | **Deepgram Nova-3 (Multilingual)** or **Sarvam AI** | Handles rapid Hindi-English mixing (*"dog expire ho gaya, cremation timing kya hai?"*) accurately even with emotional voices. |
| **AI Brain (LLM)** | **Gemini 2.5 Flash** or **GPT-4o-mini** | Sub-400ms response speed, empathetic Hinglish phrasing, accurate live tool-calling to fetch branch prices from `cb-crm`. |
| **Owner Voice Clone (TTS)** | **ElevenLabs Creator/Pro Plan — Professional Voice Clone (Flash v2.5)** | Uses the owner's 15–20 min recording for warm, natural Hinglish & English delivery at ultra-low latency. |
| **WhatsApp Automation** | **Client's Existing WhatsApp Business API** | Triggered directly from `cb-crm` webhook on call start (transfer brief), call end (pricing + map pin), and abandoned call recovery. |
| **Lead & Billing Core** | **Peaceful Paws CRM (`cb-crm`)** | Add **Leads & Call Inbox** + **SEO Attribution** + **1-Click "Book Lead"** into the existing unified Billing Screen. |

---

### 8.3 Exact Monthly Budget Estimate (at 50–60 Calls/Day ≈ 3,800 Mins/Month)

| Item | Approach 1: Managed Platform *(Recommended Phase 1)* | Approach 2: Self-Hosted LiveKit + Sarvam *(Optional Scale-Up Later)* |
|---|---|---|
| Indian Cloud Telephony (3–5 Virtual DIDs + ~4,200 mins incl. transfers) | ₹6,500 – ₹8,500 | ₹6,500 – ₹8,500 |
| Voice AI Platform + STT + LLM (~3,800 AI mins) | ₹22,000 – ₹32,000 | ₹8,000 – ₹13,000 (Raw APIs + VPS) |
| ElevenLabs Professional Voice Clone (Pro/Scale tier for ~3,800 mins) | ₹8,000 – ₹12,000 | ₹8,000 – ₹12,000 |
| Existing WhatsApp API (~1,800 utility/service msgs) | ₹1,000 – ₹2,000 | ₹1,000 – ₹2,000 |
| **Estimated Total Monthly Running Cost** | **₹37,500 – ₹54,500 / month** *(~₹22–₹32 per lead handled 24×7!)* | **₹23,500 – ₹35,500 / month** *(requires ongoing DevOps/voice eng maintenance)* |

> [!TIP]
> **Unit Economics Check:** At **~₹25–₹32 per inbound call** handled 24×7 in the owner's calm voice with instant WhatsApp follow-up and CRM logging, recovering just **4 to 5 extra bookings/month** (out of 1,650 calls!) pays for the **entire system**, while cutting frontline calling staff costs and lifting service quality across every single call.

---

### 8.4 Owner Voice Recording Checklist (15–20 Minutes)

To get a remarkably natural, empathetic **Hinglish + English** clone in ElevenLabs:
1. **Environment:** Quiet closed room (AC & ceiling fan OFF, curtains closed to avoid echo).
2. **Microphone:** Decent wired lapel/USB mic (or modern iPhone Voice Memos held ~6 inches away, steady volume).
3. **Content Mix (~18–20 mins total):**
   - **60% Natural Hinglish:** Real sentences the owner actually uses with grieving pet parents (*"Namaste, main samajh sakta hoon yeh aapke liye kitna mushkil samay hai..."*, explaining burial vs. cremation, urns, name plates, timings, pickup).
   - **40% Warm Indian English:** Clear, gentle pace — include Indian currency numbers (*"₹8,000"*, *"₹11,500"*, *"₹13,000"*), branch names, and common Delhi NCR / local city areas.
4. **Tone:** Calm, respectful, slightly slower than normal conversation — never rushed, never overly loud/salesy.

---

### 8.5 Exact Changes We Would Build Inside `cb-crm` (When Ready)

1. **Database (`prisma/schema.prisma`):** Add `SeoNumber` (maps each SIM/DID to branch & SEO label), `Lead`, and `CallLog` tables (linked optionally to `CustomerBooking`).
2. **Secured Voice Agent APIs:**
   - `GET /api/voice/catalog` — returns live branches, services, combo prices & FAQs so the AI never quotes outdated rates.
   - `POST /api/voice/webhook` — receives call start / live escalation / call end events, saves recording + transcript + sentiment, triggers the client's **WhatsApp Business API**, and alerts support on escalations.
3. **New "Leads & Call Inbox" Tab in `cb-crm`:**
   - Filterable by `All | Urgent Callback | Escalated | AI Handled | Booked | Missed/Dropped` and by **SEO Number**.
   - Audio recording player + Hinglish/English summary + WhatsApp status.
   - **1-Click "Convert to Booking & Bill"** button → jumps straight into the existing unified [CustomerBooking.tsx](src/components/CustomerBooking.tsx) with Customer Name, Phone, Pet Name, Service Type & Branch auto-filled!
4. **Dashboard SEO Conversion Card:** Shows Calls → Leads → Paid Bookings → Revenue per SEO number for the Owner.

---

## 9. Final Vendor Pick, Phase 1 vs. Phase 2 Breakdown & All Hidden Costs (Client Billing Guide)

### 9.1 Clear Vendor Recommendation (Best Quality + Lowest Cost for India Hinglish)

Between **Bolna AI** and **Retell AI** for **50–60 Indian Hinglish calls/day (~3,800 mins/month)**:

> [!TIP]
> **Winner: Bolna AI + Exotel/Plivo + Deepgram Nova-3 / Sarvam + Gemini 2.5 Flash + ElevenLabs Flash v2.5 (Owner Voice Clone)**

**Why Bolna AI wins over Retell AI for this exact client:**
1. **Built Specifically for Indian Hinglish & Indian Telecom:** Native integration with **Exotel & Plivo** (no messy international Twilio SIP routing or extra latency hops to US servers) and native support for **Sarvam AI** (Indian speech models) alongside Deepgram + ElevenLabs.
2. **Lower Per-Minute Cost (20–30% Cheaper than Retell):**
   - **Bolna AI:** Lower platform fee (~$0.02–$0.04/min) + you plug in your own API keys (Deepgram/Sarvam + Gemini Flash + ElevenLabs + Exotel) at **raw wholesale rates** → effective total **~₹9 – ₹12/min**.
   - **Retell AI:** Higher bundled platform markup + ElevenLabs add-on + SIP trunking overhead → effective total **~₹13 – ₹17/min** (~₹15,000–₹20,000/month extra for the same 3,800 minutes!).
3. **Future-Proof Escape Hatch:** Because all lead data, pricing tools, and WhatsApp triggers live in **`cb-crm`**, if the client scales past **6,000+ mins/month** later, we can swap Bolna AI to a self-hosted **LiveKit + Sarvam** engine to drop running costs by another ~35% without rebuilding the CRM.

*(Recommended sanity step before committing to annual plans: spend ₹1,000 on a 20-minute side-by-side live Hinglish test call with the Owner's cloned voice on Bolna AI so the client hears the exact quality firsthand!)*

---

### 9.2 Exact Scope: Phase 1 vs. Phase 2 (What Happens When You Say "Yes")

| Aspect | **Phase 1 — CRM Lead Engine & Integration Foundation** *(Week 1)* | **Phase 2 — Live AI Voice Agent, Owner Voice & Telephony Go-Live** *(Weeks 2–3)* |
|---|---|---|
| **Primary Goal** | Build the complete **Lead Tracking, SEO Attribution, Call Inbox & Webhook Brain** inside `cb-crm` so zero leads can ever be lost — ready to receive live AI calls immediately. | Connect **real phone numbers (SIMs → Exotel/Plivo)**, clone the **Owner's voice**, configure the **Hinglish AI Voice Agent**, wire **WhatsApp API**, and go live on **1 pilot SIM → all 3+ SIMs**. |
| **What Gets Built / Done** | 1. Database schema (`SeoNumber`, `Lead`, `CallLog` tables linked to `CustomerBooking`).<br>2. **SEO Numbers Master** (Admin maps each SIM/DID to a Branch & SEO Label).<br>3. **Leads & Call Inbox** tab in `cb-crm` (recording player, transcript, sentiment, status pipeline, urgent callback filter).<br>4. **1-Click "Convert Lead → Unified Billing Screen"** (auto-fills Customer, Phone, Pet, Service & Branch into [CustomerBooking.tsx](src/components/CustomerBooking.tsx)).<br>5. **Secured AI APIs** (`GET /api/voice/catalog` for live branch pricing + `POST /api/voice/webhook` for call ingestion & escalation).<br>6. **Owner Dashboard SEO ROI Widget** (Calls → Leads → Bookings → Revenue per SEO number).<br>7. **Manual Lead Entry + Test Webhook Simulator** so staff can start tracking leads on Day 1 even before telecom KYC completes! | 1. Client creates **Exotel/Plivo**, **Bolna AI**, and **ElevenLabs** accounts (we assist with KYC & setup).<br>2. Owner records **15–20 min clean audio** → we generate & tune the **Professional Voice Clone**.<br>3. Build & test the **empathetic Hinglish + English prompt**, FAQs, live `cb-crm` price lookup tool, and 6 escalation rules.<br>4. Configure **Live Warm Transfer** to backend human support + 15s missed-transfer AI catchback.<br>5. Connect client's **WhatsApp Business API** (post-call pricing/map message, abandoned-call 30s recovery, transfer brief to support).<br>6. Enable **Call Forwarding (`*21*`)** on **1 pilot SEO SIM** for 3–5 days → review every recording & fine-tune pronunciation → roll out to **all 3+ SIMs**. |
| **Dependencies Needed From Client** | Zero third-party delays — **can start immediately!** | Business KYC (GST/PAN/Address proof for Exotel/Plivo), Owner's 15–20 min audio recording, WhatsApp API credentials, International card for AI API billing. |

---

### 9.3 All Hidden Costs You MUST Quote / Pass Through to the Client (Apart From Development)

> [!WARNING]
> **Critical Agency Billing Rule:** Put all third-party usage accounts (**Exotel/Plivo, Bolna AI, ElevenLabs, OpenAI/Google, WhatsApp API**) directly on the **Client's own Credit/Debit Card** so usage spikes never come out of your pocket. Quote your **One-Time Setup/Development Fee** + a separate **Monthly AMC / AI Maintenance Retainer**.

#### A. One-Time Hidden Setup Costs (Before Go-Live)
| Hidden Cost Item | Est. Cost (INR) | Why People Forget It |
|---|---|---|
| **Telephony Account Setup / Minimum Recharge** (Exotel / Plivo) | ₹3,000 – ₹5,000 | Indian cloud telephony providers require upfront KYC + initial wallet deposit / annual virtual number plan. |
| **Testing & QA Call Burn Budget** | ₹3,000 – ₹5,000 | You will run 100–150 real test calls during Hinglish prompt tuning, warm transfer testing, and voice clone verification. |
| **Owner Voice Recording Mic** *(if owner doesn't have one)* | ₹1,500 – ₹3,000 | A basic wired lapel/USB mic (e.g., Boya BY-M1 / Fifine) dramatically improves ElevenLabs clone clarity vs. a noisy phone mic. |
| **TRAI DLT Registration** *(ONLY if sending SMS)* | ₹5,900 *(₹0 if WhatsApp-only)* | Mandatory in India for commercial SMS; **skip if using WhatsApp API only**. |

#### B. Monthly Recurring Hidden Costs (At 50–60 Calls/Day ≈ 3,800 AI Mins/Month)
| Hidden Cost Item | Est. Monthly Cost (INR) | The "Hidden" Trap to Watch Out For |
|---|---|---|
| **1. Virtual Number (DID) Rentals** (3–5 numbers) | ₹1,200 – ₹2,500 + 18% GST | Paid monthly per virtual number mapped to each SEO SIM. |
| **2. Double-Leg Telephony Billing on Human Transfers** | ₹6,500 – ₹9,500 + 18% GST | **Biggest hidden telecom cost!** When a call is transferred to a human support phone, Exotel/Plivo bills **BOTH legs** (inbound caller leg + outbound agent leg = 2× rate during transfer). |
| **3. Existing 3+ Regular SIM Recharge Plans** | ₹900 – ₹1,800 | SIMs must stay active for call forwarding; verify carrier plan doesn't charge extra per-minute fees for call forwarding (Jio/Airtel unlimited prepaid usually includes it, some corporate postpaid plans charge extra!). |
| **4. ElevenLabs Voice Clone Tier + Character Overage** | ₹8,500 – ₹12,500 | **Professional Voice Cloning** needs Pro tier ($99/mo ≈ 500k credits). If calls run longer than 2.5 mins or volume jumps to 80 calls/day, overage adds ~$0.24/1k chars. |
| **5. Voice AI Orchestrator + STT + LLM Usage** (Bolna + Deepgram/Sarvam + Gemini Flash) | ₹18,000 – ₹25,000 | Billed per minute of connected audio (including silence/hold time if not auto-hung up after inactivity timeout — always set a 20s silence timeout!). |
| **6. USD → INR Forex Markup + 18% GST / RCM** | **+4% to +21.5%** on USD bills | ElevenLabs, Deepgram, OpenAI/Google, and some voice platforms bill in **USD**. Indian cards charge **3.5% forex markup + GST**, and Indian GST-registered companies must account for **18% Reverse Charge (RCM)** on foreign SaaS invoices! |
| **7. WhatsApp BSP Monthly Fee + Meta Conversation Charges** | ₹1,500 – ₹4,000 | Even if client "has WhatsApp API", check whether their provider (WATI/AiSensy/Interakt) charges a monthly platform fee + Meta utility template fee (~₹0.15/msg). |
| **8. Cloud Storage for Permanent Call Recordings** (Cloudflare R2 / AWS S3) | ₹300 – ₹800 | Voice platforms purge audio after 30–90 days. Copying MP3s to R2/S3 keeps permanent audit records in `cb-crm`. |
| **9. Server / VPS + Automated DB Backups** (Hostinger / Cloud) | ₹1,200 – ₹2,500 | Handling concurrent webhooks + CRM + MySQL backups reliably. |
| **10. YOUR Monthly AI Tuning & AMC Retainer** *(Charge Client!)* | **₹10,000 – ₹20,000** *(suggested)* | **Do not skip charging this!** Real calls need ongoing prompt tweaks (new branch prices, local colony pronunciations, checking failed transfers, monitoring API balances, handling carrier/WhatsApp template updates). |

#### Summary to Present Cleanly to the Client
- **Third-Party Running Utilities (Paid Directly by Client at Actuals):** **~₹40,000 – ₹55,000 / month** (inclusive of forex & GST buffer for 50–60 calls/day, 24×7, all 3+ numbers, Owner Voice Clone, warm transfers, and WhatsApp).
- **Your Fees (Separate & Clean):**
  1. **One-Time Development & Integration Fee** (Phase 1 CRM Lead Engine + Phase 2 Voice/Telephony/WhatsApp Setup & Pilot)
  2. **Monthly Support & AI Optimization AMC** (Ongoing prompt quality, monitoring, and CRM maintenance)

---

## 10. Low-Cost Alternatives (Cutting Monthly Cost by 65% – 85%!)

The ₹40k–₹55k/month estimate above was high because of **three expensive choices**:
1. **ElevenLabs US-priced Voice Clone** (~₹8,500–₹12,500/mo + forex/GST)
2. **Managed Voice Platform Markup** (Bolna/Retell per-minute fee across all 3,800 mins)
3. **Long 2.5-minute AI Voice Calls** on 100% of calls (even simple "send price & location" calls)

By redesigning for **Indian SMB unit economics**, you can deliver **zero dropped leads, Hinglish/English AI quality, Owner's voice, WhatsApp automation, and human fallback** for **₹6,000 – ₹19,000 / month** (less than the salary of a single receptionist!).

### Side-by-Side Comparison of 4 Budget-Friendly Architectures

| Option | Monthly Running Cost (50–60 Calls/Day) | Savings vs. Full Managed | How It Works | Best For |
|---|---|---|---|---|
| **Option A: Smart Cloud Telephony + Owner Real Greeting + WhatsApp AI Agent + AI Call QA** *(Ultra-Lean)* | **₹5,500 – ₹9,500 / mo** | **~83% cheaper** | Every SEO call hits Exotel/Vobiz → plays **Owner's REAL recorded 10s greeting (₹0 AI voice cost)** → rings your 1–2 best support staff (all calls recorded & logged in `cb-crm`). Any busy/missed/night call or pricing query triggers an **AI Hinglish WhatsApp Agent** (Gemini Flash ≈ ₹150/mo total!). Post-call AI auto-scores human staff quality! | Lowest possible budget while still eliminating missed leads, tracking all 3+ SEO SIMs, and fixing staff call quality. |
| **Option B: 60-Second AI Voice Receptionist + WhatsApp AI Closer** *(BEST SWEET SPOT!)* | **₹9,500 – ₹14,000 / mo** | **~75% cheaper** | **1.** First 10s: **Owner's REAL recorded voice** greets warmly (**₹0/min**).<br>**2.** Next ~60s: Low-cost **Sarvam AI (India Hinglish STT+TTS) + Gemini Flash** qualifies Pet, Service & Area and shares starting rate.<br>**3.** Immediately pushes full packages + map pin to **WhatsApp AI Chatbot** (₹0.05/chat!) OR live-transfers to human support if caller wants to talk. | **Best balance of 24×7 live AI voice + Owner's real voice + ultra-low monthly bill!** |
| **Option C: Daytime Human + AI Voice for Overflow & Night Only** | **₹11,000 – ₹17,000 / mo** | **~70% cheaper** | Daytime (9 AM – 8 PM): rings your 1–2 trained staff first (recorded & tracked in `cb-crm`). **AI Voice Agent** answers automatically whenever staff is busy (simultaneous calls), doesn't pick up in 10s, or after-hours (8 PM – 9 AM). Cuts AI minutes from 3,800 → ~1,000 mins/mo! | Clients who already have 1–2 decent daytime staff and mainly lose leads on busy lines, missed calls & nights. |
| **Option D: Full 24×7 AI Voice on ALL Calls (Self-Hosted Pipecat/LiveKit + Sarvam AI India)** | **₹14,000 – ₹19,000 / mo** | **~62% cheaper** | Eliminates both ElevenLabs & Bolna/Retell platform fees. Uses **Exotel/Vobiz SIP** + self-hosted **LiveKit/Pipecat** + **Sarvam AI** (native Indian Hinglish STT+TTS billed in INR at ~₹1.80/min) + **Gemini 2.5 Flash**. | Full 24×7 multi-minute AI voice conversations on every call at raw wholesale Indian pricing. |

---

### Why **Option B ("60-Second AI Receptionist + WhatsApp AI Closer")** Is the #1 Recommendation for This Client

Let's look at the exact monthly math for **Option B** at **50–60 calls/day (~1,650 calls/month)**:

| Cost Item (Option B) | Monthly Cost (INR) | Why It's So Cheap |
|---|---|---|
| **Indian Cloud Telephony** (Exotel / Vobiz — 3–5 DIDs + ~2,200 mins) | ₹4,000 – ₹6,000 | Shorter 60–75s qualification calls = half the telecom minutes! |
| **Owner's REAL Voice Greeting** (10-second studio clip) | **₹0** | Replaces ₹10,000+/mo ElevenLabs clone — sounds 100% real & warm! |
| **Sarvam AI (Hinglish STT + Natural Indian TTS)** (~1,800 AI mins @ ~₹1.80/min) | ₹3,200 – ₹4,000 | India-built, billed in **INR** (no USD forex markup!), superior Hinglish! |
| **Gemini 2.5 Flash LLM** (Voice + WhatsApp AI Closer for all 1,650 leads) | ₹500 – ₹900 | Ultra-fast & pennies per 1,000 conversations. |
| **Existing WhatsApp Business API** (brochure + location + follow-up) | ₹1,200 – ₹2,000 | Uses client's existing WhatsApp API. |
| **VPS / Audio Storage** (Existing Hostinger VPS + Cloudflare R2) | ₹500 – ₹1,000 | Minimal extra infra cost. |
| **TOTAL MONTHLY RUNNING COST** | **~₹9,400 – ₹13,900 / month** | **Only ~₹6 to ₹8 per SEO lead — 24×7 across all 3+ numbers!** |

**Why this beats the ₹50,000/month setup in real life (not just on cost!):**
1. **Even BETTER Customer Experience for Grieving Families:** Nobody wants a 4-minute phone call with a bot when they're upset — they want **immediate warm empathy (Owner's real voice)**, a quick 45-second reassurance + starting price, **instant WhatsApp details & map pin** they can share with family members, and a **1-word jump to a human coordinator** whenever needed!
2. **Zero ElevenLabs / USD Card Hassle:** Sarvam AI is an Indian company billing in **INR** with GST invoice (eligible for GST Input Tax Credit!).
3. **Zero Missed Leads + Full `cb-crm` Sync:** Every single one of the 50–60 daily calls still creates a tracked Lead in `cb-crm` with SEO number attribution, audio recording, Hinglish summary, WhatsApp auto-engagement, and 1-click conversion into your unified Billing Screen!
4. **Easy Upgrade Path:** If the client ever wants real-time Owner Voice Cloning on top of Option B later, it's just a 1-line TTS swap — no re-architecture needed.

---

## 11. Exact Ground-Truth Workflow Blueprint (Location-Wise SEO → Site Pin / Pricing / Ambulance GPS)

Based on the client's **actual daily ground operations** — where each branch has its own SEO number, and customers either:
1. Ask **service prices** and want the **Site Google Maps Location Pin on WhatsApp** to visit directly, **OR**
2. Need a **Pet Ambulance** and must **share their live location pin** + confirm ambulance & service pricing, **OR**
3. Want to speak directly with that **location's Manager** —

we do **NOT** need a heavy, expensive 3-minute AI call on every lead! A **Voice + Interactive WhatsApp Hybrid** mapped 1-to-1 per Branch SEO Number solves 100% of the workflow for **₹4,500 – ₹12,500 / month**.

### 11.1 End-to-End Automated Flow (Built for Their Exact Operations)

```mermaid
flowchart TD
    CALL["Customer Calls Branch SEO Number\n(South SIM -> DID #1 | North SIM -> DID #2 | East SIM -> DID #3)"] --> AUTO["System Auto-Identifies Exact Branch\n+ Logs Lead Immediately in cb-crm (ZERO Dropped Leads)"]

    AUTO --> VOICE["Instant Answer (Ring 1, 24x7)\n• Mode 1: Owner's REAL Recorded Voice (15s)\n• Mode 2: 45s Conversational Hinglish AI (Sarvam)"]

    VOICE -->|"Auto-Triggers Simultaneously"| WA["Instant Branch-Matched WhatsApp Message\n(Client's Existing WhatsApp Business API)\nInteractive Tap Buttons + Hinglish AI Chat"]

    WA --> BTN1["Tap: Site Location & Directions\n-> Sends Exact Branch GPS Pin\n+ Address + Timings\n(Customer drives directly to site)"]
    WA --> BTN2["Tap: Service Prices & Packages\n-> Sends Live cb-crm Rates\n(Burial / Cremation / Urn / Name Plate)\n+ AI answers any Hinglish price Qs"]
    WA --> BTN3["Tap: Need Pet Ambulance\n-> Prompts Customer to Drop Live GPS Pin\n-> Captures GPS + Pet Size\n-> Auto-Alerts Branch Manager & Driver\nwith Customer Pin + Phone!"]
    WA --> BTN4["Tap: Talk to Manager\n(or Unsatisfied on Call)\n-> Live Transfer / Priority Callback\nto THAT Branch's Manager"]

    BTN1 --> CRM["cb-crm Leads Inbox\n(Tagged: Self-Visit / Ambulance / Escalated)\n-> Customer Arrives at Site\n-> 1-Click Auto-Fill into Unified Billing Screen"]
    BTN2 --> CRM
    BTN3 --> CRM
    BTN4 --> CRM
```

---

### 11.2 Two Ultra-Cost-Effective Ways to Run This Exact Flow

| Feature | **Mode 1: Owner Real Voice + Smart Routing + Interactive WhatsApp AI** *(Lowest Cost — Best Starting Point!)* | **Mode 2: 45-Sec Conversational Hinglish AI Voice + Interactive WhatsApp AI** *(Full Voice + Chat Automation)* |
|---|---|---|
| **Monthly Running Cost (50–60 Calls/Day)** | **~₹4,500 – ₹7,500 / month** *(~₹3–₹4.50 per lead!)* | **~₹8,500 – ₹12,500 / month** *(~₹5–₹7.50 per lead!)* |
| **Voice Experience** | Answers on Ring 1 with **Owner's 100% REAL warm recorded voice** (15s): *"Namaste, [Branch] ki location aur rates abhi aapke WhatsApp par bhej diye gaye hain. Ambulance ya manager se baat ke liye line par bane rahein..."* → routes directly to **that location's Manager** if caller stays/presses 1! | Live **45–60s Hinglish AI voice (Sarvam AI)** verbally answers exact service & ambulance pricing, asks Self-Visit vs. Ambulance, sends the WhatsApp Site Pin while talking, and **live-transfers to that Branch's Manager** if caller wants human help. |
| **Site Location Pin on WhatsApp** | **100% Automated** (native WhatsApp GPS pin for the exact branch dialed!) | **100% Automated** |
| **Service Pricing Q&A (Hinglish/English)** | **100% Automated on WhatsApp** (Gemini 2.5 Flash reading live `cb-crm` branch prices) + human manager on call if needed | **100% Automated on BOTH Call AND WhatsApp** |
| **Pet Ambulance Dispatch Flow** | **100% Automated:** Customer drops WhatsApp GPS pin → `cb-crm` logs lead as `AMBULANCE_REQUIRED` → instant WhatsApp dispatch alert sent to **that Branch's Manager & Driver** with exact Google Maps link + caller phone! | **100% Automated** (AI confirms ambulance need verbally + collects GPS pin on WhatsApp → instant dispatch alert!) |
| **Multi-Location Manager Routing** | **Automatic per SEO Number** (South call → South Manager, North call → North Manager, East call → East Manager) | **Automatic per SEO Number** |
| **Abandoned / Missed Call Recovery** | Even if caller disconnects in 5 seconds, **WhatsApp Site Pin + Rates + Ambulance buttons still arrive automatically!** | Same instant WhatsApp recovery! |

---

### 11.3 Exact Monthly Cost Breakdown (Mode 1 vs. Mode 2)

| Component | **Mode 1 (Recommended Launch)** | **Mode 2 (Full Voice AI Upgrade)** |
|---|---|---|
| Cloud Telephony (Exotel/Vobiz — 3–5 DIDs + minutes) | ₹3,000 – ₹4,800 | ₹4,000 – ₹6,000 |
| Voice AI (Owner Real MP3 = ₹0 vs. Sarvam AI ~1,600 mins) | **₹0** | ₹3,000 – ₹4,000 |
| Gemini 2.5 Flash (WhatsApp Hinglish AI + Call QA) | ₹300 – ₹600 | ₹500 – ₹800 |
| Client's Existing WhatsApp Business API (~1,800 msgs) | ₹1,200 – ₹2,000 | ₹1,200 – ₹2,000 |
| **Total Monthly Cost (50–60 Calls/Day, 24×7)** | **₹4,500 – ₹7,400 / month** | **₹8,700 – ₹12,800 / month** |

> [!TIP]
> **Smartest Pitch to the Client:** Launch **Mode 1 first (~₹5,000–₹7,000/month)** — it immediately automates **100% of Site Location sharing, Pricing replies, Pet Ambulance GPS collection, Branch-wise Manager routing, and Zero-Drop CRM Lead Tracking** in the **Owner's real voice** at a fraction of 1 employee's cost. Once live for 2 weeks, if they want the phone itself to speak back-and-forth before WhatsApp, turn on **Mode 2 (+₹4,000/month)** on the exact same CRM & WhatsApp engine!
