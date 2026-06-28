import { Router, Response } from 'express';
import prisma from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { AuthRequest } from '../types.js';

const router = Router();

// POST /v1/ai/feedback — Store user thumbs up/down on AI output
router.post('/feedback', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { log_id, feedback } = req.body;

    if (!log_id || !feedback) {
      res.status(400).json({ error: 'log_id and feedback are required' });
      return;
    }

    if (!['helpful', 'not_helpful', 'correct', 'incorrect'].includes(feedback)) {
      res.status(400).json({ error: 'feedback must be: helpful, not_helpful, correct, or incorrect' });
      return;
    }

    await prisma.mLInferenceLog.update({
      where: { id: log_id },
      data: { user_feedback: feedback },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('AI feedback error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
