# DecentWork

**AI-Powered Decentralized Freelance Marketplace — HuggingFace + Solana**

DecentWork is a full-stack Web3 microtask platform where users create data-labeling, voting, and classification tasks funded with SOL, and workers earn crypto by completing them. Every step — from task drafting to content moderation to dispute resolution — is augmented by on-device HuggingFace AI models.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup & Installation](#setup--installation)
- [Running the Project](#running-the-project)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [ML Service](#ml-service)
- [Solana Integration](#solana-integration)
- [Background Jobs](#background-jobs)
- [Database Schema](#database-schema)
- [Development Notes](#development-notes)

---

## Features

### For Users (Task Creators)
- **AI-Assisted Task Drafting** — Describe what you need in plain English; Mistral-7B generates a structured task with title, description, type, tags, and suggested reward
- **Solana Escrow Payments** — Funds are locked in an on-chain escrow PDA until workers complete the task
- **S3 Image Uploads** — Upload task images via presigned URLs to AWS S3 with CloudFront CDN delivery
- **Real-time Task Dashboard** — Paginated view of all tasks with submission counts and status tracking
- **Task Cancellation** — Cancel active/pending tasks to reclaim escrowed funds

### For Workers
- **Smart Task Matching** — BGE-large embeddings match worker skill profiles to relevant tasks via pgvector cosine similarity
- **One-Click Submissions** — Vote on thumbnails, label images, classify text, or complete surveys
- **AI Toxicity Filtering** — BERT classifier auto-flags toxic submissions before they reach task creators
- **Instant SOL Payouts** — Request payout of earned balance directly to your Solana wallet
- **Dispute Resolution** — AI-powered dispute arbitration with Mistral-7B, with admin override capability
- **Profile & Skills** — Update your skill tags to get better task matches

### For Admins
- **Moderation Queue** — Review AI-flagged toxic submissions
- **Dispute Dashboard** — View AI verdicts and override with manual resolution
- **Platform Analytics** — Real-time stats: users, workers, tasks, submissions, payouts

### AI/ML Features
- **Task Generation** — Mistral-7B-Instruct generates structured task JSON from natural language briefs
- **Content Moderation** — BERT toxic-comment classifier with approve/flag/block actions
- **Image Scoring** — CLIP evaluates image relevance to task descriptions
- **Image Captioning** — BLIP generates captions for accessibility and search
- **NER Skill Tagging** — BERT NER extracts skill and entity tags from task descriptions
- **Worker-Task Matching** — BGE-large vector embeddings with pgvector for semantic similarity search
- **Dispute Resolution** — Mistral-7B analyzes task context and worker complaints to issue fair verdicts
- **Inference Logging** — Every ML call is logged with input/output for future fine-tuning
- **User Feedback Loop** — Thumbs up/down on AI outputs feeds back into training data
- **Groq API Fallback** — If local ML service is down, task generation, moderation, and NER fall back to Groq cloud API

---

## Architecture

```
┌─────────────────┐    ┌──────────────────┐
│  User Frontend  │    │  Worker Frontend  │
│  Next.js :3000  │    │  Next.js :3001    │
│  Phantom/Solflare│    │  Phantom/Solflare │
└────────┬────────┘    └────────┬──────────┘
         │                      │
         └──────────┬───────────┘
                    │ REST API
         ┌──────────▼──────────┐
         │   Backend (Express) │
         │   :8080             │
         │                     │
         │  ┌─── Routers ────┐ │
         │  │ /v1/user        │ │
         │  │ /v1/worker      │ │
         │  │ /v1/admin       │ │
         │  │ /v1/ai          │ │
         │  └─────────────────┘ │
         │                     │
         │  ┌─── Services ───┐ │
         │  │ ML Service     ←──────► ML Service (FastAPI :8001)
         │  │ S3 Service     ←──────► AWS S3 + CloudFront
         │  │ Solana Service ←──────► Solana Devnet RPC
         │  └─────────────────┘ │
         │                     │
         │  ┌─── Jobs ───────┐ │
         │  │ Moderation     ←──────► Redis (BullMQ)
         │  │ Payout         │ │
         │  └─────────────────┘ │
         └──────────┬──────────┘
                    │ Prisma ORM
         ┌──────────▼──────────┐
         │  PostgreSQL + pgvector │
         │  (Supabase / Docker)   │
         └────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 16, React 19, Tailwind CSS 4, TypeScript |
| **Wallet** | Solana Wallet Adapter (Phantom, Solflare) |
| **Backend** | Express 5, TypeScript, Node.js 20+ |
| **ORM** | Prisma 6 with PostgreSQL + pgvector |
| **Database** | PostgreSQL 16 with pgvector extension |
| **Cache/Queue** | Redis 7 + BullMQ (Upstash or Docker) |
| **ML Service** | FastAPI, PyTorch, HuggingFace Transformers |
| **AI Models** | Mistral-7B, BGE-large, CLIP, BLIP, BERT NER, BERT Toxic |
| **AI Fallback** | Groq API (Mixtral, Llama 3) |
| **Storage** | AWS S3 + CloudFront (local fallback in dev) |
| **Blockchain** | Solana (Devnet), Anchor Framework |
| **Monorepo** | pnpm Workspaces |

---

## Project Structure

```
DecentWork/
├── apps/
│   ├── user-frontend/            # Task creator dashboard (Next.js :3000)
│   │   ├── src/
│   │   │   ├── app/              # App router pages & layouts
│   │   │   ├── components/       # Appbar with wallet connect
│   │   │   └── utils/api.ts      # Axios client → backend /v1
│   │   └── package.json
│   └── worker-frontend/          # Worker hub (Next.js :3001)
│       ├── src/
│       │   ├── app/              # App router pages & layouts
│       │   ├── components/       # Appbar with wallet connect
│       │   └── utils/api.ts      # Axios client → backend /v1
│       └── package.json
├── backend/                      # Express API server (:8080)
│   ├── src/
│   │   ├── index.ts              # Server entry, middleware, routes
│   │   ├── db.ts                 # Prisma client singleton
│   │   ├── types.ts              # AuthRequest, JWTPayload
│   │   ├── middleware/auth.ts    # JWT verification middleware
│   │   ├── routers/
│   │   │   ├── user.ts           # Signin, task CRUD, presigned URLs, AI draft
│   │   │   ├── worker.ts         # Signin, next task, submit, payout, dispute
│   │   │   ├── admin.ts          # Disputes, moderation queue, analytics
│   │   │   └── ai.ts             # ML inference feedback loop
│   │   ├── services/
│   │   │   ├── ml.service.ts     # ML service client + Groq fallback
│   │   │   ├── s3.service.ts     # S3 presigned uploads (local fallback)
│   │   │   └── solana.service.ts # On-chain escrow (stubs for now)
│   │   └── jobs/
│   │       ├── moderation.job.ts # BullMQ: async toxicity screening
│   │       └── payout.job.ts     # BullMQ: async SOL disbursement
│   ├── prisma/schema.prisma      # Database schema
│   └── package.json
├── ml-service/                   # FastAPI ML microservice (:8001)
│   ├── main.py                   # App entry, model loading, router registration
│   ├── models/
│   │   ├── text_gen.py           # Mistral-7B text generation + streaming
│   │   ├── embeddings.py         # BGE-large-en-v1.5 embeddings
│   │   ├── vision.py             # CLIP scoring + BLIP captioning
│   │   ├── classifier.py         # BERT toxic comment classifier
│   │   └── ner.py                # BERT NER + keyword skill extraction
│   ├── routers/
│   │   ├── task.py               # POST /task/generate, /task/generate/stream
│   │   ├── match.py              # POST /match/workers (pgvector similarity)
│   │   ├── vision.py             # POST /vision/score, /score-batch, /caption
│   │   ├── moderate.py           # POST /moderate/text, /moderate/batch
│   │   ├── dispute.py            # POST /dispute/resolve
│   │   ├── embed.py              # POST /embed, /embed/batch
│   │   └── ner.py                # POST /ner/tags
│   ├── training/                 # Fine-tuning scripts
│   │   ├── train_classifier.py   # Fine-tune toxic comment model
│   │   ├── train_matcher.py      # Fine-tune worker-task matcher
│   │   ├── train_dispute.py      # Fine-tune dispute resolution
│   │   └── prepare_*_data.py     # Data preparation utilities
│   ├── download_models.py        # Pre-download all HF models
│   └── requirements.txt
├── packages/
│   ├── db/                       # Shared Prisma client package
│   │   ├── prisma/schema.prisma
│   │   ├── index.ts              # Re-exports PrismaClient
│   │   └── .env                  # Database URL for migrations
│   └── types/                    # Shared Zod schemas & TypeScript types
│       ├── index.ts              # Request/response schemas, enums
│       └── package.json
├── contracts/                    # Solana smart contracts (Anchor)
│   └── programs/escrow/          # Escrow program (in development)
├── .env                          # Global environment variables
├── docker-compose.yml            # PostgreSQL + Redis containers
├── pnpm-workspace.yaml           # Monorepo workspace config
├── tsconfig.json                 # Root TypeScript config
└── package.json                  # Root scripts & engine requirements
```

---

## Prerequisites

- **Node.js** ≥ 20.0.0
- **pnpm** ≥ 9.0.0
- **Python** ≥ 3.10 (for ML service)
- **Docker Desktop** (for local PostgreSQL + Redis)
- **Solana Wallet** (Phantom or Solflare browser extension)

---

## Setup & Installation

### 1. Clone & Install Dependencies

```bash
git clone <repo-url> DecentWork
cd DecentWork
pnpm install
```

### 2. Environment Variables

Copy `.env` and fill in your credentials (see [Environment Variables](#environment-variables)):

```bash
# .env is already present — update values as needed
```

### 3. Start Infrastructure

```bash
# Start PostgreSQL (pgvector) + Redis
pnpm docker:up
```

### 4. Setup Database

```bash
# Generate Prisma client
pnpm db:generate

# Apply schema to database
pnpm db:migrate

# (Optional) View data in browser
pnpm db:studio
```

### 5. Setup ML Service (Optional)

```bash
# Create and activate Python virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r ml-service/requirements.txt

# Pre-download HuggingFace models (~20 GB)
python ml-service/download_models.py
```

> **Note:** The ML service is optional. If it's not running, the backend automatically falls back to the Groq API for task generation, moderation, and NER tagging.

---

## Running the Project

### Start All Services

```bash
# Terminal 1 — Backend API
pnpm dev:backend          # → http://localhost:8080

# Terminal 2 — ML Service (optional)
pnpm dev:ml               # → http://localhost:8001

# Terminal 3 — User Frontend
pnpm dev:user             # → http://localhost:3000

# Terminal 4 — Worker Frontend
pnpm dev:worker           # → http://localhost:3001
```

### Health Checks

```bash
# Backend
curl http://localhost:8080/health

# ML Service
curl http://localhost:8001/health
```

### Docker Management

```bash
pnpm docker:up      # Start containers
pnpm docker:down    # Stop containers
```

---

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection (transaction pooler) | `postgresql://user:pass@host:6543/db?pgbouncer=true` |
| `DIRECT_URL` | PostgreSQL connection (session mode, for migrations) | `postgresql://user:pass@host:5432/db` |
| `REDIS_URL` | Redis connection (for BullMQ job queues) | `rediss://default:token@host:6379` |
| `JWT_SECRET` | Secret key for signing JWT tokens | Random 32+ character string |
| `NEXTAUTH_SECRET` | NextAuth secret for frontends | Random 32+ character string |
| `AWS_REGION` | AWS region for S3 | `eu-north-1` |
| `AWS_ACCESS_KEY_ID` | AWS access key | `AKIA...` |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key | `nHCP...` |
| `S3_BUCKET` | S3 bucket name for uploads | `decentwork-uploads` |
| `CLOUDFRONT_DOMAIN` | CloudFront distribution domain | `d32n...cloudfront.net` |
| `SOLANA_RPC_URL` | Solana RPC endpoint | `https://api.devnet.solana.com` |
| `ANCHOR_PROGRAM_ID` | Deployed escrow program ID | `Base58 public key` |
| `TREASURY_WALLET` | Platform fee treasury wallet | `Base58 public key` |
| `PLATFORM_FEE_BPS` | Platform fee in basis points (500 = 5%) | `500` |
| `ML_SERVICE_URL` | ML microservice URL | `http://localhost:8001` |
| `BACKEND_URL` | Backend API URL | `http://localhost:8080` |
| `NEXT_PUBLIC_BACKEND_URL` | Backend URL (exposed to frontend) | `http://localhost:8080` |
| `GROQ_API_KEY` | Groq API key (ML fallback) | `gsk_...` |

---

## API Reference

### Authentication
All authenticated endpoints require `Authorization: Bearer <JWT>` header.

### User Endpoints (`/v1/user`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/signin` | ❌ | Wallet address → JWT token |
| POST | `/task` | ✅ | Create a new task with options |
| GET | `/task` | ✅ | List user's tasks (paginated) |
| GET | `/task/:taskId` | ✅ | Get single task details |
| POST | `/task/:taskId/cancel` | ✅ | Cancel an active/pending task |
| GET | `/presignedUrl` | ✅ | Generate S3 upload URL |
| POST | `/ai/draft` | ✅ | AI-generate task from brief |

### Worker Endpoints (`/v1/worker`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/signin` | ❌ | Wallet address → JWT token |
| GET | `/nextTask` | ✅ | Get available tasks (not yet submitted, not full) |
| POST | `/submission` | ✅ | Submit vote/answer for a task |
| GET | `/balance` | ✅ | Check pending + total earned |
| POST | `/payout` | ✅ | Request SOL payout |
| PATCH | `/profile` | ✅ | Update username and skills |
| POST | `/dispute` | ✅ | File a dispute for a task |
| POST | `/ai/propose` | ✅ | Stream AI proposal writing |

### Admin Endpoints (`/v1/admin`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/disputes` | ✅ | List open/AI-resolved disputes |
| POST | `/dispute/:id` | ✅ | Override dispute verdict |
| GET | `/moderation` | ✅ | View flagged submissions |
| GET | `/analytics` | ✅ | Platform-wide statistics |

### AI Feedback (`/v1/ai`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/feedback` | ✅ | Submit feedback on AI output |

---

## ML Service

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Service health + loaded models |
| POST | `/task/generate` | Generate structured task JSON from brief |
| POST | `/task/generate/stream` | Stream task generation (SSE) |
| POST | `/match/workers` | Find workers by skill similarity (pgvector) |
| POST | `/match/update-worker-embedding` | Update worker's skill embedding |
| POST | `/vision/score` | Score image relevance (CLIP) |
| POST | `/vision/score-batch` | Batch image scoring |
| POST | `/vision/caption` | Generate image caption (BLIP) |
| POST | `/moderate/text` | Classify text toxicity |
| POST | `/moderate/batch` | Batch text moderation |
| POST | `/dispute/resolve` | AI dispute resolution |
| POST | `/embed` | Generate text embedding |
| POST | `/embed/batch` | Batch text embeddings |
| POST | `/ner/tags` | Extract skill tags from text |

### Models Loaded at Startup

| Model | Purpose | Size | Source |
|-------|---------|------|--------|
| Mistral-7B-Instruct-v0.3 | Task generation, disputes | ~14 GB | `mistralai/Mistral-7B-Instruct-v0.3` |
| BGE-large-en-v1.5 | Text embeddings (1024-dim) | ~1.3 GB | `BAAI/bge-large-en-v1.5` |
| CLIP ViT-B/32 | Image-text similarity | ~600 MB | `openai/clip-vit-base-patch32` |
| BLIP Base | Image captioning | ~900 MB | `Salesforce/blip-image-captioning-base` |
| Toxic Comment BERT | Content moderation | ~430 MB | `martin-ha/toxic-comment-model` |
| BERT NER | Named entity / skill extraction | ~430 MB | `dslim/bert-base-NER` |

### Training Pipeline

Fine-tuning scripts are in `ml-service/training/`:

```bash
source venv/bin/activate

# Prepare training data from inference logs
python ml-service/training/prepare_quality_data.py
python ml-service/training/prepare_matcher_data.py

# Fine-tune models
python ml-service/training/train_classifier.py
python ml-service/training/train_matcher.py
python ml-service/training/train_dispute.py
```

---

## Solana Integration

### Current Status
The Solana escrow smart contract is under development. The backend uses service stubs that simulate:
- **Transaction verification** — always returns `true`
- **Escrow verification** — returns mock escrow data
- **Escrow dispensing** — returns a stub transaction signature
- **Escrow reversal** — returns a stub revert signature

### Planned Architecture
- **Anchor Framework** program in `contracts/programs/escrow/`
- Escrow PDA per task, funded by task creator
- Automatic release to workers on submission approval
- Platform fee (configurable via `PLATFORM_FEE_BPS`, default 5%)
- Revert to creator on task cancellation

---

## Background Jobs

Two BullMQ job queues process work asynchronously via Redis:

### Moderation Queue
- **Trigger:** New submissions with text content
- **Action:** Runs ML toxicity classifier, flags toxic submissions
- **Concurrency:** 5 workers

### Payout Queue
- **Trigger:** Worker payout requests
- **Action:** Executes Solana escrow dispensing, updates balances
- **Concurrency:** 2 workers

> Both queues gracefully disable if Redis is unavailable — the app continues to work with synchronous inline processing.

---

## Database Schema

### Core Models
- **User** — Task creators (Solana wallet address, balances)
- **Worker** — Task completers (skills, reputation, pgvector embedding)
- **Task** — Microtasks with AI tags, escrow PDA, deadline
- **Option** — Task choices (images/labels for voting)
- **Submission** — Worker responses with toxicity flags
- **Dispute** — Worker complaints with AI verdict
- **WorkerPayout** — SOL disbursement records
- **Notification** — User notifications
- **MLInferenceLog** — AI call logs for fine-tuning feedback loop

### Key Features
- **pgvector** — `vector(1024)` columns for semantic similarity search
- **Composite unique** — `@@unique([worker_id, task_id])` prevents double submissions
- **Enum types** — `TaskStatus`, `TaskType`, `DisputeStatus`, `PayoutStatus`

---

## Development Notes

### Monorepo Structure
This project uses **pnpm workspaces** with three workspace groups:
- `packages/*` — Shared libraries (db, types)
- `apps/*` — Frontend applications
- `backend` — API server

### Code Style
- **TypeScript** for all Node.js code (strict mode)
- **Zod** for runtime schema validation (shared `packages/types`)
- **Prisma** for type-safe database access
- **Tailwind CSS 4** for styling (PostCSS integration)

### Useful Commands

```bash
pnpm dev:backend       # Start backend with hot reload
pnpm dev:ml            # Start ML service with hot reload
pnpm dev:user          # Start user frontend
pnpm dev:worker        # Start worker frontend
pnpm db:generate       # Regenerate Prisma client
pnpm db:migrate        # Run database migrations
pnpm db:studio         # Open Prisma Studio GUI
pnpm docker:up         # Start Docker containers
pnpm docker:down       # Stop Docker containers
pnpm lint              # Run ESLint
pnpm format            # Run Prettier
pnpm clean             # Remove all build artifacts
```

---

## License

Private — All rights reserved.
