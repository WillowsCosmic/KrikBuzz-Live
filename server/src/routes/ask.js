import express from 'express';
import { pool } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { computeScorecard } from '../services/cricketEngine.js';
import { generateAIResponse } from '../services/aiService.js';

const router = express.Router();

function quickAnswer(question, batting, bowling, sc) {
  const q = question.toLowerCase().replace(/[?.!]/g, '').replace(/\s+/g, ' ').trim();

  if (/^(who is |who's )?(the )?(top|highest|leading) (run )?scorer$|^who (has )?(scored )?(the )?most runs$/.test(q)) {
    const top = Object.entries(batting).sort((a, b) => b[1].runs - a[1].runs)[0];
    return top && `${top[0]} is the top scorer with ${top[1].runs} runs off ${top[1].balls} balls.`;
  }

  if (/^(who is |who's )?(the )?(best|top|leading) bowler$|^who (has )?(taken )?(the )?most wickets$/.test(q)) {
    const best = Object.entries(bowling).sort(
      (a, b) => b[1].wickets - a[1].wickets || a[1].runsConceded - b[1].runsConceded)[0];
    return best && `${best[0]} leads with ${best[1].wickets} wicket(s) for ${best[1].runsConceded} runs.`;
  }

  if (/^how many wickets( have)?( fallen| are down)?$/.test(q)) {
    return `${sc.wickets} wicket(s) have fallen.`;
  }

  if (/^(what is |what's )?(the )?(current )?(score|run rate)( and overs)?$/.test(q)) {
    return `The score is ${sc.runs}/${sc.wickets} in ${sc.overs} overs (run rate ${sc.runRate}).`;
  }

  return null;
}

// POST /api/matches/:id/ask { question }
router.post('/:id/ask', requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const question = (req.body.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const { rows: balls } = await pool.query(
      `SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC`,
      [matchId]
    );

    if (balls.length === 0) {
      return res.json({
        answer: 'No deliveries have been bowled in this match yet, so no stats are available.',
      });
    }

    // Deterministic aggregation in code so the AI never guesses math
    const scorecard = computeScorecard(balls, 1);
    const batting = {};
    const bowling = {};

    for (const b of balls) {
      if (!batting[b.batter]) {
        batting[b.batter] = { runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
      }
      if (b.extras_type !== 'WD') {
        const batRuns = b.extras_type === 'NB' ? Math.max(0, b.runs - 1) : b.runs;
        batting[b.batter].runs += batRuns;
        if (batRuns === 4) batting[b.batter].fours += 1;
        if (batRuns === 6) batting[b.batter].sixes += 1;
        batting[b.batter].balls += 1;
      }
      if (b.is_wicket) batting[b.batter].out = true;

      if (!bowling[b.bowler]) {
        bowling[b.bowler] = { runsConceded: 0, legalBalls: 0, wickets: 0 };
      }
      bowling[b.bowler].runsConceded += b.runs;
      if (b.is_legal) bowling[b.bowler].legalBalls += 1;
      if (b.is_wicket) bowling[b.bowler].wickets += 1;
    }
    const quick = quickAnswer(question, batting, bowling, scorecard);
if (quick) return res.json({ answer: quick });

    const verifiedContext = {
      scorecard,
      battingStats: batting,
      bowlingStats: bowling,
      last5Balls: balls.slice(-5).map((b) => ({
        seq: b.seq,
        over: `${b.over_num - 1}.${b.ball_in_over}`,
        batter: b.batter,
        bowler: b.bowler,
        runs: b.runs,
        extras: b.extras_type,
        wicket: b.is_wicket,
      })),
    };

    const answer = await generateAIResponse({
      systemPrompt:
        'You are a strictly factual cricket stats assistant. Answer the user question using ONLY the verified JSON match data provided. NEVER invent, estimate, or extrapolate any number or fact not explicitly in the JSON. If the JSON does not contain the data needed to answer (for example weather, pitch report, player age, or future outcomes), explicitly say: "I cannot answer that because that information is not available in the match data." Keep answers concise (1-3 sentences).',
      userPrompt: `MATCH DATA:\n${JSON.stringify(verifiedContext)}\n\nQUESTION: ${question}`,
    });

    if (!answer) {
  return res.json({
    answer: 'The AI is unavailable right now. Try asking about the score, top scorer or best bowler.',
  });
}

    return res.json({ answer });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to answer match question' });
  }
});

export default router;
