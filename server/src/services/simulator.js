import { pool } from '../db/index.js';
import { broadcastToMatch, getConnectedClientCount } from './wsHub.js';
import { getBucketForRuns, scorePredictionBucket } from './cricketEngine.js';
import { generateAIResponse } from './aiService.js';

const BATTERS = ['Rohit Sharma', 'Virat Kohli', 'Suryakumar Yadav', 'Hardik Pandya', 'Rishabh Pant', 'Rinku Singh'];
const BOWLERS = ['Pat Cummins', 'Mitchell Starc', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'];

const OUTCOMES = [
  { runs: 0, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: true, isWicket: false, extrasType: null },
  { runs: 2, isLegal: true, isWicket: false, extrasType: null },
  { runs: 4, isLegal: true, isWicket: false, extrasType: null },
  { runs: 6, isLegal: true, isWicket: false, extrasType: null },
  { runs: 1, isLegal: false, isWicket: false, extrasType: 'WD' },
  { runs: 1, isLegal: false, isWicket: false, extrasType: 'NB' },
  { runs: 0, isLegal: true, isWicket: true, extrasType: null, wicketType: 'caught' },
];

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

export async function emitNextBall(matchId = 'demo') {
  const { rows: existingBalls } = await pool.query(
    `SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC`,
    [matchId]
  );

  // Reset demo match after 5 overs (30 legal balls) so it loops forever cleanly
  const legalCount = existingBalls.filter((b) => b.is_legal).length;
  if (matchId === 'demo' && legalCount >= 30) {
    await pool.query(`DELETE FROM balls WHERE match_id = $1`, [matchId]);
    await pool.query(`DELETE FROM predictions WHERE match_id = $1`, [matchId]);
    broadcastToMatch(matchId, { type: 'match_reset', matchId });
    return emitNextBall(matchId);
  }

  const nextSeq = existingBalls.length > 0 ? existingBalls[existingBalls.length - 1].seq + 1 : 1;
  const overNum = Math.floor(legalCount / 6) + 1;
  const ballInOver = (legalCount % 6) + 1;
  const outcome = OUTCOMES[Math.floor(Math.random() * OUTCOMES.length)];
  const batter = BATTERS[(nextSeq + overNum) % BATTERS.length];
  const bowler = BOWLERS[(overNum - 1) % BOWLERS.length];

  const fallbackText = outcome.isWicket
    ? `OUT! ${bowler} strikes, ${batter} departs!`
    : outcome.extrasType
    ? `${outcome.extrasType} called by the umpire, ${outcome.runs} extra run.`
    : `${bowler} to ${batter}, ${outcome.runs} run${outcome.runs === 1 ? '' : 's'}.`;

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

  // 3. Non-blocking AI commentary (only calls LLM if at least 1 fan is connected)
  if (getConnectedClientCount(matchId) > 0) {
    generateAIResponse({
      fast: true,
      systemPrompt:
        'You are an energetic cricket commentator. Write ONE short, punchy commentary sentence (max 18 words) using ONLY the provided ball data. Never invent stats or scores.',
      userPrompt: JSON.stringify({
        over: `${overNum - 1}.${ballInOver}`,
        bowler,
        batter,
        runs: outcome.runs,
        extras: outcome.extrasType,
        wicket: outcome.isWicket,
      }),
    }).then(async (aiLine) => {
      if (aiLine) {
        await pool.query(`UPDATE balls SET commentary = $1 WHERE id = $2`, [aiLine, savedBall.id]);
        broadcastToMatch(matchId, { type: 'commentary', seq: savedBall.seq, commentary: aiLine });
      }
    });
  }

  return savedBall;
}

export function startDemoSimulator() {
  console.log('Starting always-live demo simulator (1 ball every 3s)...');
  setInterval(() => {
    emitNextBall('demo').catch((err) => console.error('Simulator tick error:', err.message));
  }, 3000);
}
