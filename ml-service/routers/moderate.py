# ml-service/routers/moderate.py
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class TextReq(BaseModel):
    text: str


class BatchReq(BaseModel):
    texts: list[str]


@router.post("/text")
async def moderate_text(req: TextReq, request: Request):
    model = request.app.state.models["classifier"]
    return model.moderate(req.text)


@router.post("/batch")
async def moderate_batch(req: BatchReq, request: Request):
    model = request.app.state.models["classifier"]
    return model.moderate_batch(req.texts)
