# ml-service/training/prepare_matcher_data.py
"""
Prepare worker-task matching pairs from the database.
Positive pairs: workers who completed a task
Negative pairs: random unrelated tasks
"""
import asyncpg
import asyncio
import os
import json
from utils import save_jsonl, make_splits

QUERY = """
    SELECT w.skills, t.title||' '||COALESCE(t.description,'') AS task_text
    FROM "Submission" s
    JOIN "Worker" w ON s.worker_id=w.id
    JOIN "Task"   t ON s.task_id=t.id
    WHERE t.status='COMPLETED' AND s.is_toxic_flag=false
    LIMIT 5000
"""


async def prepare():
    conn = await asyncpg.connect(os.environ["DATABASE_URL"])
    rows = await conn.fetch(QUERY)
    all_tasks = await conn.fetch('SELECT title, description FROM "Task" LIMIT 500')
    await conn.close()

    import random

    task_pool = [f"{r['title']} {r.get('description', '')}" for r in all_tasks]

    data = []
    for row in rows:
        skill_text = " ".join(row["skills"]) if row["skills"] else ""
        if not skill_text:
            continue
        # Positive pair
        data.append(
            {"text_a": skill_text, "text_b": row["task_text"], "label": 1.0}
        )
        # Hard negative — random unrelated task
        if task_pool:
            data.append(
                {
                    "text_a": skill_text,
                    "text_b": random.choice(task_pool),
                    "label": 0.0,
                }
            )

    print(f"Total pairs: {len(data)}")
    if len(data) < 10:
        print("Not enough data. Need at least 1000 worker submissions.")
        return

    train, val, test = make_splits(data)
    save_jsonl(train, "data/matcher/train.jsonl")
    save_jsonl(val, "data/matcher/val.jsonl")
    save_jsonl(test, "data/matcher/test.jsonl")


if __name__ == "__main__":
    asyncio.run(prepare())
