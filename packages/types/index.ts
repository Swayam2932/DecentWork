import { z } from 'zod';

// ─── Enums ────────────────────────────────────────────────────────

export const TaskStatus = z.enum(['PENDING', 'ACTIVE', 'COMPLETED', 'DISPUTED', 'CANCELLED']);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const TaskType = z.enum(['IMAGE_LABEL', 'THUMBNAIL_VOTE', 'TEXT_CLASSIFY', 'SURVEY', 'CUSTOM']);
export type TaskType = z.infer<typeof TaskType>;

export const DisputeStatus = z.enum(['OPEN', 'AI_RESOLVED', 'MANUAL_RESOLVED', 'CLOSED']);
export type DisputeStatus = z.infer<typeof DisputeStatus>;

export const PayoutStatus = z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']);
export type PayoutStatus = z.infer<typeof PayoutStatus>;

// ─── Request Schemas ──────────────────────────────────────────────

export const SigninSchema = z.object({
  address: z.string().min(32).max(44),
  signature: z.string(),
  message: z.string().optional(),
});
export type SigninRequest = z.infer<typeof SigninSchema>;

export const CreateTaskSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().optional(),
  type: TaskType.default('THUMBNAIL_VOTE'),
  options: z.array(z.object({
    image_url: z.string().url(),
    s3_key: z.string(),
    label: z.string().optional(),
  })).min(1).max(20),
  amount: z.number().positive(),
  per_submission: z.number().positive(),
  max_submissions: z.number().int().positive().default(100),
  signature: z.string(),
  escrow_pda: z.string().optional(),
  deadline: z.string().datetime().optional(),
});
export type CreateTaskRequest = z.infer<typeof CreateTaskSchema>;

export const SubmissionSchema = z.object({
  task_id: z.number().int().positive(),
  option_id: z.number().int().positive(),
});
export type SubmissionRequest = z.infer<typeof SubmissionSchema>;

export const TaskDraftSchema = z.object({
  brief: z.string().min(10).max(2000),
});
export type TaskDraftRequest = z.infer<typeof TaskDraftSchema>;

export const DisputeCreateSchema = z.object({
  task_id: z.number().int().positive(),
  reason: z.string().min(10).max(2000),
});
export type DisputeCreateRequest = z.infer<typeof DisputeCreateSchema>;

export const AIFeedbackSchema = z.object({
  log_id: z.number().int().positive(),
  feedback: z.enum(['helpful', 'not_helpful', 'correct', 'incorrect']),
});
export type AIFeedbackRequest = z.infer<typeof AIFeedbackSchema>;

export const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type PaginationRequest = z.infer<typeof PaginationSchema>;

// ─── Response Types ───────────────────────────────────────────────

export interface TaskDraftResponse {
  title: string;
  description: string;
  type: string;
  tags: string[];
  suggested_sol_reward: number;
  max_submissions: number;
}

export interface ModerationResponse {
  is_toxic: boolean;
  confidence: number;
  action: 'approve' | 'flag' | 'block';
}

export interface MatchedWorker {
  id: number;
  username: string | null;
  skills: string[];
  similarity: number;
}

export interface DisputeVerdictResponse {
  verdict: 'for_worker' | 'for_user' | 'split';
  confidence: number;
  reasoning: string;
}

export interface ImageScoreResponse {
  url: string;
  relevance_score: number;
  is_relevant: boolean;
  quality: 'good' | 'okay' | 'poor';
}

export interface SkillTagsResponse {
  skills: string[];
  entities: string[];
  all_tags: string[];
}

export interface EmbeddingResponse {
  embedding: number[];
}

// ─── JWT Payload ──────────────────────────────────────────────────

export interface JWTPayload {
  id: number;
  address: string;
  role: 'user' | 'worker';
}
