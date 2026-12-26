import { WebSocketServer } from 'ws';
import { URL } from 'url';
import Redis from 'ioredis';
import { pool } from '../db/index.js';

const rooms = new Map();
const replayBuffers = new Map();

function localDeliverToMatch(matchId, payload) {
  const message = JSON.stringify(payload);

  // 1. Push to any client currently mid-replay on THIS server instance
  const activeBuffers = replayBuffers.get(matchId);
  if (activeBuffers) {
    for (const buf of activeBuffers) {
      buf.push(payload);
    }
  }

  // 2. Push to all live WebSocket clients connected to THIS server instance
  const clients = rooms.get(matchId);
  if (!clients) return;
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(message);
    }
  }
}

// Redis Pub/Sub clients for multi-instance WebSocket scaling (G1)
const redisOptions = {
  maxRetriesPerRequest: 3,
  keepAlive: 10000,
  retryStrategy(times) {
    return Math.min(times * 200, 3000);
  },
};

export const pubClient = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, redisOptions)
  : null;

const subClient = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, redisOptions)
  : null;

if (pubClient) pubClient.on('error', () => {});
if (subClient) subClient.on('error', () => {});


if (subClient) {
  subClient.psubscribe('krikbuzz:match:*', (err) => {
    if (err) {
      console.error('Redis psubscribe error:', err.message);
    } else {
      console.log('Redis Pub/Sub active on krikbuzz:match:*');
    }
  });

  subClient.on('pmessage', (_pattern, channel, rawMessage) => {
    const matchId = channel.replace('krikbuzz:match:', '');
    try {
      const payload = JSON.parse(rawMessage);
      localDeliverToMatch(matchId, payload);
    } catch (err) {
      console.error('Invalid Redis pubsub message:', err.message);
    }
  });
}

export function getConnectedClientCount(matchId) {
  return rooms.get(matchId)?.size || 0;
}

export function broadcastToMatch(matchId, payload) {
  if (pubClient && pubClient.status === 'ready') {
    pubClient.publish(`krikbuzz:match:${matchId}`, JSON.stringify(payload));
  } else {
    localDeliverToMatch(matchId, payload);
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

      for (const bufferedMsg of liveBuffer) {
        if (bufferedMsg.type === 'ball' && bufferedMsg.seq <= lastSentSeq) continue;
        if (ws.readyState === 1) {
          ws.send(JSON.stringify(bufferedMsg));
          if (bufferedMsg.type === 'ball') lastSentSeq = bufferedMsg.seq;
        }
      }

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
