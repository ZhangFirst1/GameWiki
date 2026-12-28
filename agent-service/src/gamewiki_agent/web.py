from collections.abc import Callable
from contextlib import AbstractContextManager, asynccontextmanager
from typing import Annotated, Literal

from fastapi import FastAPI, Request, Response
from pydantic import BaseModel, StringConstraints

from .config import Settings
from .schemas import Answer
from .service import Ask, question_service


class ChatRequest(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class ChatResponse(BaseModel):
    status: Literal["answered", "clarification", "insufficient", "error"]
    message: str | None = None
    answer: Answer | None = None


def local_question_service() -> AbstractContextManager[Ask]:
    return question_service(Settings.from_environment(), tag="web-chat")


def create_app(service: Callable[[], AbstractContextManager[Ask]] = local_question_service) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # 服务启动时初始化一次客户端和图，退出时释放连接。
        with service() as ask:
            app.state.ask = ask
            yield

    app = FastAPI(title="GameWiki Agent", lifespan=lifespan)

    @app.post("/api/chat", response_model=ChatResponse, responses={502: {"model": ChatResponse}})
    def chat(body: ChatRequest, request: Request, response: Response) -> ChatResponse:
        # 普通 def 由 FastAPI 放在线程池运行，不在 ASGI 事件循环中同步等待模型。
        result = request.app.state.ask(body.question)
        if result.status == "answered":
            return ChatResponse(status="answered", answer=result.answer)
        if result.status == "error":
            response.status_code = 502
        return ChatResponse(status=result.status, message=result.message)

    return app


app = create_app()
