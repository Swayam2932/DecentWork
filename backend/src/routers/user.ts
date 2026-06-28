import { Router, Response } from 'express';
import prisma from '../db.js';
import { authMiddleware, signToken } from '../middleware/auth.js';
import { AuthRequest } from '../types.js';
import { mlService } from '../services/ml.service.js';
import { generatePresignedPost } from '../services/s3.service.js';
import { solanaService } from '../services/solana.service.js';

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

    // Verify Solana escrow transaction
    await solanaService.verifyTransaction(signature);

    // Extract AI tags
    let aiTags: string[] = [];
    try {
      const tagResult = await mlService.extractTags(title + ' ' + (description || ''));
      aiTags = tagResult.all_tags || [];
    } catch { /* ML service may not be running */ }

    const task = await prisma.task.create({
      data: {
        title,
        description: description || null,
        type: type || 'THUMBNAIL_VOTE',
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
            s3_key: opt.s3_key,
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

// GET /v1/user/presignedUrl — Generate S3 presigned upload URL
router.get('/presignedUrl', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.query.taskId as string);
    const fileName = req.query.fileName as string;

    if (!taskId || !fileName) {
      res.status(400).json({ error: 'taskId and fileName are required' });
      return;
    }

    const result = await generatePresignedPost(taskId, fileName);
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
