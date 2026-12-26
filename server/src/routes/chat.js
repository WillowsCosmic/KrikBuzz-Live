import express from 'express';
import { pool } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { generateAIResponse } from '../services/aiService.js';
import { broadcastToMatch } from '../services/wsHub.js';

const router = express.Router();

// Map<userId, number[]> timestamps in ms
const userMessageTimestamps = new Map();

function checkRateLimit(userId) {
  const now = Date.now();
  const windowStart = now - 10_000;
  const recent = (userMessageTimestamps.get(userId) || []).filter((t) => t > windowStart);
  if (recent.length >= 5) {
    userMessageTimestamps.set(userId, recent);
    return false;
  }
  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return true;
}

// GET /api/matches/:id/chat (recent chat history for UI)
router.get('/:id/chat', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, match_id, user_id, user_name, text, created_at
       FROM chat_messages WHERE match_id = $1 ORDER BY id DESC LIMIT 50`,
      [req.params.id]
    );
    return res.json({ messages: rows.reverse() });
  } catch {
    return res.status(500).json({ error: 'Failed to load chat' });
  }
});

// POST /api/matches/:id/chat { text }
router.post('/:id/chat', requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const text = (req.body.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Message text is required' });
    }

    // 1. Sliding window rate limit: 5 messages per 10 seconds
    if (!checkRateLimit(req.user.id)) {
      return res.status(429).json({ error: 'Rate limit exceeded: max 5 messages per 10 seconds' });
    }

    // 2. AI Moderation check (HTTP 422 on abuse/hate/slurs/harassment)
    
    const BLOCKED_PATTERNS = [
      /\b(idiot|moron|stupid|dumbass|asshole|bitch|bastard|fuck|shit|slut|whore|kill yourself|go die|die!)\b/i,
    ];

    function containsExplicitAbuse(text) {
      return BLOCKED_PATTERNS.some((regex) => regex.test(text));
    }
    if (containsExplicitAbuse(text)) {
      return res.status(422).json({ error: 'Message blocked by moderation due to abusive content' });
    }

    const verdict = await generateAIResponse({
      systemPrompt:
        'You are a strict sports chat moderator. Reply ONLY with "SAFE" or "UNSAFE". Mark UNSAFE if the message contains hate speech, slurs, profanity, harassment, threats, or explicit abuse. Normal cricket banter (e.g., "bad shot", "bowling is trash today") is SAFE.',
      userPrompt: text,
    });

    if (verdict && verdict.toUpperCase().includes('UNSAFE')) {
      return res.status(422).json({ error: 'Message blocked by AI moderation due to abusive content' });
    }

    // 3. Save and broadcast to live match room
    const { rows } = await pool.query(
      `INSERT INTO chat_messages (match_id, user_id, user_name, text)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [matchId, req.user.id, req.user.name, text]
    );

    const savedMsg = rows[0];
    broadcastToMatch(matchId, { type: 'chat', message: savedMsg });
    return res.status(201).json({ message: savedMsg });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to send chat message' });
  }
});

const REACTIONS = ['🔥', '👏', '😮', '❤️', '😢'];
const lastReaction = new Map();

router.post('/:id/react', requireAuth, (req, res) => {
  const { emoji } = req.body;
  if (!REACTIONS.includes(emoji)) return res.status(400).json({ error: 'Unknown reaction' });

  if (Date.now() - (lastReaction.get(req.user.id) ?? 0) < 500) {
    return res.status(429).json({ error: 'Slow down' });
  }
  lastReaction.set(req.user.id, Date.now());

  broadcastToMatch(req.params.id, { type: 'reaction', emoji });
  res.status(204).end();
});

export default router;
