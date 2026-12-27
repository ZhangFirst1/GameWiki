import json
import re
from importlib.resources import files

from langchain_core.exceptions import OutputParserException
from langgraph.graph import END, START, StateGraph
from openai import OpenAIError
from pydantic import ValidationError

from .gamewiki_api import GameWikiApi, GameWikiApiError
from .schemas import (
    DocumentSelection,
    DraftAnswer,
    GameSelection,
    QuestionState,
    Result,
    Source,
)

MAX_DOCUMENTS = 2
MAX_SOURCE_CHARACTERS = 30_000
INSUFFICIENT = "当前知识库的资料不足以回答这个问题。"


def build_graph(api: GameWikiApi, model):
    prompts = files("gamewiki_agent").joinpath("prompts")
    game_prompt = prompts.joinpath("select_game.md").read_text(encoding="utf-8")
    docs_prompt = prompts.joinpath("select_docs.md").read_text(encoding="utf-8")
    answer_prompt = prompts.joinpath("answer.md").read_text(encoding="utf-8")
    game_model = model.with_structured_output(GameSelection)
    docs_model = model.with_structured_output(DocumentSelection)
    answer_model = model.with_structured_output(DraftAnswer)

    def load_games(state: QuestionState) -> dict:
        try:
            games = api.list_games()
        except GameWikiApiError as error:
            return {"result": Result(status="error", message=str(error))}
        except ValidationError:
            return {"result": Result(status="error", message="游戏目录响应格式有误。")}
        if not games:
            return {"result": Result(status="insufficient", message="目前没有可查阅的游戏知识库。")}
        return {"games": games}

    def select_game(state: QuestionState) -> dict:
        try:
            choice = game_model.invoke([
                ("system", game_prompt),
                ("human", json.dumps({
                    "question": state["question"],
                    "games": [game.model_dump() for game in state["games"]],
                }, ensure_ascii=False)),
            ])
        except (OpenAIError, OutputParserException, ValidationError):
            return {"result": Result(status="error", message="模型未能完成游戏选择。")}
        if choice is None:
            return {"result": Result(status="error", message="模型没有返回游戏选择。")}
        if choice.status == "clarification":
            return {"result": Result(
                status="clarification",
                message=(choice.clarification_question or "").strip() or "你想查询哪款游戏？",
            )}
        if choice.game_id not in {game.id for game in state["games"]}:
            return {"result": Result(status="error", message="模型选择的游戏 ID 不在候选目录中。")}
        return {"game_id": choice.game_id}

    def load_documents(state: QuestionState) -> dict:
        try:
            documents = api.list_documents(state["game_id"])
        except GameWikiApiError as error:
            return {"result": Result(status="error", message=str(error))}
        except ValidationError:
            return {"result": Result(status="error", message="文档目录响应格式有误。")}
        if not documents:
            return {"result": Result(status="insufficient", message=INSUFFICIENT)}
        return {"documents": documents}

    def select_documents(state: QuestionState) -> dict:
        game = next(game for game in state["games"] if game.id == state["game_id"])
        try:
            choice = docs_model.invoke([
                ("system", docs_prompt),
                ("human", json.dumps({
                    "question": state["question"],
                    "game": game.name,
                    "documents": [
                        {"id": document.id, "original_name": document.original_name}
                        for document in state["documents"]
                    ],
                }, ensure_ascii=False)),
            ])
        except (OpenAIError, OutputParserException, ValidationError):
            return {"result": Result(status="error", message="模型未能完成文档选择。")}
        if choice is None:
            return {"result": Result(status="error", message="模型没有返回文档选择。")}
        selected = list(dict.fromkeys(choice.document_ids))
        if not selected:
            return {"result": Result(status="insufficient", message=INSUFFICIENT)}
        available = {document.id for document in state["documents"]}
        if len(selected) > MAX_DOCUMENTS or not set(selected).issubset(available):
            return {"result": Result(status="error", message="模型选择的文档超出当前知识库或数量限制。")}
        return {"selected_document_ids": selected}

    def read_documents(state: QuestionState) -> dict:
        game_id = state["game_id"]
        sources = []
        characters = 0
        try:
            for number, document_id in enumerate(state["selected_document_ids"], start=1):
                preview = api.read_document(game_id, document_id)
                characters += len(preview.content)
                if characters > MAX_SOURCE_CHARACTERS:
                    return {"result": Result(status="error", message="所选原文太长，请使用篇幅较短的测试文档。")}
                sources.append(Source(
                    number=number,
                    game_id=game_id,
                    document_id=document_id,
                    original_name=preview.original_name,
                    preview_url=api.preview_url(game_id, document_id),
                    content=preview.content,
                ))
        except GameWikiApiError as error:
            return {"result": Result(status="error", message=str(error))}
        except ValidationError:
            return {"result": Result(status="error", message="文档原文响应格式有误。")}
        return {"sources": sources}

    def answer_question(state: QuestionState) -> dict:
        try:
            draft = answer_model.invoke([
                ("system", answer_prompt),
                ("human", json.dumps({
                    "question": state["question"],
                    "sources": [
                        {
                            "number": source.number,
                            "original_name": source.original_name,
                            "content": source.content,
                        }
                        for source in state["sources"]
                    ],
                }, ensure_ascii=False)),
            ])
        except (OpenAIError, OutputParserException, ValidationError):
            return {"result": Result(status="error", message="模型未能生成结构化回答。")}
        if draft is None:
            return {"result": Result(status="error", message="模型没有返回回答。")}
        if draft.status == "insufficient":
            return {"result": Result(status="insufficient", message=INSUFFICIENT)}
        return {"draft": draft}

    def validate_citations(state: QuestionState) -> dict:
        sources = {source.number: source for source in state["sources"]}
        points = state["draft"].points
        if not points or any(
            not point.text.strip() or not point.source_ids
            or not set(point.source_ids).issubset(sources)
            or re.search(r"\[\s*\d+\s*\]", point.text)
            for point in points
        ):
            return {"result": Result(status="error", message="模型回答缺少引用或使用了无效来源编号。")}

        # 正文的编号和来源地址由程序拼接，避免模型生成不存在的引用链接。
        lines = []
        used_sources = {}
        for point in points:
            numbers = dict.fromkeys(point.source_ids)
            citations = " ".join(f"[{number}]" for number in numbers)
            lines.append(f"- {point.text.strip()} {citations}")
            for number in numbers:
                used_sources[number] = sources[number]
        lines.append("\n来源")
        lines.extend(
            f"[{number}] {source.original_name} — {source.preview_url}"
            for number, source in sorted(used_sources.items())
        )
        return {"result": Result(status="answered", message="\n".join(lines))}

    def next_step(state: QuestionState) -> str:
        return "finish" if "result" in state else "continue"

    nodes = (
        load_games, select_game, load_documents, select_documents,
        read_documents, answer_question, validate_citations,
    )
    graph = StateGraph(QuestionState)
    for node in nodes:
        graph.add_node(node)
    graph.add_edge(START, load_games.__name__)
    for current, following in zip(nodes, nodes[1:]):
        graph.add_conditional_edges(
            current.__name__, next_step, {"continue": following.__name__, "finish": END},
        )
    graph.add_edge(validate_citations.__name__, END)
    return graph.compile()
