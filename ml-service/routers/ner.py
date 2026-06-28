# ml-service/routers/ner.py
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class NERReq(BaseModel):
    text: str


@router.post("/tags")
async def extract_tags(req: NERReq, request: Request):
    model = request.app.state.models["ner"]
    return model.extract_skill_tags(req.text)
