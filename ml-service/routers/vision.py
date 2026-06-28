# ml-service/routers/vision.py
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class ScoreReq(BaseModel):
    image_url: str
    task_description: str


class ScoreBatchReq(BaseModel):
    image_urls: list[str]
    task_description: str


class CaptionReq(BaseModel):
    image_url: str


@router.post("/score")
async def score_image(req: ScoreReq, request: Request):
    model = request.app.state.models["vision"]
    return model.score_relevance(req.image_url, req.task_description)


@router.post("/score-batch")
async def score_batch(req: ScoreBatchReq, request: Request):
    model = request.app.state.models["vision"]
    return model.score_batch(req.image_urls, req.task_description)


@router.post("/caption")
async def caption_image(req: CaptionReq, request: Request):
    model = request.app.state.models["vision"]
    return {"caption": model.caption(req.image_url)}
