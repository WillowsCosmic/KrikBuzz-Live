import express from 'express';
import { pool } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { computeScorecard } from '../services/cricketEngine.js';

const router = express.Router();
const VALID_BUCKETS = ['0-5', '6-10', '11+'];

// POST /api/matches/:id/predictions { innings, over, bucket }
router.post('/:id/predictions', requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const { innings = 1, over, bucket } = req.body;

    if (!Number.isInteger(over) || over < 1 || !VALID_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Valid innings, over (>=1), and bucket (0-5, 6-10, 11+) required' });
    }

    const { rows: balls } = await pool.query(
      `SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC`,
      [matchId]
    );
    const scorecard = computeScorecard(balls, innings);

    // Lock check: if legalBalls == 0, over 1 hasn't started yet (allowed).
    // Once ball 1 of over N is bowled, over N is locked; fans must predict over N+1 or later.
    const overAlreadyStarted = balls.some((b) => b.innings === innings && b.over_num >= over);
    if (overAlreadyStarted || over < scorecard.currentOverNumber) {
      return res.status(409).json({ error: `Over ${over} has already started and is locked` });
    }

    const { rows } = await pool.query(
      `INSERT INTO predictions (match_id, user_id, innings, over_num, bucket)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [matchId, req.user.id, innings, over, bucket]
    );

    return res.status(201).json({ prediction: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'You have already submitted a prediction for this over' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Failed to save prediction' });
  }
});

// GET /api/matches/:id/leaderboard
router.get('/:id/leaderboard', async (req, res) => {
  try {
    const matchId = req.params.id;
    const { rows } = await pool.query(
      `SELECT
         u.id AS user_id,
         u.name,
         COALESCE(SUM(p.points_awarded), 0)::int AS points,
         COUNT(p.id)::int AS predictions_count
       FROM users u
       JOIN predictions p ON p.user_id = u.id
       WHERE p.match_id = $1
       GROUP BY u.id, u.name
       ORDER BY points DESC, predictions_count ASC, u.id ASC`,
      [matchId]
    );
    return res.json({ leaderboard: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to load leaderboard' });
  }
});

export default router;
