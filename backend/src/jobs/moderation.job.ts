import { Queue, Worker as BullWorker } from 'bullmq';
import { mlService } from '../services/ml.service.js';
import prisma from '../db.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let moderationQueue: Queue | null = null;

export function setupModerationQueue() {
  try {
    const IORedis = require('ioredis');
    const redisConnection = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 200, 2000)),
    });

    redisConnection.on('error', (err: Error) => {
      console.warn('[Redis] Moderation connection error:', err.message);
    });

    moderationQueue = new Queue('moderation', { connection: redisConnection });

    const worker = new BullWorker(
      'moderation',
      async (job) => {
        const { submissionId, text } = job.data;
        console.log(`[Moderation Job] Processing submission ${submissionId}`);

        try {
          const result = await mlService.moderateText(text);

          if (result.is_toxic) {
            await prisma.submission.update({
              where: { id: submissionId },
              data: { is_toxic_flag: true },
            });
            console.log(`[Moderation Job] Submission ${submissionId} flagged as toxic`);
          }

          return result;
        } catch (err) {
          console.error(`[Moderation Job] Failed for submission ${submissionId}:`, err);
          throw err;
        }
      },
      { connection: redisConnection, concurrency: 5 },
    );

    worker.on('completed', (job) => {
      console.log(`[Moderation Job] Completed: ${job.id}`);
    });

    worker.on('failed', (job, err) => {
      console.error(`[Moderation Job] Failed: ${job?.id}`, err.message);
    });

    console.log('✅ Moderation queue initialized');
  } catch (err) {
    console.warn('⚠️  Redis not available — moderation queue disabled:', (err as Error).message);
  }
}

export async function addModerationJob(submissionId: number, text: string) {
  if (moderationQueue) {
    await moderationQueue.add('moderate', { submissionId, text });
  }
}
