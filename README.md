# Krikbuzz Live – Real-Time Cricket Match Centre with AI

A complete, production-minded full-stack live cricket match centre featuring real-time WebSocket ball streaming with monotonic sequence replay, over-by-over fan predictions with live leaderboard scoring, AI-moderated fan chat, non-blocking one-line AI commentary, and a grounded **Ask the Match** assistant.

## Tech Stack
- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide React
- **Backend:** Node.js, Express 5, native WebSockets (`ws`)
- **Database:** MongoDB with Mongoose
- **Auth & Security:** JWT, `bcryptjs`, `helmet`, `cors`, `zod` validation, role-based access control
- **AI:** Google Gemini API (`generateContent`) with deterministic graceful fallbacks

---

## Project Structure
```text
├── client/                  # React + Vite + Tailwind mobile-first frontend
│   └── src/
│       ├── components/      # Scoreboard, BallFeed, PredictionPanel, Leaderboard, FanChat, AskMatch, AdminControls, AuthModal, Navbar
│       ├── context/         # AuthContext (JWT session persistence)
│       ├── hooks/           # useMatchSocket (WebSocket reconnect + replay)
│       └── services/        # Centralized API client
├── server/                  # Express + Mongoose + WebSocket backend
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── models/          # User, Match, Ball, Prediction, ChatMessage
│   │   ├── middleware/      # auth.js, errorHandler.js, rateLimiter.js
│   │   ├── services/        # matchService, wsHub, geminiService, simulatorService
│   │   ├── controllers/     # authController, matchController
│   │   ├── routes/          # authRoutes, matchRoutes
│   │   └── utils/           # cricket.js, seedData.js, errors.js
│   └── tests/               # Unit tests (cricket.test.js) + API/WS integration tests (api.test.js)
├── .env.example
├── ARCHITECTURE.md
└── README.md
```

---

## Setup & Running Locally

### Prerequisites
- Node.js >= 20
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI)
- Optional: Google Gemini API key

### 1. Environment Variables
Copy `.env.example` to `server/.env` (or root `.env`) and update values as needed:
```bash
cp .env.example server/.env
```
Key variables:
- `MONGODB_URI` — MongoDB connection string (default `mongodb://127.0.0.1:27017/krikbuzz_live`)
- `JWT_SECRET` — Strong random string for signing JWTs
- `GEMINI_API_KEY` — Optional; if unset or unavailable, commentary, moderation, and Ask the Match fall back gracefully
- `AUTO_SIMULATE` — `true` by default; auto-simulates one delivery every `3000ms` for match `demo`

### 2. Install Dependencies
```bash
cd server && npm install
cd ../client && npm install
```

### 3. Start Backend & Frontend
In terminal 1 (Backend on `http://localhost:5000`, WebSocket at `ws://localhost:5000/ws?matchId=demo&since=<seq>`):
```bash
cd server
npm run dev
```

In terminal 2 (Frontend on `http://localhost:5173`):
```bash
cd client
npm run dev
```

### 4. Run Tests
```bash
cd server
npm test
```

---

## Demo Test Accounts (Seeded Automatically on Server Startup)
| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| **Fan** | `fan@krikbuzz.live` | `FanPass123!` | Predict overs, chat, ask AI |
| **Admin** | `admin@krikbuzz.live` | `AdminPass123!` | All fan actions + `POST /api/matches/:id/simulate` & reset |

> **Security Note:** Public `POST /api/auth/signup` **never** allows registering as an admin. Any `role` field sent in the signup body is ignored and forced to `fan`.

---

## Exact API Contract

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & MongoDB health status |
| `POST` | `/api/auth/signup` | Public | Register a new `fan` account (returns JWT) |
| `POST` | `/api/auth/login` | Public | Login with email/password (returns JWT) |
| `GET` | `/api/matches` | Public | List matches with live score, batters, bowler, and next open over |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Fetch balls strictly after `<seq>` ordered ascending |
| `POST` | `/api/matches/:id/predictions` | Fan/Admin | Submit next-over prediction (`0-5`, `6-10`, `11+`); locks when over starts |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard (10 pts exact, 3 pts adjacent) |
| `POST` | `/api/matches/:id/chat` | Fan/Admin | Moderated fan chat (5 msgs/10s; abusive returns HTTP `422`) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Q&A using stored MongoDB stats only; refuses unanswerable queries |
| `POST` | `/api/matches/:id/simulate` | **Admin only** | Trigger a specific or random ball (or `{ reset: true }` for `demo`) |

### Helper Endpoints for UI
- `GET /api/auth/me` — Verify active JWT session
- `GET /api/matches/:id/chat` — Fetch recent approved chat messages
- `GET /api/matches/:id/predictions/me` — Fetch logged-in user's predictions

### WebSocket Endpoint
- `ws://localhost:5000/ws?matchId=demo&since=<seq>`
- Replays all missed balls with `seq > since` strictly in order **before** flushing any buffered live events.
- Broadcasts `{ type: "ball", seq, ball, match }`, `{ type: "commentary", seq, commentary, commentarySource }`, `{ type: "chat", message }`, and `{ type: "leaderboard", leaderboard }`.

---

## Feature Status
- [x] JWT + bcrypt auth with server-enforced `fan` and `admin` roles
- [x] Automatic `demo` match simulator (>= 1 delivery every 3s) with full cricket scoring (runs, wickets, overs, legal balls, run rate, wides, no-balls, byes, leg-byes)
- [x] Persist-before-broadcast WebSocket streaming with replay-before-live buffering
- [x] Over prediction buckets (`0-5`, `6-10`, `11+`), locking on over start, unique index enforcement, 10/3 point scoring, live leaderboard
- [x] Moderated fan chat with 5 msg / 10s sliding-window rate limiter, HTTP 422 blocking, and persistence
- [x] Non-blocking one-line AI commentary per delivery (ball data only)
- [x] Grounded **Ask the Match** endpoint with refusal behavior and graceful Gemini failure handling
- [x] Responsive dark-navy + emerald mobile-first React UI
- [x] Unit & integration test suite

---

## AI Usage Log
- **Gemini Commentary (`generateBallCommentary`):** Generates a single punchy commentary line strictly from the delivery JSON payload. Executed asynchronously *after* DB persistence and WebSocket broadcast so AI latency never blocks live scoring.
- **Gemini Chat Moderation (`moderateChatMessage`):** Classifies fan messages for abuse/harassment/profanity with a deterministic local regex safety net when Gemini is unconfigured or times out. Blocked messages return HTTP `422` and are persisted for audit.
- **Gemini Ask the Match (`answerMatchQuestion`):** Prompts Gemini with a strict JSON snapshot queried from MongoDB and requires a `REFUSE:` prefix for anything outside the stored stats. Deterministic fallback handles core match stat queries and refuses external questions when Gemini is unavailable.
