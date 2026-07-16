import { Router, Response } from 'express';
import prisma from '../db.js';
import { authMiddleware, signToken } from '../middleware/auth.js';
import { AuthRequest } from '../types.js';
import { mlService } from '../services/ml.service.js';
import { generatePresignedPost } from '../services/s3.service.js';
import { solanaService } from '../services/solana.service.js';

const VALID_TASK_TYPES = ['IMAGE_LABEL', 'THUMBNAIL_VOTE', 'TEXT_CLASSIFY', 'SURVEY', 'CUSTOM'];

const router = Router();

// POST /v1/user/signin — Wallet signature → JWT
router.post('/signin', async (req: AuthRequest, res: Response) => {
  try {
    const { address, signature } = req.body;
    if (!address) {
      res.status(400).json({ error: 'address is required' });
      return;
    }

    // In production: verify Solana wallet signature with tweetnacl
    // For dev: accept any address
    const user = await prisma.user.upsert({
      where: { address },
      update: {},
      create: { address },
    });

    const token = signToken({ id: user.id, address: user.address, role: 'user' });
    res.json({ token, user: { id: user.id, address: user.address, username: user.username } });
  } catch (err) {
    console.error('User signin error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/user/task — Create task with options
router.post('/task', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, type, options, amount, per_submission, max_submissions, signature, escrow_pda, deadline } = req.body;

    if (!title || !signature || !amount) {
      res.status(400).json({ error: 'title, signature, and amount are required' });
      return;
    }

    // Validate task type against enum
    const taskType = type || 'THUMBNAIL_VOTE';
    if (!VALID_TASK_TYPES.includes(taskType)) {
      res.status(400).json({ error: `Invalid task type. Must be one of: ${VALID_TASK_TYPES.join(', ')}` });
      return;
    }

    // Verify Solana escrow transaction
    await solanaService.verifyTransaction(signature);

    // Extract AI tags (non-blocking)
    let aiTags: string[] = [];
    try {
      const tagResult = await mlService.extractTags(title + ' ' + (description || ''));
      aiTags = tagResult.all_tags || [];
    } catch { /* ML service may not be running */ }

    const task = await prisma.task.create({
      data: {
        title,
        description: description || null,
        type: taskType,
        user_id: req.userId!,
        signature,
        escrow_pda: escrow_pda || null,
        amount,
        per_submission: per_submission || amount / (max_submissions || 100),
        max_submissions: max_submissions || 100,
        ai_tags: aiTags,
        deadline: deadline ? new Date(deadline) : null,
        status: 'ACTIVE',
        options: {
          create: (options || []).map((opt: any) => ({
            image_url: opt.image_url,
            s3_key: opt.s3_key || 'no-key',
            label: opt.label || null,
          })),
        },
      },
      include: { options: true },
    });

    res.json({ task });
  } catch (err) {
    console.error('Create task error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/user/task — List user's tasks (paginated)
router.get('/task', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const skip = (page - 1) * limit;

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where: { user_id: req.userId! },
        include: { options: true, _count: { select: { submissions: true } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.task.count({ where: { user_id: req.userId! } }),
    ]);

    res.json({ tasks, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('List tasks error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/user/task/:taskId — Get single task by ID
router.get('/task/:taskId', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.taskId as string);
    if (isNaN(taskId)) {
      res.status(400).json({ error: 'Invalid task ID' });
      return;
    }

    const task = await prisma.task.findFirst({
      where: { id: taskId, user_id: req.userId! },
      include: {
        options: true,
        _count: { select: { submissions: true } },
      },
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json({ task });
  } catch (err) {
    console.error('Get task error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/user/task/:taskId/cancel — Cancel a task
router.post('/task/:taskId/cancel', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.taskId as string);
    const task = await prisma.task.findFirst({
      where: { id: taskId, user_id: req.userId! },
    });

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    if (task.status !== 'ACTIVE' && task.status !== 'PENDING') {
      res.status(400).json({ error: 'Only active or pending tasks can be cancelled' });
      return;
    }

    const updatedTask = await prisma.task.update({
      where: { id: taskId },
      data: { status: 'CANCELLED' },
    });

    res.json({ task: updatedTask });
  } catch (err) {
    console.error('Cancel task error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/user/presignedUrl — Generate S3 presigned upload URL
router.get('/presignedUrl', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const taskIdStr = req.query.taskId as string;
    const fileName = req.query.fileName as string;

    // Accept taskId=0 as a valid "pre-task" upload identifier
    const taskId = parseInt(taskIdStr);
    if (isNaN(taskId) || !fileName) {
      res.status(400).json({ error: 'taskId and fileName are required' });
      return;
    }

    const result = await generatePresignedPost(taskId, decodeURIComponent(fileName));
    res.json(result);
  } catch (err) {
    console.error('Presigned URL error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/user/ai/draft — ML: generate task from brief
router.post('/ai/draft', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { brief } = req.body;
    if (!brief) {
      res.status(400).json({ error: 'brief is required' });
      return;
    }

    const draft = await mlService.generateTaskDraft(brief);
    res.json(draft);
  } catch (err) {
    console.error('AI draft error:', err);
    res.status(500).json({ error: 'ML service unavailable' });
  }
});

export default router;
