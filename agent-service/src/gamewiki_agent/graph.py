import json
import re
from importlib.resources import files

from langchain_core.exceptions import OutputParserException
from langgraph.graph import END, START, StateGraph
from openai import OpenAIError
from pydantic import ValidationError

from .gamewiki_api import GameWikiApi, GameWikiApiError
from .schemas import (
    Answer,
    AnswerPoint,
    Citation,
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


def build_graph(api: GameWikiApi, model, *, use_tool_output: bool = False):
    prompts = files("gamewiki_agent").joinpath("prompts")
    game_prompt = prompts.joinpath("select_game.md").read_text(encoding="utf-8")
    docs_prompt = prompts.joinpath("select_docs.md").read_text(encoding="utf-8")
    answer_prompt = prompts.joinpath("answer.md").read_text(encoding="utf-8")
    # DeepSeek 的 Chat Completions 不支持 OpenAI 的 response_format=json_schema。
    options = {"method": "function_calling"} if use_tool_output else {}
    game_model = model.with_structured_output(GameSelection, **options)
    docs_model = model.with_structured_output(DocumentSelection, **options)
    answer_model = model.with_structured_output(DraftAnswer, **options)

    # 读取知识库目录，不调用模型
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

    # 第一次调用模型，选择知识库；接收图的当前状态，返回一个字典作为状态更新
    def select_game(state: QuestionState) -> dict:
        try:
            # invoke(...) 是一次同步模型调用
            # ("system", game_prompt) 是任务说明，来自 prompts/select_game.md
            # ("human", ...) 是这次要处理的数据，用户问题和实际的候选目录
            choice = game_model.invoke([
                ("system", game_prompt),
                ("human", json.dumps({
                    "question": state["question"],
                    "games": [game.model_dump() for game in state["games"]],
                }, ensure_ascii=False)),
            ])
        # 调用或解析失败
        except (OpenAIError, OutputParserException, ValidationError):
            return {"result": Result(status="error", message="模型未能完成游戏选择。")}
        # 模型没有返回选择
        if choice is None:
            return {"result": Result(status="error", message="模型没有返回游戏选择。")}
        # 模型要求澄清
        if choice.status == "clarification":
            return {"result": Result(
                status="clarification",
                message=(choice.clarification_question or "").strip() or "你想查询哪款游戏？",
            )}
        # 模型选择的游戏 ID 不在候选目录中
        if choice.game_id not in {game.id for game in state["games"]}:
            return {"result": Result(status="error", message="模型选择的游戏 ID 不在候选目录中。")}
        # 模型选择的游戏 ID 在候选目录中，更新状态
        return {"game_id": choice.game_id}

    def load_documents(state: QuestionState) -> dict:
        # 调用 API 取得文档目录，不调用模型
        try:
            documents = api.list_documents(state["game_id"])
        except GameWikiApiError as error:
            return {"result": Result(status="error", message=str(error))}
        except ValidationError:
            return {"result": Result(status="error", message="文档目录响应格式有误。")}
        if not documents:
            return {"result": Result(status="insufficient", message=INSUFFICIENT)}
        return {"documents": documents}

    # 第二次调用模型，选择文档；接收图的当前状态，返回一个字典作为状态更新
    def select_documents(state: QuestionState) -> dict:
        # 查找模型选择的知识库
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

    # 第三次调用模型，回答问题；接收图的当前状态，返回一个字典作为状态更新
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

    # 生成最终引用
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

        # 只返回实际引用的来源元数据；网页不用解析 CLI 文本，也不会收到整篇原文。
        clean_points = [
            AnswerPoint(text=point.text.strip(), source_ids=list(dict.fromkeys(point.source_ids)))
            for point in points
        ]
        used_sources = sorted({number for point in clean_points for number in point.source_ids})
        game = next(game for game in state["games"] if game.id == state["game_id"])
        answer = Answer(
            game_id=game.id,
            game_name=game.name,
            points=clean_points,
            citations=[
                Citation(
                    number=number, game_id=sources[number].game_id,
                    document_id=sources[number].document_id, original_name=sources[number].original_name,
                )
                for number in used_sources
            ],
        )
        # CLI 保留原来的文本格式，引用编号和地址仍由程序生成。
        lines = [
            f"- {point.text} " + " ".join(f"[{number}]" for number in point.source_ids)
            for point in clean_points
        ]
        lines.append("\n来源")
        lines.extend(
            f"[{number}] {sources[number].original_name} — {sources[number].preview_url}"
            for number in used_sources
        )
        return {"result": Result(status="answered", message="\n".join(lines), answer=answer)}

    def next_step(state: QuestionState) -> str:
        return "finish" if "result" in state else "continue"

    # 编排流程
    nodes = (
        load_games, select_game, load_documents, select_documents,
        read_documents, answer_question, validate_citations,
    )
    # 创建一个图构建器，并使用 QuestionState 定义共享状态的结构
    graph = StateGraph(QuestionState)

    # 遍历节点列表，将每个节点添加到图构建器中
    for node in nodes:
        graph.add_node(node)

    # 添加边，连接起点和第一个节点
    graph.add_edge(START, load_games.__name__)

    # 添加边，连接当前节点和下一个节点
    for current, following in zip(nodes, nodes[1:]):
        # 三个参数： 在哪个节点执行完以后做判断、 用哪个函数判断下一步、 下一步要跳转到哪个节点
        graph.add_conditional_edges(
            current.__name__, next_step, {"continue": following.__name__, "finish": END},
        )

    # 添加边，连接最终节点和终点
    graph.add_edge(validate_citations.__name__, END)

    # 编译图，生成可执行的流程
    return graph.compile()
