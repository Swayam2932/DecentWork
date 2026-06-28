# ml-service/training/utils.py
import json
import os
from sklearn.model_selection import train_test_split
from datasets import Dataset


def load_jsonl(path: str) -> list[dict]:
    with open(path) as f:
        return [json.loads(l) for l in f if l.strip()]


def save_jsonl(data: list[dict], path: str):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        for row in data:
            f.write(json.dumps(row) + "\n")


def make_splits(data, test=0.1, val=0.1):
    train, test_d = train_test_split(data, test_size=test, random_state=42)
    train, val_d = train_test_split(train, test_size=val / (1 - test), random_state=42)
    print(f"train={len(train)}, val={len(val_d)}, test={len(test_d)}")
    return train, val_d, test_d
