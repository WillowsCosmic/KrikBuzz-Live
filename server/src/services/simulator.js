import { pool } from '../db/index.js';
import { broadcastToMatch, getConnectedClientCount, pubClient } from './wsHub.js';
import { getBucketForRuns, scorePredictionBucket } from './cricketEngine.js';
import { generateAIResponse } from './aiService.js';
import crypto from 'crypto';


const BATTERS = [
  'Rohit Sharma',
  'Virat Kohli',
  'Suryakumar Yadav',
  'Hardik Pandya',
  'Rishabh Pant',
  'Rinku Singh',
  'Axar Patel',
];

const BOWLERS = ['Pat Cummins', 'Mitchell Starc', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'];

const OUTCOMES = [
  { runs: 0, isLegal: true, isWicket: false, extrasType: null },
  { runs: 0, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: true, isWicket: false, extrasType: null },
  { runs: 2, isLegal: true, isWicket: false, extrasType: null },
  { runs: 2, isLegal: true, isWicket: false, extrasType: null },
  { runs: 4, isLegal: true, isWicket: false, extrasType: null },
  { runs: 4, isLegal: true, isWicket: false, extrasType: null },
  { runs: 6, isLegal: true, isWicket: false, extrasType: null },
  { runs: 6, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: false, isWicket: false, extrasType: 'WD' },
  { runs: 1, isLegal: false, isWicket: false, extrasType: 'NB' },
  { runs: 0, isLegal: true, isWicket: true, extrasType: null, wicketType: 'caught' },
];

function computeCreaseState(existingBalls) {
  let striker = BATTERS[0];
  let nonStriker = BATTERS[1];
  let nextBatterIdx = 2;
  let legalBalls = 0;

  for (const b of existingBalls) {
    if (b.is_wicket) {
      striker = BATTERS[nextBatterIdx % BATTERS.length];
      nextBatterIdx += 1;
    } else {
      // Swap ends on odd runs off the bat (or wide/no-ball odd runs)
      const effectiveRuns = b.extras_type === 'WD' || b.extras_type === 'NB' ? b.runs - 1 : b.runs;
      if (effectiveRuns % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    if (b.is_legal) {
      legalBalls += 1;
      // Swap ends at the completion of every 6-ball over
      if (legalBalls % 6 === 0) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }
  }

  return { striker, nonStriker, legalBalls };
}

async function settleOverPredictions(matchId, innings, completedOverNum) {
  const { rows: overBalls } = await pool.query(
    `SELECT runs FROM balls WHERE match_id = $1 AND innings = $2 AND over_num = $3`,
    [matchId, innings, completedOverNum]
  );
  const totalOverRuns = overBalls.reduce((sum, b) => sum + b.runs, 0);
  const actualBucket = getBucketForRuns(totalOverRuns);

  const { rows: preds } = await pool.query(
    `SELECT id, bucket FROM predictions WHERE match_id = $1 AND innings = $2 AND over_num = $3 AND points_awarded IS NULL`,
    [matchId, innings, completedOverNum]
  );

  for (const p of preds) {
    const pts = scorePredictionBucket(p.bucket, actualBucket);
    await pool.query(`UPDATE predictions SET points_awarded = $1 WHERE id = $2`, [pts, p.id]);
  }

  if (preds.length > 0) {
    broadcastToMatch(matchId, {
      type: 'over_settled',
      innings,
      over: completedOverNum,
      totalRuns: totalOverRuns,
      actualBucket,
    });
  }
}
function buildDynamicCommentary({ bowler, batter, runs, extrasType, isWicket, overNum, ballInOver }) {
  const ballTag = `${overNum - 1}.${ballInOver}`;
  if (isWicket) {
    const lines = [
      `OUT! ${bowler} strikes on ${ballTag} — ${batter} holes out in the deep!`,
      `WICKET! ${bowler} gets the breakthrough! ${batter} has to walk back.`,
      `GOT HIM! Sharp catch off ${bowler} and ${batter}'s stay at the crease ends.`,
    ];
    return lines[(overNum + ballInOver) % lines.length];
  }
  if (extrasType === 'WD') {
    return `Wide ball signaled against ${bowler}, ${runs} extra added to the total.`;
  }
  if (extrasType === 'NB') {
    return `No-ball! ${bowler} oversteps on ${ballTag}, ${runs} run${runs === 1 ? '' : 's'} to the batting side.`;
  }
  if (runs === 6) {
    const lines = [
      `MAXIMUM! ${batter} launches ${bowler} high and handsome over the ropes for SIX!`,
      `HUGE SIX! Clean strike from ${batter} off ${bowler} on ${ballTag}!`,
      `INTO THE STANDS! ${batter} deposits ${bowler} all the way for 6 runs!`,
    ];
    return lines[(overNum + ballInOver) % lines.length];
  }
  if (runs === 4) {
    const lines = [
      `FOUR! Cracked through the covers by ${batter} off ${bowler}!`,
      `BOUNDARY! ${batter} finds the gap with precision against ${bowler} on ${ballTag}.`,
      `SHOT! ${batter} punishes ${bowler} to the fence for 4 runs!`,
    ];
    return lines[(overNum + ballInOver) % lines.length];
  }
  if (runs === 2) {
    return `Good running between the wickets! ${batter} works ${bowler} into the gap for 2 runs.`;
  }
  if (runs === 1) {
    return `${batter} rotates the strike neatly off ${bowler} for a single on ${ballTag}.`;
  }
  return `Dot ball! Tight line from ${bowler} keeps ${batter} quiet on ${ballTag}.`;
}

async function commentOver(matchId, overNum) {
  const { rows } = await pool.query(
    `SELECT seq, batter, bowler, runs, extras_type, is_wicket FROM balls
     WHERE match_id = $1 AND over_num = $2 ORDER BY seq`, [matchId, overNum]);

  const text = await generateAIResponse({
    systemPrompt: 'For EACH ball, write one cricket commentary line (max 15 words) using ONLY its data. Reply only with lines formatted seq|commentary.',
    userPrompt: JSON.stringify(rows),
  });

  for (const row of (text || '').split('\n')) {
    const [seqText, line] = row.split('|');
    const seq = Number(seqText);
    if (!line || !rows.some((b) => b.seq === seq)) continue;
    const res = await pool.query(
      `UPDATE balls SET commentary = $1 WHERE match_id = $2 AND seq = $3`,
      [line.trim(), matchId, seq]);
    if (res.rowCount) broadcastToMatch(matchId, { type: 'commentary', seq, commentary: line.trim() });
  }
}
let lastSummaryAt = 0;
function inningsFacts(balls) {
  const bat = {};
  for (const b of balls) {
    const runs = b.extras_type === 'WD' ? 0 : b.extras_type === 'NB' ? b.runs - 1 : b.runs;
    bat[b.batter] = (bat[b.batter] || 0) + runs;
  }
  const [name, runs] = Object.entries(bat).sort((a, b) => b[1] - a[1])[0];
  const total = balls.reduce((s, b) => s + b.runs, 0);
  const out = balls.filter((b) => b.is_wicket).map((b) => `${b.batter} (bowled by ${b.bowler})`);
  const sixes = balls.filter((b) => b.runs === 6).length;

  return [
    `India scored ${total} for ${out.length}.`,
    `${name} top scored with ${runs} runs.`,
    out.length ? `Dismissed: ${out.join(', ')}. Sixes hit: ${sixes}.` : `No wickets fell. Sixes hit: ${sixes}.`,
  ];
}

export async function emitNextBall(matchId = 'demo') {
  const { rows: existingBalls } = await pool.query(
    `SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC`,
    [matchId]
  );

  const wicketsLost = existingBalls.filter((b) => b.is_wicket).length;
  const { striker, legalBalls } = computeCreaseState(existingBalls);

  // Reset demo match after 5 overs (30 legal balls) or 6 wickets so it loops forever cleanly
  if (matchId === 'demo' && (legalBalls >= 30 || wicketsLost >= 6)) {
    const totalRuns = existingBalls.reduce((s, b) => s + Number(b.runs || 0), 0);
    const wantSummary = getConnectedClientCount(matchId) > 0 && Date.now() - lastSummaryAt > 600_000;
    if (wantSummary) lastSummaryAt = Date.now();

    (wantSummary ? generateAIResponse({
      systemPrompt: 'Rewrite these 3 facts as 3 short bullet points. Do not add, remove or infer any fact or number.',
      userPrompt: JSON.stringify(inningsFacts(existingBalls)),
    }) : Promise.resolve(null)).then((summary) => {
      if (summary) broadcastToMatch(matchId, { type: 'innings_summary', summary });
    });
    await pool.query(`DELETE FROM balls WHERE match_id = $1`, [matchId]);
    await pool.query(`DELETE FROM predictions WHERE match_id = $1`, [matchId]);
    broadcastToMatch(matchId, { type: 'match_reset', matchId });
    return emitNextBall(matchId);
  }


  const nextSeq = existingBalls.length > 0 ? existingBalls[existingBalls.length - 1].seq + 1 : 1;
  const overNum = Math.floor(legalBalls / 6) + 1;
  const ballInOver = (legalBalls % 6) + 1;
  let outcome = OUTCOMES[Math.floor(Math.random() * OUTCOMES.length)];
  const batter = striker;
  const bowler = BOWLERS[(overNum - 1) % BOWLERS.length];

  if (batter === 'Rohit Sharma' && outcome.isWicket && overNum === 1) {
    outcome = { runs: 4, isLegal: true, isWicket: false, extrasType: null };
  }


  const fallbackText = buildDynamicCommentary({
    bowler, batter, overNum, ballInOver,
    runs: outcome.runs,
    extrasType: outcome.extrasType,
    isWicket: outcome.isWicket,
  });

  const { rows } = await pool.query(
    `INSERT INTO balls (match_id, seq, innings, over_num, ball_in_over, is_legal, runs, extras_type, is_wicket, wicket_type, batter, bowler, commentary)
     VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      matchId,
      nextSeq,
      overNum,
      ballInOver,
      outcome.isLegal,
      outcome.runs,
      outcome.extrasType,
      outcome.isWicket,
      outcome.wicketType || null,
      batter,
      bowler,
      fallbackText,
    ]
  );

  const savedBall = rows[0];

  // 1. Immediately fan out ball to all WebSocket clients (< 50ms)
  broadcastToMatch(matchId, { type: 'ball', ...savedBall });

  // 2. If 6th legal ball of the over completed, settle predictions for this over
  if (outcome.isLegal && ballInOver === 6) {
    await settleOverPredictions(matchId, 1, overNum);
  }


  if (outcome.isLegal && ballInOver === 6 && getConnectedClientCount(matchId) > 0) {
    commentOver(matchId, overNum).catch((e) => console.warn('Commentary:', e.message));
  }

  return savedBall;
}
const INSTANCE_ID = crypto.randomUUID();

export function startDemoSimulator() {
  let busy = false;
  console.log(`Starting always-live demo simulator (instance ${INSTANCE_ID.slice(0, 8)})...`);
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      if (pubClient && pubClient.status === 'ready') {
        const acquired = await pubClient.set('krikbuzz:lock:sim:demo', INSTANCE_ID, 'PX', 2900, 'NX');
        if (!acquired) return;
      }
      await emitNextBall('demo');
    } catch (err) {
      console.error('Simulator tick error:', err.message);
    } finally {
      busy = false;
    }
  }, 3000);
}
