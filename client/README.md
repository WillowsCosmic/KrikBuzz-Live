# Krikbuzz Live — Web Client

Mobile-first & desktop broadcast Next.js frontend with auto-reconnecting WebSocket replay (`?since=<seq>`), live scorecard, over predictions, AI-moderated chat, Voice "Ask the Match", and offline PWA support.

## Environment Variables (`client/.env.local`)
- `NEXT_PUBLIC_API_URL=http://localhost:5000`
- `NEXT_PUBLIC_WS_URL=ws://localhost:5000/ws`

## Commands
- `npm run dev` — Start Next.js dev server on `http://localhost:3000`
- `npm run build && npm start` — Build and run production server (for testing offline PWA caching)
