import argparse
import sys

import httpx
from langchain.chat_models import init_chat_model
from langchain_core.tracers.langchain import wait_for_all_tracers

from .config import Settings
from .gamewiki_api import GameWikiApi
from .graph import build_graph


def main() -> int:
    parser = argparse.ArgumentParser(description="查询 GameWiki 文档并获取带来源的回答。")
    commands = parser.add_subparsers(dest="command", required=True)

    ask = commands.add_parser("ask", help="向游戏知识库提问")
    ask.add_argument("question")
    args = parser.parse_args()
    question = args.question.strip()
    if not question:
        parser.error("问题不能为空。")

    try:
        settings = Settings.from_environment()
        model = init_chat_model(
            settings.model_name, model_provider="openai", timeout=30, max_retries=1,
        )
        with httpx.Client(base_url=settings.api_base_url, timeout=10, trust_env=False) as client:
            graph = build_graph(GameWikiApi(client), model)
            state = graph.invoke(
                {"question": question}, {"run_name": "gamewiki-ask", "tags": ["step-09"]},
            )
    except (ValueError, httpx.InvalidURL) as error:
        print(f"配置无效：{error}", file=sys.stderr)
        return 2
    finally:
        wait_for_all_tracers()

    result = state["result"]
    if result.status == "error":
        print(result.message, file=sys.stderr)
        return 1
    print(result.message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
