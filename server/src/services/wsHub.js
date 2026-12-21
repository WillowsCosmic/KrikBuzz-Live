import { WebSocketServer } from 'ws';
import { URL } from 'url';
import { pool } from '../db/index.js';

// Map<matchId, Set<WebSocket>>
const rooms = new Map();

// Map<matchId, Array<object>> temporary buffer per client during DB replay
const replayBuffers = new Map();

export function getConnectedClientCount(matchId) {
  return rooms.get(matchId)?.size || 0;
}

export function broadcastToMatch(matchId, payload) {
  const message = JSON.stringify(payload);

  // 1. Push to any client currently mid-replay so they don't miss live events
  const activeBuffers = replayBuffers.get(matchId);
  if (activeBuffers) {
    for (const buf of activeBuffers) {
      buf.push(payload);
    }
  }

  // 2. Push to all live clients in the room
  const clients = rooms.get(matchId);
  if (!clients) return;
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(message);
    }
  }
}

export function initWebSocketHub(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const parsedUrl = new URL(request.url, `http://${request.headers.host}`);
    if (parsedUrl.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, parsedUrl);
    });
  });

  wss.on('connection', async (ws, _req, parsedUrl) => {
    const matchId = parsedUrl.searchParams.get('matchId') || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    const sinceSeq = sinceParam !== null ? parseInt(sinceParam, 10) : null;

    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    if (!replayBuffers.has(matchId)) replayBuffers.set(matchId, new Set());

    // Start buffering incoming live messages while querying DB for missed balls
    const liveBuffer = [];
    replayBuffers.get(matchId).add(liveBuffer);

    try {
      let lastSentSeq = Number.isFinite(sinceSeq) ? sinceSeq : -1;

      if (Number.isFinite(sinceSeq)) {
        const { rows } = await pool.query(
          `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`,
          [matchId, sinceSeq]
        );
        for (const ball of rows) {
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'ball', ...ball }));
            lastSentSeq = ball.seq;
          }
        }
      }

      // Flush any live events that arrived during the DB query without duplicates
      for (const bufferedMsg of liveBuffer) {
        if (bufferedMsg.type === 'ball' && bufferedMsg.seq <= lastSentSeq) continue;
        if (ws.readyState === 1) {
          ws.send(JSON.stringify(bufferedMsg));
          if (bufferedMsg.type === 'ball') lastSentSeq = bufferedMsg.seq;
        }
      }

      // Promote client to the live room
      rooms.get(matchId).add(ws);
    } catch (err) {
      console.error('WS replay error:', err);
    } finally {
      replayBuffers.get(matchId)?.delete(liveBuffer);
    }

    ws.on('close', () => {
      rooms.get(matchId)?.delete(ws);
    });
  });

  console.log('Native WebSocket hub listening at /ws');
  return wss;
}
