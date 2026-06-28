# ml-service/routers/task.py
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

router = APIRouter()

TASK_SYS = """Task creation assistant for a decentralised freelance platform.
Output ONLY valid JSON:
{"title":str,"description":str,"type":"IMAGE_LABEL|THUMBNAIL_VOTE|TEXT_CLASSIFY|SURVEY|CUSTOM",
 "tags":[str],"suggested_sol_reward":float,"max_submissions":int}"""


class BriefReq(BaseModel):
    brief: str


@router.post("/generate")
async def generate(req: BriefReq, request: Request):
    model = request.app.state.models["text_gen"]
    return model.generate_json(TASK_SYS, f"Create a task from: {req.brief}")


@router.post("/generate/stream")
async def generate_stream(req: BriefReq, request: Request):
    model = request.app.state.models["text_gen"]

    def events():
        for token in model.stream_generate(TASK_SYS, req.brief):
            yield f"data: {token}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")
