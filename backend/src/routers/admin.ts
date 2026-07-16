import { Router, Response, NextFunction } from 'express';
import prisma from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { AuthRequest } from '../types.js';

const router = Router();

// Admin role check — only users with 'user' role can access admin routes
// In production, add a dedicated 'admin' role to the JWT
function adminCheck(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.userId) {
    res.status(403).json({ error: 'Admin access only. Workers cannot access admin endpoints.' });
    return;
  }
  next();
}

// GET /v1/admin/disputes — All open disputes with AI verdict
router.get('/disputes', authMiddleware, adminCheck, async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);

    const [disputes, total] = await Promise.all([
      prisma.dispute.findMany({
        where: { status: { in: ['OPEN', 'AI_RESOLVED'] } },
        include: { task: { include: { user: { select: { address: true, username: true } } } } },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.dispute.count({ where: { status: { in: ['OPEN', 'AI_RESOLVED'] } } }),
    ]);

    res.json({ disputes, total, page, limit });
  } catch (err) {
    console.error('List disputes error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /v1/admin/dispute/:id — Override AI dispute verdict
router.post('/dispute/:id', authMiddleware, adminCheck, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id as string);
    const { verdict, reasoning } = req.body;

    const dispute = await prisma.dispute.update({
      where: { id },
      data: {
        ai_verdict: JSON.stringify({ verdict, reasoning, overridden: true }),
        status: 'MANUAL_RESOLVED',
      },
    });

    res.json({ dispute });
  } catch (err) {
    console.error('Override dispute error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/admin/moderation — Classifier-flagged submissions queue
router.get('/moderation', authMiddleware, adminCheck, async (req: AuthRequest, res: Response) => {
  try {
    const flagged = await prisma.submission.findMany({
      where: { is_toxic_flag: true },
      include: {
        worker: { select: { address: true, username: true } },
        task: { select: { title: true, id: true } },
        option: { select: { label: true, image_url: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });

    res.json({ flagged, count: flagged.length });
  } catch (err) {
    console.error('Moderation queue error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /v1/admin/analytics — Platform-wide stats
router.get('/analytics', authMiddleware, adminCheck, async (req: AuthRequest, res: Response) => {
  try {
    const [totalUsers, totalWorkers, totalTasks, activeTasks, completedTasks, totalSubmissions, totalDisputes, totalPayouts] =
      await Promise.all([
        prisma.user.count(),
        prisma.worker.count(),
        prisma.task.count(),
        prisma.task.count({ where: { status: 'ACTIVE' } }),
        prisma.task.count({ where: { status: 'COMPLETED' } }),
        prisma.submission.count(),
        prisma.dispute.count(),
        prisma.workerPayout.count({ where: { status: 'COMPLETED' } }),
      ]);

    res.json({
      users: totalUsers,
      workers: totalWorkers,
      tasks: { total: totalTasks, active: activeTasks, completed: completedTasks },
      submissions: totalSubmissions,
      disputes: totalDisputes,
      payouts: totalPayouts,
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
