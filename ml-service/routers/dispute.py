# ml-service/routers/dispute.py
from fastapi import APIRouter, Request
from pydantic import BaseModel
import json

router = APIRouter()

DISPUTE_SYS = """Fair dispute resolver for DecentWork platform.
Output ONLY JSON: {"verdict":"for_worker"|"for_user"|"split",
                   "confidence":0.0-1.0,"reasoning":str}"""


class DisputeReq(BaseModel):
    task: dict
    worker_reason: str


@router.post("/resolve")
async def resolve_dispute(req: DisputeReq, request: Request):
    model = request.app.state.models["text_gen"]
    user_msg = f"Task: {json.dumps(req.task)}\nDispute reason: {req.worker_reason}\nResolve."
    return model.generate_json(DISPUTE_SYS, user_msg)
