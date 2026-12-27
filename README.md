# Krikbuzz Live — Real-Time AI Cricket Match Centre

**Krikbuzz Live** is a full-stack, mobile-first real-time cricket match centre featuring sub-second WebSocket ball-by-ball fan-out, race-free sequence reconnect replay (`?since=<seq>`), live over predictions and leaderboards, rate-limited & AI-moderated fan chat, grounded "Ask the Match" Q&A (with Web Speech voice input), Redis Pub/Sub multi-instance scaling, and offline PWA scorecard caching.

---

## Live Links & Demo Credentials

* **Frontend (Vercel):** `https://krik-buzz-live-indol.vercel.app/`
* **Backend API & WebSocket (Render):** `https://krikbuzz-live-0bdc.onrender.com` (`wss://https://krikbuzz-live-0bdc.onrender.com/ws`)
* **Always-Live Match ID:** `demo` (emits 1 delivery every 3 seconds, looping continuously)

---

## Screenshot of the live demo
<img width="1920" height="1080" alt="Screenshot from 2026-12-26 23-37-29" src="https://github.com/user-attachments/assets/2a07fd20-65a3-47fd-b7ba-b68a85721820" />
<img width="1920" height="1080" alt="Screenshot from 2026-12-27 10-24-25" src="https://github.com/user-attachments/assets/7c07e6a6-010a-4a55-a84a-ce96230174d4" />


## Krikbuzz Live Contract & 50-Client WS Suite Tests
<img width="1553" height="242" alt="Screenshot from 2026-12-27 10-13-07" src="https://github.com/user-attachments/assets/f6e9d8c1-324b-4e88-bc14-fec1e51c4413" />



## Tech Stack

* **Frontend (`/client`):** Next.js (App Router), React, Tailwind CSS, Web Speech API (Voice Q&A), Service Worker + `localStorage` (Offline PWA Scorecard)
* **Backend (`/server`):** Node.js, Express, native `ws` WebSocket server, `pg` (PostgreSQL), `ioredis` (Redis Pub/Sub & distributed simulator lock), JWT + `bcryptjs`
* **Database & Cache:** Neon Serverless PostgreSQL + Upstash Redis
* **AI Gateway:** Multi-provider waterfall router (Groq round-robin pool → Google Gemini Flash-Lite → OpenRouter) with deterministic fallbacks

---

## Project Structure

```text
krikbuzz-live/
├── client/                         # Next.js frontend
│   ├── public/
│   │   └── sw.js                   # Offline PWA service worker
│   └── src/
│       ├── app/
│       │   ├── manifest.js         # PWA web manifest
│       │   └── page.js             # WebSocket reconnect client & layout orchestrator
│       ├── components/
│       │   ├── ScoreboardHeader.js # Adaptive mobile & desktop live match scoreboard
│       │   ├── AuthModal.js        # Sign in / Sign up modal dialog
│       │   ├── BallFeed.js         # Ball-by-ball commentary & end-of-over banners
│       │   ├── ScorecardTab.js     # Full batting & bowling tables
│       │   ├── PredictTab.js       # Next-over bucket predictions & live leaderboard
│       │   ├── ChatTab.js          # Real-time AI-moderated fan chat
│       │   └── AskMatchTab.js      # Grounded AI Q&A + Voice microphone input
│       └── lib/
│           └── cricket.js          # Deterministic scorecard, crease & over calculations
├── server/                         # Express + native WebSocket backend
│   ├── src/
│   │   ├── db/
│   │   │   └── index.js            # PostgreSQL pool & schema initialization
│   │   ├── middleware/
│   │   │   └── auth.js             # JWT authentication & fan/admin role guards
│   │   ├── routes/
│   │   │   ├── auth.js             # POST /api/auth/signup & /login
│   │   │   ├── matches.js          # GET /api/matches, /balls?since=, POST /simulate
│   │   │   ├── predictions.js      # POST /predictions & GET /leaderboard
│   │   │   ├── chat.js             # GET & POST /chat (5/10s rate limit + 422 moderation)
│   │   │   └── ask.js              # POST /ask (SQL-grounded match Q&A)
│   │   └── services/
│   │       ├── aiService.js        # Multi-provider round-robin LLM gateway
│   │       ├── cricketEngine.js    # Legal-ball over math & bucket scoring rules
│   │       ├── simulator.js        # Always-live demo simulator with Redis leader lock
│   │       └── wsHub.js            # Native ws hub, replay buffer & Redis Pub/Sub
│   └── tests/
│       └── contract.test.js        # Automated REST contract & 50-client WS load test
└── README.md
```

---

## Local Setup & Running

### 1. Prerequisites
* Node.js v20+
* PostgreSQL database URL (e.g., Neon)
* Redis URL (optional, for multi-instance Pub/Sub via Upstash)
* LLM API key (`GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENROUTER_API_KEY`)

### 2. Start the Backend (`/server`)
```bash
cd server
npm install
```
Create `server/.env`:
```env
PORT=5000
JWT_SECRET=your_secret_key
DATABASE_URL=postgresql://user:pass@host/dbname?sslmode=require
REDIS_URL=rediss://default:pass@host:6379
GROQ_API_KEY=gsk_...
GEMINI_API_KEY=AIza...
OPENROUTER_API_KEY=sk-or-...
```
Run the server:
```bash
npm run dev
```
The database tables (`users`, `matches`, `balls`, `predictions`, `chat_messages`) initialize automatically and the `demo` match starts emitting balls every 3 seconds.

### 3. Start the Frontend (`/client`)
```bash
cd client
npm install
```
Create `client/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_WS_URL=ws://localhost:5000/ws
```
Run the frontend:
```bash
npm run dev
```

### 4. Run Automated Contract & 50-Client Load Tests
With the backend running on port `5000`:
```bash
cd server
npm test
```
This runs `tests/contract.test.js` to verify all REST endpoints, role permissions (`403`), chat rate limits (`429`), AI moderation (`422`), grounded Q&A, and opens **50 concurrent WebSocket clients** to verify `< 1000ms` fan-out delivery and `?since=<seq>` reconnect replay.

---

## API & WebSocket Contract

| Method / Protocol | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates a `fan` user and returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET` | `/api/matches` | Public | Lists matches with live computed scorecards |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns all deliveries with `seq > since` ordered by `seq ASC` |
| `POST` | `/api/matches/:id/simulate` | `Bearer` (`admin`) | Advances the match by 1 delivery (`403` for `fan`) |
| `POST` | `/api/matches/:id/predictions` | `Bearer` (`fan`/`admin`) | Submits `{ innings, over, bucket }`; rejects started/duplicate overs (`409`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Returns ranked leaderboard (`10` pts exact bucket, `3` pts adjacent) |
| `GET` / `POST` | `/api/matches/:id/chat` | `Bearer` (for `POST`) | Match chat; enforces 5 msgs/10s (`429`) and AI abuse filter (`422`) |
| `POST` | `/api/matches/:id/ask` | `Bearer` (`fan`/`admin`) | Answers match questions strictly from verified match aggregates |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Streams live `ball`, `commentary`, `chat`, `over_settled`, and `innings_summary` events |

---

## Key Engineering Highlights

### 1. Race-Free WebSocket Reconnect Replay (`wsHub.js`)
When a client reconnects with `/ws?matchId=demo&since=42`, a live delivery (`seq = 45`) could arrive while PostgreSQL is still querying missed rows (`seq > 42`). To prevent dropped or out-of-order deliveries:
1. On connection, `wsHub.js` immediately registers a temporary `liveBuffer` for that socket *before* running the database query.
2. Missed rows (`43, 44`) are queried with `ORDER BY seq ASC` and sent first.
3. Any events captured in `liveBuffer` with `seq > lastSentSeq` are flushed next without duplicates.
4. The socket is then promoted into the live match room (`Map<matchId, Set<WebSocket>>`).

### 2. Grounded AI & Non-Blocking Commentary (`aiService.js`, `ask.js`, `simulator.js`)
* **Non-blocking fan-out:** New deliveries are persisted to PostgreSQL and broadcast to all WebSocket clients immediately (`< 50ms`). AI commentary runs asynchronously afterward and emits a `commentary` patch event.
* **Hallucination prevention:** `POST /api/matches/:id/ask` deterministically aggregates exact batting runs, balls, boundaries, bowling figures, and the last 5 deliveries in JavaScript before invoking the LLM, instructing the model to strictly refuse questions unsupported by the JSON snapshot.
* **Resilience:** Rotates requests across multiple Groq models with automatic fallback to Gemini and OpenRouter so free-tier RPM spikes never stall live match updates.

### 3. Horizontal Scaling Blueprint (2 Instances → 100,000 Fans)
* **Current Multi-Instance Setup (`G1`):** `wsHub.js` uses Upstash Redis `PUBLISH` / `PSUBSCRIBE` (`krikbuzz:match:*`) to fan out events across multiple Node.js instances, while `simulator.js` acquires a short-lived distributed Redis lock (`SET krikbuzz:lock:sim:demo <instanceId> EX 2 NX`) so only one worker emits each 3-second delivery.
* **Scaling to 100,000 Concurrent Fans:**
  1. Place stateless WebSocket gateway nodes behind a Layer-4/Layer-7 load balancer (with sticky sessions or token auth) subscribed to Redis Pub/Sub channels per `matchId`.
  2. Cache recent `balls` (`seq` window) in Redis sorted sets (`ZADD match:demo:balls <seq> <json>`) so reconnect replays (`ZRANGEBYSCORE`) execute in sub-millisecond memory reads instead of hitting PostgreSQL for every reconnecting phone.
  3. Offload AI commentary and chat moderation to a dedicated worker queue (`BullMQ` / Redis Streams) with circuit breakers so external LLM latency never blocks WebSocket event loops.

---

## Test Logins

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@krikbuzz.live` | `Admin123!` | All fan features + `POST /api/matches/:id/simulate` |
| **Fan** | Sign up via UI or `POST /api/auth/signup` | Any password | Predictions, leaderboard, rate-limited chat, Ask AI |

---

## Feature Status

| ID | Feature | Status | Notes |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & Roles (`fan` / `admin`) | Complete | Server-side JWT & role middleware (`403` on fan `/simulate`) |
| **M2** | Live Feed & Legal-Ball Scorecard | Complete | Sequenced `balls` (`seq`), legal overs, exact CRR, 3s `demo` loop |
| **M3** | Realtime WebSocket & `?since=` Replay | Complete | Verified **3ms** fan-out across 50 clients + ordered replay |
| **M4** | Over Predictions & Leaderboard | Complete | Over locking, DB unique constraint (`409`), `10` / `3` pt scoring |
| **M5** | Moderated & Rate-Limited Fan Chat | Complete | 5 msgs/10s sliding window (`429`) + AI abuse block (`422`) |
| **M6** | Grounded AI Commentary & Ask AI | Complete | Non-blocking ball commentary + SQL-grounded Q&A |
| **M7** | Responsive & Accessible UI | Complete | Mobile + desktop broadcast grid, dark/light mode, ARIA live regions |
| **G1** | Redis Pub/Sub Multi-Instance Scaling | Complete | Upstash Redis `PSUBSCRIBE` + distributed simulator lock |
| **G2** | AI Innings Summary (3 Highlights) | Complete | Broadcasts 3-bullet summary at innings end |
| **Bonus** | Voice "Ask the Match" & Offline PWA | Complete | Web Speech API voice mic input (`AskMatchTab.js`) + offline scorecard caching (`sw.js` + `localStorage`) |

---

## AI Usage Log

* **Architecture & Scaffolding:** Used AI pair programming to design the modular Express + native `ws` replay buffer, PostgreSQL schema constraints, and Next.js broadcast UI components.
* **Debugging & Optimization:** Used AI assistance to diagnose Groq per-model `429` RPM limits (resulting in the round-robin 3-model Groq + Gemini + OpenRouter waterfall), fix React 19 hydration/ref lint rules, and resolve a race condition in the 50-client WebSocket load test.
* **Verification:** Every AI-generated module was manually reviewed, tested locally via `npm test` (`server/tests/contract.test.js`), and verified end-to-end across desktop, mobile, and offline PWA modes.
