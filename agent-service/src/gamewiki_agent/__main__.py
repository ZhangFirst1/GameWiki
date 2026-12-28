import argparse
import sys

import httpx
from langchain_core.tracers.langchain import wait_for_all_tracers

from .config import Settings
from .service import question_service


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
        with question_service(settings, tag="step-09") as ask_question:
            result = ask_question(question)
    except (ValueError, httpx.InvalidURL) as error:
        print(f"配置无效：{error}", file=sys.stderr)
        return 2
    finally:
        wait_for_all_tracers()

    if result.status == "error":
        print(result.message, file=sys.stderr)
        return 1
    print(result.message)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
