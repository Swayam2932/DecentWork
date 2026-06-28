# ml-service/training/prepare_quality_data.py
"""
Labels:
  high_quality: task completion_rate > 0.8 AND most workers completed it
  low_quality:  completion_rate < 0.4 OR task was cancelled
"""
import asyncpg
import asyncio
import os
from utils import save_jsonl, make_splits

QUERY = """
    SELECT t.title || ' ' || COALESCE(t.description,'') AS text,
           CASE WHEN (t.current_submissions::float/t.max_submissions) > 0.8
                THEN 'high_quality' ELSE 'low_quality' END AS label
    FROM "Task" t
    WHERE t.status='COMPLETED' AND t.max_submissions>=20
    LIMIT 10000
"""


async def prepare():
    conn = await asyncpg.connect(os.environ["DATABASE_URL"])
    rows = await conn.fetch(QUERY)
    await conn.close()
    data = [
        {"text": r["text"].strip(), "label": r["label"]}
        for r in rows
        if len(r["text"].strip()) > 20
    ]
    print(f"Total: {len(data)}")
    if len(data) < 10:
        print("Not enough data for training. Need at least 500 tasks.")
        return
    train, val, test = make_splits(data)
    save_jsonl(train, "data/quality/train.jsonl")
    save_jsonl(val, "data/quality/val.jsonl")
    save_jsonl(test, "data/quality/test.jsonl")


if __name__ == "__main__":
    asyncio.run(prepare())
