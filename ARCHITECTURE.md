# Krikbuzz Live — Architecture & Technical Trade-offs

## High-Level Architecture

```mermaid
flowchart LR
    Client["React + Vite + Tailwind Client"]
    API["Express 5 REST API"]
    WS["Native WebSocket Hub (/ws)"]
    Sim["Auto Simulator (3s interval)"]
    DB[("MongoDB (Mongoose)")]
    AI["Google Gemini API (non-blocking)"]

    Client -->|"REST + JWT"| API
    Client <-->|"ws?matchId=demo&since=seq"| WS
    API --> DB
    Sim -->|"applyDelivery()"| DB
    DB -->|"1. Persist first"| WS
    WS -->|"2. Replay then live"| Client
    DB -.->|"3. Async commentary"| AI
    AI -.->|"Update + broadcast commentary"| WS
    API -->|"Moderation & Ask"| AI
```

---

## Core Design Guarantees

### 1. Persist-Before-Broadcast & Monotonic Sequencing
Every delivery passes through a per-match async mutex (`withMatchLock`) inside `matchService.applyDelivery()`:
1. Compute updated cricket state (legal balls, overs, extras, strike rotation, bowler rotation, fall of wickets).
2. Assign monotonic `seq = match.lastSeq + 1`.
3. Persist `Ball` (unique compound index `{ matchId: 1, seq: 1 }`) and updated `Match` to MongoDB.
4. Score any pending `Prediction` documents if the over completed.
5. **Only then** broadcast `{ type: "ball", seq, ball, match }` over WebSocket.
6. Fire `generateBallCommentary()` asynchronously so Gemini latency or outages never stall live scores.

### 2. WebSocket Replay-Before-Live Guarantee
When a fan reconnects to `/ws?matchId=demo&since=<seq>`:
1. The socket enters `ws.replaying = true` with an empty per-connection `ws.buffer = []`.
2. Any live events broadcast during the MongoDB replay query are appended to `ws.buffer`.
3. Missed balls (`seq > since`) are queried and sent sorted by `seq` ascending.
4. `ws.buffer` is sorted by `seq`, deduplicated against `ws.lastSentSeq`, and flushed.
5. `ws.replaying` flips to `false` and a `{ type: "replay_complete", matchId, lastSeq }` control frame is emitted.

### 3. Data Models & Indexes
| Collection | Key Indexes | Purpose |
| --- | --- | --- |
| `users` | `email` (unique), `role` | Auth lookup and RBAC |
| `matches` | `matchId` (unique), `status` | Fast lookup for `demo` match and live filtering |
| `balls` | `{ matchId: 1, seq: 1 }` (unique), `{ matchId: 1, innings: 1, over: 1 }`, `{ matchId: 1, createdAt: -1 }` | Monotonic sequence integrity, replay queries, over scoring |
| `predictions` | `{ matchId: 1, userId: 1, innings: 1, over: 1 }` (unique), `{ matchId: 1, innings: 1, over: 1, status: 1 }`, `{ matchId: 1, status: 1, points: -1 }` | Enforces 1 prediction per fan per innings/over at DB layer |
| `chatmessages` | `{ matchId: 1, moderationStatus: 1, createdAt: -1 }`, `{ userId: 1, createdAt: -1 }` | Fast chat history fetch and moderation audit trail |

---

## Key Technical Trade-offs

1. **Per-Match In-Process Mutex vs Distributed Lock:**
   - *Choice:* Lightweight in-memory promise chain mutex per `matchId` + unique compound index `{ matchId, seq }` in MongoDB.
   - *Trade-off:* Zero external infra (no Redis required for hackathon deployment) while guaranteeing monotonic sequencing on a single Node instance. For multi-instance horizontal scaling, replace with a Redis-backed lock or MongoDB transactions.

2. **In-Memory Sliding-Window Rate Limiter vs Redis:**
   - *Choice:* Per-user sliding-window timestamp array (`5 requests / 10s`) in `rateLimiter.js`.
   - *Trade-off:* Exact 10-second sliding precision with zero latency. For multi-node deployments, back it with Redis sorted sets (`ZADD`/`ZREMRANGEBYSCORE`).

3. **Two-Phase Ball Delivery + Commentary Event:**
   - *Choice:* Broadcast `type: "ball"` immediately after MongoDB write; send `type: "commentary"` when Gemini responds.
   - *Trade-off:* Slightly more client state update logic, in exchange for rock-solid sub-100ms live score delivery even if Gemini takes 2-5 seconds or fails.

4. **Gemini Direct REST `fetch` + Deterministic Fallback:**
   - *Choice:* Native `fetch` with a 6s `AbortController` timeout and deterministic local fallback for commentary, moderation, and Ask the Match.
   - *Trade-off:* Minimal dependencies, predictable failure behavior, and the entire demo works cleanly out of the box even without a Gemini API key while upgrading seamlessly when `GEMINI_API_KEY` is supplied.

5. **Native `ws` vs Socket.IO:**
   - *Choice:* Native `ws` package implementing the exact `/ws?matchId=demo&since=<seq>` URL contract.
   - *Trade-off:* Lower protocol overhead and direct compatibility with standard WebSocket clients and automated hackathon evaluators.
