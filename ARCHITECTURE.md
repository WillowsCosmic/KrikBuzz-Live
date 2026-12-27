# System Architecture — Krikbuzz Live

## 1. High-Level Architecture Diagram

```text
+-------------------------------------------------------------------+
|                     Next.js Web Client (/client)                  |
|  - Responsive Broadcast UI (Mobile + Desktop)                     |
|  - Auto-Reconnect WS Client (?matchId=demo&since=<lastSeq>)       |
|  - Offline PWA Service Worker (sw.js) + localStorage Cache        |
|  - Web Speech API Voice Input                                     |
+---------------------------+---------------------------------------+
                            | HTTPS REST + WSS (/ws)
                            v
+-------------------------------------------------------------------+
|               Node.js + Express + Native `ws` (/server)           |
|                                                                   |
|  +-----------------------+    +--------------------------------+  |
|  |   REST API Controllers|    |   Native WebSocket Hub (wsHub) |  |
|  | - Auth (JWT + Roles)  |    | - Per-match rooms (Map<id,Set>)|  |
|  | - Predictions & Ranks |    | - Race-free replay buffers     |  |
|  | - Chat (5/10s + AI)   |    +---------------+----------------+  |
|  | - Grounded Ask AI     |                    |                   |
|  +-----------+-----------+                    |                   |
|              |                                |                   |
|  +-----------v--------------------------------v----------------+  |
|  |              Ball Simulator & Cricket Engine                |  |
|  | - 3s demo loop + Redis distributed leader lock (SET NX PX)  |  |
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
   * *Trade-off:* More manual room and connection handling, but minimal protocol overhead and direct compliance with the raw WebSocket contract (`/ws?matchId=&since=`). All 50 concurrent clients received a ball within 210 ms on the live deployment.
2. **In-Memory Replay Buffer + Postgres Query vs. Full Event Streamer (Kafka)**
   * *Choice:* Temporary per-connection `liveBuffer` paired with `SELECT * FROM balls WHERE seq > $since ORDER BY seq ASC`.
   * *Trade-off:* Closes the gap/duplicate race condition during reconnects without heavy infrastructure like Kafka. At 100k scale, recent balls would be cached in a Redis Sorted Set (`ZRANGEBYSCORE`) to offload Postgres reads.
3. **Non-Blocking Per-Over AI Commentary vs. Synchronous Generation**
   * *Choice:* Each ball is persisted and broadcast immediately with template commentary. After each over, one LLM call generates lines for its deliveries and patches them in with `commentary` events.
   * *Trade-off:* AI lines arrive at the end of the over instead of with each ball. This saves quota, and LLM latency or `429` rate limits never delay the live score.
4. **Deterministic Pre-Aggregation for "Ask the Match"**
   * *Choice:* Compute batting and bowling figures and the last 5 deliveries in JavaScript. Common questions are answered directly in code. Other questions send this JSON snapshot to the LLM.
   * *Trade-off:* Reduces the risk of miscalculated or invented stats, but open-ended questions still depend on the model following its instructions.

---

## 4. Known Limitations

* AI features depend on free-tier quotas. When these run out, commentary stays on templates and common questions are still answered in code.
* The demo match loops, and its balls, predictions and leaderboard reset after each innings.
