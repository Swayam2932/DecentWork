# ml-service/models/vision.py
from transformers import (
    CLIPModel, CLIPProcessor,
    BlipForConditionalGeneration, BlipProcessor,
)
from PIL import Image
import torch
import requests
from io import BytesIO


class VisionModel:
    CLIP_ID = "openai/clip-vit-base-patch32"  # ~600 MB
    BLIP_ID = "Salesforce/blip-image-captioning-base"  # ~900 MB

    def __init__(self):
        dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.clip = CLIPModel.from_pretrained(self.CLIP_ID).to(dev)
        self.clipP = CLIPProcessor.from_pretrained(self.CLIP_ID)
        self.blip = BlipForConditionalGeneration.from_pretrained(self.BLIP_ID).to(dev)
        self.blipP = BlipProcessor.from_pretrained(self.BLIP_ID)
        self.dev = dev

    def _img(self, url: str) -> Image.Image:
        r = requests.get(url, timeout=10)
        return Image.open(BytesIO(r.content)).convert("RGB")

    def score_relevance(self, image_url: str, task_description: str) -> dict:
        """CLIP: how well does this image match the task description?"""
        img = self._img(image_url)
        texts = [task_description, "blurry irrelevant low quality image"]
        inputs = self.clipP(
            text=texts, images=img, return_tensors="pt", padding=True
        ).to(self.dev)
        with torch.no_grad():
            probs = self.clip(**inputs).logits_per_image.softmax(dim=1)
        score = float(probs[0][0].cpu())
        return {
            "relevance_score": round(score, 3),
            "is_relevant": score > 0.55,
            "quality": "good" if score > 0.7 else ("okay" if score > 0.45 else "poor"),
        }

    def score_batch(self, urls: list[str], task_desc: str) -> list[dict]:
        """Score multiple images in one CLIP forward pass."""
        images = [self._img(u) for u in urls]
        inputs = self.clipP(
            text=[task_desc] * len(images),
            images=images,
            return_tensors="pt",
            padding=True,
        ).to(self.dev)
        with torch.no_grad():
            scores = (
                self.clip(**inputs).logits_per_image.diagonal().softmax(dim=0)
            )
        return [
            {"url": u, "score": round(float(s), 3), "is_relevant": float(s) > 0.55}
            for u, s in zip(urls, scores)
        ]

    def caption(self, image_url: str) -> str:
        """BLIP: auto-generate image caption for accessibility + search."""
        img = self._img(image_url)
        inputs = self.blipP(img, return_tensors="pt").to(self.dev)
        with torch.no_grad():
            out = self.blip.generate(**inputs, max_new_tokens=50)
        return self.blipP.decode(out[0], skip_special_tokens=True)
