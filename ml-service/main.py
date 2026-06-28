# ml-service/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from models.text_gen import TextGenModel
from models.embeddings import EmbeddingModel
from models.vision import VisionModel
from models.classifier import ClassifierModel
from models.ner import NERModel
from routers import task, match, vision, moderate, dispute, embed, ner

models = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading HuggingFace models (one-time startup)...")
    models["text_gen"] = TextGenModel()  # Mistral-7B
    models["embeddings"] = EmbeddingModel()  # BGE-large
    models["vision"] = VisionModel()  # CLIP + BLIP
    models["classifier"] = ClassifierModel()  # BERT toxic
    models["ner"] = NERModel()  # BERT NER
    print("All models loaded. Service ready.")
    yield


app = FastAPI(title="DecentWork ML Service", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.state.models = models

app.include_router(task.router, prefix="/task", tags=["Task Generation"])
app.include_router(match.router, prefix="/match", tags=["Worker Matching"])
app.include_router(vision.router, prefix="/vision", tags=["Vision / CLIP"])
app.include_router(moderate.router, prefix="/moderate", tags=["Moderation"])
app.include_router(dispute.router, prefix="/dispute", tags=["Dispute Resolution"])
app.include_router(embed.router, prefix="/embed", tags=["Embeddings"])
app.include_router(ner.router, prefix="/ner", tags=["NER / Skill Tags"])


@app.get("/health")
def health():
    return {"status": "ok", "models_loaded": list(models.keys())}
