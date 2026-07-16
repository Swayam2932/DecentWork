import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import userRouter from './routers/user.js';
import workerRouter from './routers/worker.js';
import adminRouter from './routers/admin.js';
import aiRouter from './routers/ai.js';
import { setupModerationQueue } from './jobs/moderation.job.js';
import { setupPayoutQueue } from './jobs/payout.job.js';

const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files in development
app.use('/uploads', express.static('uploads'));

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'decentwork-backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// API Routes
app.use('/v1/user', userRouter);
app.use('/v1/worker', workerRouter);
app.use('/v1/admin', adminRouter);
app.use('/v1/ai', aiRouter);

// Error handling middleware
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
const PORT = parseInt(process.env.PORT || '8080');

httpServer.listen(PORT, () => {
  console.log(`\n🚀 DecentWork Backend running on http://localhost:${PORT}`);
  console.log(`📋 Health: http://localhost:${PORT}/health`);
  console.log(`🔗 API Base: http://localhost:${PORT}/v1`);
  console.log(`\nRoutes:`);
  console.log(`  POST /v1/user/signin`);
  console.log(`  POST /v1/user/task`);
  console.log(`  GET  /v1/user/task`);
  console.log(`  GET  /v1/user/presignedUrl`);
  console.log(`  POST /v1/user/ai/draft`);
  console.log(`  POST /v1/worker/signin`);
  console.log(`  GET  /v1/worker/nextTask`);
  console.log(`  POST /v1/worker/submission`);
  console.log(`  GET  /v1/worker/balance`);
  console.log(`  POST /v1/worker/payout`);
  console.log(`  POST /v1/worker/ai/propose`);
  console.log(`  GET  /v1/admin/disputes`);
  console.log(`  POST /v1/admin/dispute/:id`);
  console.log(`  GET  /v1/admin/moderation`);
  console.log(`  GET  /v1/admin/analytics`);
  console.log(`  POST /v1/ai/feedback\n`);

  // Initialize background job queues (graceful if Redis unavailable)
  setupModerationQueue();
  setupPayoutQueue();
});

export default app;
