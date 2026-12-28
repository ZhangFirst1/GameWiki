from collections.abc import Callable, Iterator
from contextlib import contextmanager

import httpx
from langchain.chat_models import init_chat_model
from langchain_openai import ChatOpenAI

from .config import Settings
from .gamewiki_api import GameWikiApi
from .graph import build_graph
from .schemas import Result

Ask = Callable[[str], Result]


def create_model(settings: Settings):
    if settings.model_provider == "deepseek":
        return ChatOpenAI(
            model=settings.model_name,
            api_key=settings.model_api_key,
            base_url="https://api.deepseek.com",
            use_responses_api=False,
            # LangChain 会指定具名的输出工具。DeepSeek 不允许在思考模式下强制指定工具。
            extra_body={"thinking": {"type": "disabled"}},
            disabled_params={"parallel_tool_calls": None},
            timeout=30,
            max_retries=1,
        )
    return init_chat_model(
        settings.model_name, model_provider="openai", api_key=settings.model_api_key,
        timeout=30, max_retries=1,
    )


@contextmanager
def question_service(settings: Settings, *, tag: str) -> Iterator[Ask]:
    model = create_model(settings)
    with httpx.Client(base_url=settings.api_base_url, timeout=10, trust_env=False) as client:
        graph = build_graph(
            GameWikiApi(client), model, use_tool_output=settings.model_provider == "deepseek",
        )

        def ask(question: str) -> Result:
            # 每个请求都是一轮新状态，不把上一次提问传给模型。
            state = graph.invoke(
                {"question": question}, {"run_name": "gamewiki-ask", "tags": [tag]},
            )
            return state["result"]

        yield ask
