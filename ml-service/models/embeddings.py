# ml-service/models/embeddings.py
from sentence_transformers import SentenceTransformer
import numpy as np
import torch


class EmbeddingModel:
    MODEL_ID = "BAAI/bge-large-en-v1.5"  # 1024-dim, very accurate, ~1.3 GB
    # Lighter alt: "sentence-transformers/all-MiniLM-L6-v2" (384-dim, 80 MB)

    def __init__(self):
        device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = SentenceTransformer(self.MODEL_ID, device=device)

    def embed(self, text: str) -> list[float]:
        return self.model.encode(text, normalize_embeddings=True).tolist()

    def embed_batch(self, texts: list[str]) -> list[list[float]]:
        return self.model.encode(
            texts, normalize_embeddings=True, batch_size=32
        ).tolist()

    def cosine_sim(self, a: list[float], b: list[float]) -> float:
        return float(
            np.dot(np.array(a), np.array(b))
        )  # pre-normalised → dot = cosine
