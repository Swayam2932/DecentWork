# ml-service/models/ner.py
from transformers import pipeline
import torch


class NERModel:
    MODEL_ID = "dslim/bert-base-NER"  # ~430 MB

    SKILL_MAP = {
        "image_labeling": ["label", "annotate", "mark", "bounding box", "segment"],
        "thumbnail_design": ["thumbnail", "youtube", "click", "title", "cover"],
        "transcription": ["transcribe", "audio", "speech", "video", "subtitle"],
        "data_entry": ["enter", "form", "spreadsheet", "csv", "database"],
        "survey": ["survey", "opinion", "rate", "review", "feedback"],
        "text_writing": ["write", "describe", "summarise", "article", "blog"],
        "classification": ["classify", "categorise", "sort", "group", "identify"],
        "sentiment": ["positive", "negative", "sentiment", "emotion"],
    }

    def __init__(self):
        device = 0 if torch.cuda.is_available() else -1
        self.ner = pipeline(
            "ner",
            model=self.MODEL_ID,
            aggregation_strategy="simple",
            device=device,
        )

    def extract_skill_tags(self, text: str) -> dict:
        text_l = text.lower()
        skills = [
            skill
            for skill, kws in self.SKILL_MAP.items()
            if any(kw in text_l for kw in kws)
        ]
        entities = [
            e["word"]
            for e in self.ner(text)
            if e["entity_group"] in ("ORG", "MISC") and e["score"] > 0.8
        ]
        return {
            "skills": list(set(skills))[:6],
            "entities": entities[:4],
            "all_tags": list(set(skills + [e.lower() for e in entities])),
        }
