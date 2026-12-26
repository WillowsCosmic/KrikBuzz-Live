# System Architecture — Krikbuzz Live

## 1. High-Level Architecture Diagram

```text
+-------------------------------------------------------------------+

|                     Next.js Web Client (/client)                  |
|  - Responsive Broadcast UI (Mobile + Desktop)                     |
|  - Auto-Reconnect WS Client (?matchId=demo&since=<lastSeq>)       |
|  - Offline PWA Service Worker (sw.js) + localStorage Cache        |
|  - Web Speech API Voice Input + Wicket Push Notifications         |
+---------------------------+---------------------------------------+
                            | HTTPS REST + WSS (/ws)
                            v
+-------------------------------------------------------------------+

|               Node.js + Express + Native `ws` (/server)           |
|                                                                   |
|  +-----------------------+    +--------------------------------+  |
|  |   REST API Controllers|    |   Native WebSocket Hub (wsHub) |  |
|  | - Auth (JWT + Roles)  |    | - Per-match rooms (Map<id,Set>)|  |
|  | - Predictions & Ranks |    | - Race-free replayBuffers      |  |
|  | - Chat (5/10s + AI)   |    +---------------+----------------+  |
|  | - Grounded Ask AI     |                    |                   |
|  +-----------+-----------+                    |                   |
|              |                                |                   |
|  +-----------v--------------------------------v----------------+  |
|  |              Ball Simulator & Cricket Engine                |  |
|  | - 3s demo loop + Redis distributed leader lock (SET NX EX)  |  |
|  | - Legal-ball over math & over-bucket prediction settlement  |  |
|  +-----------+--------------------------------+----------------+  |
+--------------|--------------------------------|-------------------+

               |                                |
               v                                v
+------------------------------+  +---------------------------------+

|   Neon Serverless Postgres   |  |          Upstash Redis          |
| - users, matches, balls      |  | - Pub/Sub (krikbuzz:match:*)    |
| - predictions, chat_messages |  | - Distributed simulator lock    |
+------------------------------+  +---------------------------------+
               |
               v
+-------------------------------------------------------------------+

|                   Multi-Provider AI Gateway                       |
|  Groq (Round-Robin 3 Models) -> Google Gemini -> OpenRouter       |
+-------------------------------------------------------------------+
```

---

## 2. Relational Data Model (PostgreSQL)

* **`users`**: `id (PK)`, `email (UNIQUE)`, `password_hash`, `name`, `role` (`'fan'` | `'admin'`), `created_at`
* **`matches`**: `id (PK, e.g. 'demo')`, `title`, `team_a`, `team_b`, `status`, `current_innings`, `target_runs`, `created_at`
* **`balls`**: `id (PK)`, `match_id (FK)`, `seq (INT)`, `innings`, `over_num`, `ball_in_over`, `is_legal`, `runs`, `extras_type`, `is_wicket`, `wicket_type`, `batter`, `bowler`, `commentary`, `created_at` — **`UNIQUE(match_id, seq)`**
* **`predictions`**: `id (PK)`, `match_id (FK)`, `user_id (FK)`, `innings`, `over_num`, `bucket` (`'0-5'` | `'6-10'` | `'11+'`), `points_awarded`, `created_at` — **`UNIQUE(match_id, user_id, innings, over_num)`**
* **`chat_messages`**: `id (PK)`, `match_id (FK)`, `user_id (FK)`, `user_name`, `text`, `created_at`

---

## 3. Key Architectural Trade-Offs

1. **Native `ws` vs. Socket.IO**
   * *Choice:* Native `ws` mounted directly onto Express's HTTP server at `/ws`.
   * *Trade-off:* Slightly more manual room and heartbeat code, but zero protocol overhead, strict compliance with the raw WebSocket contract (`/ws?matchId=&since=`), and ~3ms fan-out latency across 50 concurrent clients.
2. **In-Memory Replay Buffer + Postgres Query vs. Full Event Streamer (Kafka)**
   * *Choice:* Temporary per-connection `liveBuffer` paired with `SELECT * FROM balls WHERE seq > $since ORDER BY seq ASC`.
   * *Trade-off:* Eliminates the gap/duplicate race condition during reconnects without adding heavy infrastructure like Kafka. At 100k scale, recent balls would be cached in a Redis Sorted Set (`ZRANGEBYSCORE`) to offload Postgres reads.
3. **Non-Blocking Async AI Commentary vs. Synchronous Generation**
   * *Choice:* Persist delivery to Postgres and broadcast the `ball` WebSocket event immediately (`< 50ms`), then run LLM commentary asynchronously and emit a `commentary` patch event.
   * *Trade-off:* Clients see a brief template line for ~300ms before the AI line patches in, guaranteeing that external LLM latency or `429` rate limits never delay the `< 1s` live scoreboard requirement.
4. **Deterministic Pre-Aggregation for "Ask the Match"**
   * *Choice:* Compute exact batting runs, balls, strike rates, bowling figures, and last 5 deliveries in JavaScript before passing a compact JSON snapshot to the LLM.
   * *Trade-off:* Prevents LLMs from miscalculating cricket arithmetic or hallucinating stats, while keeping prompt token counts small and fast.
