# Krikbuzz Live — Backend Server

Express + native `ws` WebSocket API, Neon PostgreSQL persistence, Upstash Redis Pub/Sub scaling, and multi-provider AI gateway.

## Environment Variables (`server/.env`)
- `PORT=5000`
- `JWT_SECRET` — Secret key for signing fan/admin JWTs
- `DATABASE_URL` — PostgreSQL connection string
- `REDIS_URL` — Redis TLS URL (`rediss://...`) for Pub/Sub & simulator leader lock
- `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENROUTER_API_KEY` — LLM keys

## Commands
- `npm run dev` — Start development server with Nodemon
- `npm start` — Start production server
- `npm test` — Run automated REST contract & 50-client WebSocket load test
