import express from 'express';
import { pool } from '../db/index.js';
import { computeScorecard } from '../services/cricketEngine.js';
import { emitNextBall } from '../services/simulator.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// GET /api/matches
router.get('/', async (_req, res) => {
  try {
    const { rows: matches } = await pool.query(`SELECT * FROM matches ORDER BY created_at ASC`);
    const enriched = await Promise.all(
      matches.map(async (m) => {
        const { rows: balls } = await pool.query(
          `SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC`,
          [m.id]
        );
        return {
          ...m,
          scorecard: computeScorecard(balls, m.current_innings),
        };
      })
    );
    return res.json({ matches: enriched });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to fetch matches' });
  }
});

// GET /api/matches/:id/balls?since=<seq>
router.get('/:id/balls', async (req, res) => {
  try {
    const matchId = req.params.id;
    const since = req.query.since !== undefined ? parseInt(req.query.since, 10) : 0;
    const safeSince = Number.isFinite(since) ? since : 0;

    const { rows } = await pool.query(
      `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`,
      [matchId, safeSince]
    );
    return res.json({ balls: rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to fetch balls' });
  }
});

// POST /api/matches/:id/simulate (Admin only)
router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  try {
    const ball = await emitNextBall(req.params.id);
    return res.json({ ball });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Simulation step failed' });
  }
});

export default router;
