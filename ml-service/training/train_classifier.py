# ml-service/training/train_classifier.py
from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    TrainingArguments,
    Trainer,
    DataCollatorWithPadding,
)
from peft import LoraConfig, get_peft_model, TaskType
from datasets import Dataset
import evaluate
import numpy as np
from utils import load_jsonl

BASE = "distilbert-base-uncased"
OUT = "../fine_tuned/task_quality_v1"
L2ID = {"high_quality": 1, "low_quality": 0}
ID2L = {v: k for k, v in L2ID.items()}


def tokenize(batch, tok):
    return tok(batch["text"], truncation=True, max_length=256, padding=False)


def compute_metrics(ep):
    m = evaluate.load("f1")
    preds = np.argmax(ep.predictions, axis=-1)
    return m.compute(predictions=preds, references=ep.label_ids, average="binary")


def train():
    tok = AutoTokenizer.from_pretrained(BASE)
    model = AutoModelForSequenceClassification.from_pretrained(
        BASE, num_labels=2, id2label=ID2L, label2id=L2ID
    )

    # LoRA — only 0.44% of params are trained
    model = get_peft_model(
        model,
        LoraConfig(
            task_type=TaskType.SEQ_CLS,
            r=8,
            lora_alpha=16,
            lora_dropout=0.1,
            target_modules=["q_lin", "k_lin", "v_lin"],
        ),
    )
    model.print_trainable_parameters()

    def ds(path):
        rows = load_jsonl(path)
        d = Dataset.from_list(
            [{"text": r["text"], "label": L2ID[r["label"]]} for r in rows]
        )
        return d.map(lambda b: tokenize(b, tok), batched=True)

    trainer = Trainer(
        model=model,
        args=TrainingArguments(
            output_dir=OUT,
            num_train_epochs=5,
            per_device_train_batch_size=32,
            per_device_eval_batch_size=64,
            learning_rate=2e-4,
            warmup_ratio=0.1,
            weight_decay=0.01,
            evaluation_strategy="epoch",
            save_strategy="best",
            load_best_model_at_end=True,
            metric_for_best_model="f1",
            logging_steps=50,
        ),
        train_dataset=ds("data/quality/train.jsonl"),
        eval_dataset=ds("data/quality/val.jsonl"),
        compute_metrics=compute_metrics,
        data_collator=DataCollatorWithPadding(tok),
    )
    trainer.train()
    trainer.save_model(OUT)
    tok.save_pretrained(OUT)
    print(f"Saved to {OUT}")


if __name__ == "__main__":
    train()
