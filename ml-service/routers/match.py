# ml-service/routers/match.py
from fastapi import APIRouter, Request
from pydantic import BaseModel
import asyncpg
import os

router = APIRouter()


class MatchReq(BaseModel):
    task_description: str
    limit: int = 20


@router.post("/workers")
async def match_workers(req: MatchReq, request: Request):
    model = request.app.state.models["embeddings"]
    task_vec = model.embed(req.task_description)
    vec_str = f"[{','.join(map(str, task_vec))}]"

    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        return {"error": "DATABASE_URL not set", "workers": []}

    conn = await asyncpg.connect(db_url)
    try:
        rows = await conn.fetch(
            f"""
            SELECT id, username, skills,
                   1 - (skill_embedding <=> '{vec_str}'::vector) AS similarity
            FROM "Worker"
            WHERE skill_embedding IS NOT NULL
            ORDER BY skill_embedding <=> '{vec_str}'::vector
            LIMIT $1
        """,
            req.limit,
        )
        return [dict(r) for r in rows]
    finally:
        await conn.close()


class UpdateWorkerReq(BaseModel):
    worker_id: int
    skills: list[str]


@router.post("/update-worker-embedding")
async def update_worker_emb(req: UpdateWorkerReq, request: Request):
    model = request.app.state.models["embeddings"]
    vec = model.embed(" ".join(req.skills))
    vec_str = f"[{','.join(map(str, vec))}]"

    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        return {"error": "DATABASE_URL not set"}

    conn = await asyncpg.connect(db_url)
    try:
        await conn.execute(
            'UPDATE "Worker" SET skill_embedding=$1::vector WHERE id=$2',
            vec_str,
            req.worker_id,
        )
        return {"updated": True}
    finally:
        await conn.close()
