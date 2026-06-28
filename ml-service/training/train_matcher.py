# ml-service/training/train_matcher.py
from sentence_transformers import SentenceTransformer, InputExample, losses
from torch.utils.data import DataLoader
import asyncpg
import asyncio
import os
import random

BASE = "BAAI/bge-large-en-v1.5"
OUT = "../fine_tuned/worker_matcher_v1"


async def build_pairs() -> list[InputExample]:
    conn = await asyncpg.connect(os.environ["DATABASE_URL"])
    pos = await conn.fetch(
        """
        SELECT w.skills, t.title||' '||COALESCE(t.description,'') AS task_text
        FROM "Submission" s
        JOIN "Worker" w ON s.worker_id=w.id
        JOIN "Task"   t ON s.task_id=t.id
        WHERE t.status='COMPLETED' AND s.is_toxic_flag=false
        LIMIT 5000
    """
    )
    all_tasks = await conn.fetch('SELECT title,description FROM "Task" LIMIT 500')
    await conn.close()

    task_pool = [f"{r['title']} {r.get('description', '')}" for r in all_tasks]
    examples = []
    for row in pos:
        skill_text = " ".join(row["skills"]) if row["skills"] else ""
        if not skill_text:
            continue
        examples.append(
            InputExample(texts=[skill_text, row["task_text"]], label=1.0)
        )
        if task_pool:
            examples.append(
                InputExample(
                    texts=[skill_text, random.choice(task_pool)], label=0.0
                )
            )
    print(f"Training pairs: {len(examples)}")
    return examples


async def train():
    examples = await build_pairs()
    if len(examples) < 10:
        print("Not enough training data.")
        return

    model = SentenceTransformer(BASE)
    loader = DataLoader(examples, shuffle=True, batch_size=16)
    loss = losses.CosineSimilarityLoss(model)
    model.fit(
        train_objectives=[(loader, loss)],
        epochs=3,
        warmup_steps=100,
        output_path=OUT,
        show_progress_bar=True,
    )
    print(f"Fine-tuned matcher saved to {OUT}")


if __name__ == "__main__":
    asyncio.run(train())
