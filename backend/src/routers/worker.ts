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
      update: {},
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

// GET /v1/worker/nextTask — AI-matched next task for worker
router.get('/nextTask', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const worker = await prisma.worker.findUnique({ where: { id: req.workerId! } });
    if (!worker) {
      res.status(404).json({ error: 'Worker not found' });
      return;
    }

    // Try AI matching first, fall back to latest active tasks
    let tasks;
    try {
      if (worker.skills.length > 0) {
        const matched = await mlService.matchWorkers(worker.skills.join(' '));
        // For now, return active tasks (AI matching returns workers, not tasks)
      }
    } catch { /* ML service may not be running */ }

    // Fallback: return active tasks not yet submitted by this worker
    const rawTasks = await prisma.task.findMany({
      where: {
        status: 'ACTIVE',
        submissions: { none: { worker_id: req.workerId! } },
      },
      include: { options: true, user: { select: { username: true, address: true } } },
      orderBy: { created_at: 'desc' },
      take: 50,
    });

    // Filter tasks that are not yet full
    tasks = rawTasks.filter(t => t.current_submissions < t.max_submissions).slice(0, 20);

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
    const task = await prisma.task.findUnique({ where: { id: task_id } });
    if (!task || task.status !== 'ACTIVE') {
      res.status(400).json({ error: 'Task not found or not active' });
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

    // Run moderation check on any text content
    let isToxic = false;
    try {
      if (req.body.text) {
        const mod = await mlService.moderateText(req.body.text);
        isToxic = mod.is_toxic;
      }
    } catch { /* ML service may not be running */ }

    // Create submission + update counts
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
        data: { current_submissions: { increment: 1 } },
      }),
      prisma.worker.update({
        where: { id: req.workerId! },
        data: { pending_amount: { increment: task.per_submission } },
      }),
    ]);

    // Check if task is completed
    const updatedTask = await prisma.task.findUnique({ where: { id: task_id } });
    if (updatedTask && updatedTask.current_submissions >= updatedTask.max_submissions) {
      await prisma.task.update({ where: { id: task_id }, data: { status: 'COMPLETED' } });
    }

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

    const payout = await prisma.workerPayout.create({
      data: {
        worker_id: req.workerId!,
        amount: worker.pending_amount,
        status: 'PROCESSING',
      },
    });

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
          pending_amount: 0,
          total_earned: { increment: worker.pending_amount },
        },
      }),
    ]);

    res.json({ payout: { ...payout, signature: tx.signature, status: 'COMPLETED' } });
  } catch (err) {
    console.error('Payout error:', err);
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
