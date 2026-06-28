# ml-service/routers/embed.py
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class EmbedReq(BaseModel):
    text: str


class EmbedBatchReq(BaseModel):
    texts: list[str]


@router.post("/")
async def embed_text(req: EmbedReq, request: Request):
    model = request.app.state.models["embeddings"]
    return {"embedding": model.embed(req.text)}


@router.post("/batch")
async def embed_batch(req: EmbedBatchReq, request: Request):
    model = request.app.state.models["embeddings"]
    embeddings = model.embed_batch(req.texts)
    return {"embeddings": embeddings}
