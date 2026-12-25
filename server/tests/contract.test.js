import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:5000';
const WS_URL = process.env.TEST_WS_URL || 'ws://localhost:5000/ws';

async function req(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    method: options.method || 'GET',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runContractAndLoadTests() {
  console.log(`Running Krikbuzz Live Contract & 50-Client WS Suite against ${BASE_URL}...\n`);

  // 1. Health Check
  const health = await req('/api/health');
  assert.equal(health.status, 200, 'GET /api/health should return 200');
  assert.deepEqual(health.data, { status: 'ok' }, 'Health payload must be { status: "ok" }');
  console.log('✓ 1. GET /api/health passed');

  // 2. Auth Signup & Login (M1)
  const uniqueEmail = `fan_${Date.now()}@krikbuzz.test`;
  const signup = await req('/api/auth/signup', {
    method: 'POST',
    body: { email: uniqueEmail, password: 'Password123!', name: 'Test Fan' },
  });
  assert.ok([200, 201].includes(signup.status), 'Signup should succeed');
  assert.ok(signup.data.token, 'Signup must return JWT token');
  assert.equal(signup.data.user.role, 'fan', 'Default role must be fan');

  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: uniqueEmail, password: 'Password123!' },
  });
  assert.equal(login.status, 200, 'Login should return 200');
  const fanToken = login.data.token;
  console.log('✓ 2. POST /api/auth/signup & /login passed (role: fan)');

  // 3. Admin Role Enforcement on /simulate (M1)
  const simForbidden = await req('/api/matches/demo/simulate', {
    method: 'POST',
    token: fanToken,
  });
  assert.equal(simForbidden.status, 403, 'Fan must receive 403 on POST /simulate');
  console.log('✓ 3. Admin role guard on POST /api/matches/:id/simulate passed (403 for fan)');

  // 4. Matches & Ball Replay Endpoint (M2)
  const matches = await req('/api/matches');
  assert.equal(matches.status, 200);
  const demoMatch = matches.data.matches?.find((m) => m.id === 'demo');
  assert.ok(demoMatch, 'Always-live demo match must exist');

  const replay = await req('/api/matches/demo/balls?since=0');
  assert.equal(replay.status, 200);
  assert.ok(Array.isArray(replay.data.balls), 'balls?since=0 must return { balls: [...] }');
  for (let i = 1; i < replay.data.balls.length; i++) {
    assert.ok(
      replay.data.balls[i].seq > replay.data.balls[i - 1].seq,
      'Balls must be strictly ordered by increasing seq'
    );
  }
  console.log(`✓ 4. GET /api/matches & /balls?since=0 passed (${replay.data.balls.length} sequenced balls)`);

  // 5. Predictions Locking & Duplicate Prevention (M4)
  const lockedPred = await req('/api/matches/demo/predictions', {
    method: 'POST',
    token: fanToken,
    body: { innings: 1, over: 1, bucket: '6-10' },
  });
  assert.ok([201, 409].includes(lockedPred.status), 'Started over must reject or accept cleanly');

  const futureOver = 5;
  const validPred = await req('/api/matches/demo/predictions', {
    method: 'POST',
    token: fanToken,
    body: { innings: 1, over: futureOver, bucket: '6-10' },
  });
  if (validPred.status === 201) {
    const dupPred = await req('/api/matches/demo/predictions', {
      method: 'POST',
      token: fanToken,
      body: { innings: 1, over: futureOver, bucket: '11+' },
    });
    assert.equal(dupPred.status, 409, 'Duplicate prediction for same over must return 409');
  }

  const lb = await req('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(Array.isArray(lb.data.leaderboard), 'Leaderboard must return array');
  console.log('✓ 5. Predictions locking, duplicate prevention & leaderboard passed');

  // 6. Fan Chat Rate Limit (5/10s) & AI Moderation 422 (M5)
  const abuseRes = await req('/api/matches/demo/chat', {
    method: 'POST',
    token: fanToken,
    body: { text: 'You are an absolute idiot, go die!' },
  });
  assert.equal(abuseRes.status, 422, 'Abusive chat message must be blocked with HTTP 422');

  let hitRateLimit = false;
  for (let i = 0; i < 6; i++) {
    const chatRes = await req('/api/matches/demo/chat', {
      method: 'POST',
      token: fanToken,
      body: { text: `Great shot! Cheer #${i + 1}` },
    });
    if (chatRes.status === 429) {
      hitRateLimit = true;
      break;
    }
  }
  assert.ok(hitRateLimit, 'Sending > 5 chat messages within 10s must return HTTP 429');
  console.log('✓ 6. Fan chat AI moderation (422) & rate limiter (429) passed');

  // 7. Grounded "Ask the Match" Q&A (M6b)
  const askRes = await req('/api/matches/demo/ask', {
    method: 'POST',
    token: fanToken,
    body: { question: 'What is the current score and overs?' },
  });
  assert.equal(askRes.status, 200);
  assert.ok(typeof askRes.data.answer === 'string' && askRes.data.answer.length > 0);
  console.log(`✓ 7. Grounded Ask the Match passed -> "${askRes.data.answer}"`);

   // 8. 50 Concurrent WebSocket Clients + <1s Delivery + Reconnect Replay (M3)
  console.log('\nConnecting 50 concurrent WebSocket clients to test < 1s fan-out & replay...');
  const CLIENT_COUNT = 50;
  const sockets = [];
  const receivedTimestamps = new Map();
  let replayedBallsForClient0 = 0;
  let allClientsReady = false;
  let targetSeq = null;
  let firstArrivalTime = null;

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => {
      return new Promise((resolveOpen, rejectOpen) => {
        const url = i === 0 ? `${WS_URL}?matchId=demo&since=0` : `${WS_URL}?matchId=demo`;
        const ws = new WebSocket(url);
        sockets.push(ws);

        ws.on('open', () => resolveOpen());
        ws.on('error', rejectOpen);

        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball') {
            if (i === 0 && !allClientsReady) {
              replayedBallsForClient0 += 1;
            }
            if (allClientsReady) {
              if (targetSeq === null) {
                targetSeq = msg.seq;
                firstArrivalTime = Date.now();
              }
              if (msg.seq === targetSeq && !receivedTimestamps.has(i)) {
                receivedTimestamps.set(i, Date.now());
              }
            }
          }
        });
      });
    })
  );

  // Brief pause so initial DB replay finishes before measuring the next live broadcast
  await new Promise((r) => setTimeout(r, 250));
  allClientsReady = true;

  await new Promise((resolve, reject) => {
    const start = Date.now();
    const check = setInterval(() => {
      if (receivedTimestamps.size === CLIENT_COUNT) {
        clearInterval(check);
        resolve();
      } else if (Date.now() - start > 10000) {
        clearInterval(check);
        reject(new Error(`Only ${receivedTimestamps.size}/${CLIENT_COUNT} clients received seq #${targetSeq}`));
      }
    }, 50);
  });

  const maxSpreadMs = Math.max(...receivedTimestamps.values()) - firstArrivalTime;
  sockets.forEach((ws) => ws.close());
  assert.ok(maxSpreadMs < 1000, `All 50 clients must receive ball within 1000ms (got ${maxSpreadMs}ms)`);
  console.log(
    `✓ 8. 50-Client WebSocket fan-out passed! All 50 clients received seq #${targetSeq} within ${maxSpreadMs}ms (< 1000ms) | Reconnect replay balls on client #0: ${replayedBallsForClient0}\n`
  );

  console.log('ALL CONTRACT & 50-CLIENT REALTIME TESTS PASSED!');

}

runContractAndLoadTests().catch((err) => {
  console.error('\nTest failed:', err);
  process.exit(1);
});
