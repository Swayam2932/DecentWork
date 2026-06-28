# ml-service/models/classifier.py
from transformers import pipeline
import torch


class ClassifierModel:
    MODEL_ID = "martin-ha/toxic-comment-model"  # ~430 MB

    def __init__(self):
        device = 0 if torch.cuda.is_available() else -1
        self.pipe = pipeline(
            "text-classification",
            model=self.MODEL_ID,
            device=device,
            truncation=True,
            max_length=512,
        )

    def moderate(self, text: str) -> dict:
        result = self.pipe(text)[0]
        is_toxic = result["label"] == "toxic" and result["score"] > 0.75
        action = (
            "block"
            if is_toxic and result["score"] > 0.92
            else ("flag" if is_toxic else "approve")
        )
        return {
            "is_toxic": is_toxic,
            "confidence": round(result["score"], 3),
            "action": action,
        }

    def moderate_batch(self, texts: list[str]) -> list[dict]:
        results = self.pipe(texts, batch_size=32, truncation=True)
        return [
            {
                "is_toxic": r["label"] == "toxic" and r["score"] > 0.75,
                "confidence": round(r["score"], 3),
                "action": (
                    "flag"
                    if r["label"] == "toxic" and r["score"] > 0.75
                    else "approve"
                ),
            }
            for r in results
        ]

    def load_fine_tuned(self, model_path: str):
        """Hot-swap base model for fine-tuned version after training run."""
        device = 0 if torch.cuda.is_available() else -1
        self.pipe = pipeline(
            "text-classification", model=model_path, device=device, truncation=True
        )
        print(f"Fine-tuned classifier loaded from {model_path}")
