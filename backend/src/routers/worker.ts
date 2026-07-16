import { Router, Response } from 'express';
import prisma from '../db.js';
import { authMiddleware, signToken } from '../middleware/auth.js';
import { AuthRequest } from '../types.js';
import { mlService } from '../services/ml.service.js';
import { solanaService } from '../services/solana.service.js';

const router = Router();

// POST /v1/worker/signin — Wallet signature → JWT
router.post('/signin', async (req: AuthRequest, res: Response) => {
  try {
    const { address, signature, skills } = req.body;
    if (!address) {
      res.status(400).json({ error: 'address is required' });
      return;
    }

    const worker = await prisma.worker.upsert({
      where: { address },
      update: { skills: skills && skills.length > 0 ? skills : undefined },
      create: { address, skills: skills || [] },
    });

    const token = signToken({ id: worker.id, address: worker.address, role: 'worker' });
    res.json({
      token,
      worker: {
        id: worker.id,
        address: worker.address,
        username: worker.username,
        skills: worker.skills,
      },
    });
  } catch (err) {
    console.error('Worker signin error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/worker/nextTask — Get next available task for worker
router.get('/nextTask', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const worker = await prisma.worker.findUnique({ where: { id: req.workerId! } });
    if (!worker) {
      res.status(404).json({ error: 'Worker not found' });
      return;
    }

    // Return active tasks not yet submitted by this worker and not full
    const rawTasks = await prisma.task.findMany({
      where: {
        status: 'ACTIVE',
        submissions: { none: { worker_id: req.workerId! } },
      },
      include: { options: true, user: { select: { username: true, address: true } } },
      orderBy: { created_at: 'desc' },
      take: 50,
    });

    // Filter tasks that are not yet full (application-level since Prisma can't compare columns)
    const tasks = rawTasks.filter(t => t.current_submissions < t.max_submissions).slice(0, 20);

    res.json({ tasks });
  } catch (err) {
    console.error('Next task error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/worker/submission — Submit vote/answer for a task
router.post('/submission', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { task_id, option_id } = req.body;
    if (!task_id || !option_id) {
      res.status(400).json({ error: 'task_id and option_id are required' });
      return;
    }

    // Check task exists and is active
    const task = await prisma.task.findUnique({
      where: { id: task_id },
      include: { options: { select: { id: true } } },
    });
    if (!task || task.status !== 'ACTIVE') {
      res.status(400).json({ error: 'Task not found or not active' });
      return;
    }

    // Validate that option_id belongs to this task
    const validOptionIds = task.options.map(o => o.id);
    if (!validOptionIds.includes(option_id)) {
      res.status(400).json({ error: 'option_id does not belong to this task' });
      return;
    }

    // Check task isn't full
    if (task.current_submissions >= task.max_submissions) {
      res.status(400).json({ error: 'Task has reached maximum submissions' });
      return;
    }

    // Check not already submitted
    const existing = await prisma.submission.findUnique({
      where: { worker_id_task_id: { worker_id: req.workerId!, task_id } },
    });
    if (existing) {
      res.status(400).json({ error: 'Already submitted for this task' });
      return;
    }

    // Run moderation check on any text content (non-blocking)
    let isToxic = false;
    try {
      if (req.body.text) {
        const mod = await mlService.moderateText(req.body.text);
        isToxic = mod.is_toxic;
      }
    } catch { /* ML service may not be running */ }

    // Create submission + update counts + credit worker atomically
    const newSubmissionCount = task.current_submissions + 1;
    const shouldComplete = newSubmissionCount >= task.max_submissions;

    const [submission] = await prisma.$transaction([
      prisma.submission.create({
        data: {
          worker_id: req.workerId!,
          task_id,
          option_id,
          amount: task.per_submission,
          is_toxic_flag: isToxic,
        },
      }),
      prisma.option.update({
        where: { id: option_id },
        data: { vote_count: { increment: 1 } },
      }),
      prisma.task.update({
        where: { id: task_id },
        data: {
          current_submissions: { increment: 1 },
          ...(shouldComplete ? { status: 'COMPLETED' } : {}),
        },
      }),
      prisma.worker.update({
        where: { id: req.workerId! },
        data: { pending_amount: { increment: task.per_submission } },
      }),
    ]);

    res.json({ submission, is_toxic_flag: isToxic });
  } catch (err) {
    console.error('Submission error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/worker/balance — Get worker's pending SOL balance
router.get('/balance', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const worker = await prisma.worker.findUnique({ where: { id: req.workerId! } });
    if (!worker) {
      res.status(404).json({ error: 'Worker not found' });
      return;
    }
    res.json({
      pending_amount: worker.pending_amount,
      total_earned: worker.total_earned,
    });
  } catch (err) {
    console.error('Balance error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/worker/payout — Request SOL payout
router.post('/payout', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const worker = await prisma.worker.findUnique({ where: { id: req.workerId! } });
    if (!worker || Number(worker.pending_amount) <= 0) {
      res.status(400).json({ error: 'No pending balance' });
      return;
    }

    const payoutAmount = worker.pending_amount;

    const payout = await prisma.workerPayout.create({
      data: {
        worker_id: req.workerId!,
        amount: payoutAmount,
        status: 'PROCESSING',
      },
    });

    try {
      // Stub: dispense from escrow
      const tx = await solanaService.dispenseEscrow('stub-pda', worker.address, 500);

      await prisma.$transaction([
        prisma.workerPayout.update({
          where: { id: payout.id },
          data: { status: 'COMPLETED', signature: tx.signature },
        }),
        prisma.worker.update({
          where: { id: req.workerId! },
          data: {
            pending_amount: { decrement: payoutAmount },
            total_earned: { increment: payoutAmount },
          },
        }),
      ]);

      res.json({ payout: { ...payout, signature: tx.signature, status: 'COMPLETED' } });
    } catch (dispenseErr) {
      // Mark payout as failed if dispense fails
      await prisma.workerPayout.update({
        where: { id: payout.id },
        data: { status: 'FAILED' },
      });
      console.error('Payout dispense error:', dispenseErr);
      res.status(500).json({ error: 'Payout transaction failed' });
    }
  } catch (err) {
    console.error('Payout error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /v1/worker/profile — Update worker skills/username
router.patch('/profile', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { username, skills } = req.body;
    const worker = await prisma.worker.update({
      where: { id: req.workerId! },
      data: {
        ...(username !== undefined ? { username } : {}),
        ...(skills !== undefined ? { skills } : {}),
      },
    });
    res.json({ worker });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/worker/dispute — Create a dispute for a task
router.post('/dispute', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { task_id, reason } = req.body;
    if (!task_id || !reason) {
      res.status(400).json({ error: 'task_id and reason are required' });
      return;
    }

    // Verify the worker has a submission for this task
    const submission = await prisma.submission.findUnique({
      where: { worker_id_task_id: { worker_id: req.workerId!, task_id } },
    });
    if (!submission) {
      res.status(400).json({ error: 'You have no submission for this task' });
      return;
    }

    // Try AI resolution
    let aiVerdict = null;
    let aiConfidence = null;
    try {
      const task = await prisma.task.findUnique({ where: { id: task_id } });
      if (task) {
        const result = await mlService.resolveDispute(task, reason);
        aiVerdict = result.verdict;
        aiConfidence = result.confidence;
      }
    } catch { /* ML service may not be running */ }

    const dispute = await prisma.dispute.create({
      data: {
        task_id,
        worker_id: req.workerId!,
        reason,
        ai_verdict: aiVerdict,
        ai_confidence: aiConfidence,
        status: aiVerdict ? 'AI_RESOLVED' : 'OPEN',
      },
    });

    res.json({ dispute });
  } catch (err) {
    console.error('Create dispute error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/worker/ai/propose — Stream AI proposal writing assistant
router.post('/ai/propose', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { brief } = req.body;
    if (!brief) {
      res.status(400).json({ error: 'brief is required' });
      return;
    }

    const stream = await mlService.streamTaskDraft(brief);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    stream.pipe(res);
  } catch (err) {
    console.error('AI propose error:', err);
    res.status(500).json({ error: 'ML service unavailable' });
  }
});

export default router;
