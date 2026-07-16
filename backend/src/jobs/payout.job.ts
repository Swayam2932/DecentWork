import { Queue, Worker as BullWorker } from 'bullmq';
import { solanaService } from '../services/solana.service.js';
import prisma from '../db.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let payoutQueue: Queue | null = null;

export function setupPayoutQueue() {
  try {
    const IORedis = require('ioredis');
    const redisConnection = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 200, 2000)),
    });

    redisConnection.on('error', (err: Error) => {
      console.warn('[Redis] Payout connection error:', err.message);
    });

    payoutQueue = new Queue('payout', { connection: redisConnection });

    const worker = new BullWorker(
      'payout',
      async (job) => {
        const { payoutId, workerId, workerAddress, amount } = job.data;
        console.log(`[Payout Job] Processing payout ${payoutId} for worker ${workerId}`);

        try {
          const tx = await solanaService.dispenseEscrow('escrow-pda', workerAddress, 500);

          await prisma.$transaction([
            prisma.workerPayout.update({
              where: { id: payoutId },
              data: { status: 'COMPLETED', signature: tx.signature },
            }),
            prisma.worker.update({
              where: { id: workerId },
              data: {
                pending_amount: { decrement: amount },
                total_earned: { increment: amount },
              },
            }),
          ]);

          console.log(`[Payout Job] Completed: ${tx.signature}`);
          return tx;
        } catch (err) {
          await prisma.workerPayout.update({
            where: { id: payoutId },
            data: { status: 'FAILED' },
          });
          console.error(`[Payout Job] Failed for payout ${payoutId}:`, err);
          throw err;
        }
      },
      { connection: redisConnection, concurrency: 2 },
    );

    worker.on('completed', (job) => {
      console.log(`[Payout Job] Completed: ${job.id}`);
    });

    worker.on('failed', (job, err) => {
      console.error(`[Payout Job] Failed: ${job?.id}`, err.message);
    });

    console.log('✅ Payout queue initialized');
  } catch (err) {
    console.warn('⚠️  Redis not available — payout queue disabled:', (err as Error).message);
  }
}

export async function addPayoutJob(
  payoutId: number,
  workerId: number,
  workerAddress: string,
  amount: number,
) {
  if (payoutQueue) {
    await payoutQueue.add('payout', { payoutId, workerId, workerAddress, amount });
  }
}
