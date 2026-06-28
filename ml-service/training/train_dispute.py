# ml-service/training/train_dispute.py
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from trl import SFTTrainer, SFTConfig
from datasets import Dataset
import torch
import json
import asyncpg
import asyncio
import os

BASE = "mistralai/Mistral-7B-Instruct-v0.3"
OUT = "../fine_tuned/dispute_resolver_v1"

SYS = """Fair dispute resolver for DecentWork platform.
Output ONLY JSON: {"verdict":"for_worker"|"for_user"|"split",
                   "confidence":0.0-1.0,"reasoning":str}"""


def fmt(task: dict, reason: str, verdict: str) -> str:
    user = f"Task: {json.dumps(task)}\nDispute reason: {reason}\nResolve."
    return f"<s>[INST] {SYS}\n\n{user} [/INST] {verdict} </s>"


async def load_data() -> Dataset:
    conn = await asyncpg.connect(os.environ["DATABASE_URL"])
    rows = await conn.fetch(
        """
        SELECT d.reason, d.ai_verdict, t.title, t.description, t.amount
        FROM "Dispute" d JOIN "Task" t ON d.task_id=t.id
        WHERE d.status IN ('AI_RESOLVED','MANUAL_RESOLVED') AND d.ai_verdict IS NOT NULL
        LIMIT 2000
    """
    )
    await conn.close()

    data = [
        {
            "text": fmt(
                {
                    "title": r["title"],
                    "description": r["description"],
                    "amount": str(r["amount"]),
                },
                r["reason"],
                r["ai_verdict"],
            )
        }
        for r in rows
    ]
    print(f"Dispute training examples: {len(data)}")
    return Dataset.from_list(data) if data else Dataset.from_list([{"text": ""}])


async def train():
    dataset = await load_data()
    if len(dataset) < 10:
        print("Not enough dispute data for training. Need 200+ resolved disputes.")
        return

    bnb = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_use_double_quant=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    tokenizer = AutoTokenizer.from_pretrained(BASE)
    tokenizer.pad_token = tokenizer.eos_token
    model = AutoModelForCausalLM.from_pretrained(
        BASE, quantization_config=bnb, device_map="auto"
    )
    model = prepare_model_for_kbit_training(model)

    lora = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=dataset,
        dataset_text_field="text",
        peft_config=lora,
        args=SFTConfig(
            output_dir=OUT,
            num_train_epochs=3,
            per_device_train_batch_size=2,
            gradient_accumulation_steps=8,
            learning_rate=2e-4,
            warmup_ratio=0.1,
            lr_scheduler_type="cosine",
            max_seq_length=1024,
            bf16=torch.cuda.is_available(),
            logging_steps=25,
        ),
    )
    trainer.train()
    trainer.save_model(OUT)
    print(f"Dispute resolver saved to {OUT}")


if __name__ == "__main__":
    asyncio.run(train())
