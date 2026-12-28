import asyncio
import json
import os
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from langchain_core.tracers.context import collect_runs
from langchain_openai import ChatOpenAI

from gamewiki_agent.config import Settings
from gamewiki_agent.gamewiki_api import GameWikiApi
from gamewiki_agent.graph import build_graph
from gamewiki_agent.schemas import DocumentSelection, DraftAnswer, GameSelection
from gamewiki_agent.service import create_model


FIXTURES = Path(__file__).resolve().parent / "fixtures"
GAME_FILES = {
    "星际拓荒": ("星际拓荒-沙漏双星与无日之城.md", "星际拓荒-深巨星旋风与海流.md"),
    "缺氧": ("缺氧-开局供氧与电解水.md", "缺氧-碳素脱离器与污水处理.md"),
}


class ScriptedModel:
    def __init__(self, responses):
        self.responses = responses
        self.inputs = {}

    def with_structured_output(self, schema):
        def invoke(messages):
            self.inputs[schema] = json.loads(messages[-1][1])
            return schema.model_validate(self.responses[schema])

        return SimpleNamespace(invoke=invoke)


class QuestionGraphTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.live_url = os.getenv("GAMEWIKI_FIXTURE_API_URL")
        cls.contents = {
            name: (FIXTURES / name).read_text(encoding="utf-8")
            for files in GAME_FILES.values() for name in files
        }
        cls.games = {}
        cls.docs = {}
        if cls.live_url:
            # 此模式只用于一次性的空部署。业务 API 目前没有删除文档接口。
            with httpx.Client(base_url=cls.live_url, timeout=10, trust_env=False) as client:
                if client.get("/api/games").raise_for_status().json():
                    raise RuntimeError("真实 API 测试需要独立的空 GameWiki 部署。")
                for game, names in GAME_FILES.items():
                    response = client.post("/api/games", json={"name": game})
                    cls.games[game] = response.raise_for_status().json()["id"]
                    for name in names:
                        upload = client.post(
                            f"/api/games/{cls.games[game]}/documents",
                            files={"file": (name, cls.contents[name].encode("utf-8"), "text/markdown")},
                        )
                        cls.docs[name] = upload.raise_for_status().json()["id"]
        else:
            cls.games = dict(zip(GAME_FILES, (21, 34)))
            cls.docs = dict(zip(cls.contents, (11, 12, 13, 14)))

    def mock_http(self, request):
        for game, game_id in self.games.items():
            docs_path = f"/api/games/{game_id}/documents"
            if request.url.path == docs_path:
                return httpx.Response(200, json=[
                    {"id": self.docs[name], "original_name": name,
                     "size_bytes": len(self.contents[name].encode("utf-8"))}
                    for name in GAME_FILES[game]
                ])
            for name in GAME_FILES[game]:
                if request.url.path == f"{docs_path}/{self.docs[name]}/preview":
                    return httpx.Response(200, json={"original_name": name, "content": self.contents[name]})
        if request.url.path == "/api/games":
            return httpx.Response(200, json=[
                {"id": game_id, "name": game, "description": ""}
                for game, game_id in self.games.items()
            ])
        return httpx.Response(404)

    def ask(self, question, game=None, docs=(), points=(), answer_status="answered",
            *, invalid_id=None, transport=None):
        paths = []
        selected = [self.docs[name] for name in docs]
        model = ScriptedModel({
            GameSelection: {
                "status": "selected" if game else "clarification",
                "game_id": self.games.get(game),
                "clarification_question": None if game else "你想查询哪款游戏？",
            },
            DocumentSelection: {"document_ids": selected if invalid_id is None else [invalid_id]},
            DraftAnswer: {
                "status": answer_status,
                "points": [{"text": text, "source_ids": ids} for text, ids in points],
            },
        })
        if transport is None and not self.live_url:
            transport = httpx.MockTransport(self.mock_http)
        with httpx.Client(
            base_url=self.live_url or "http://gamewiki.test", transport=transport,
            event_hooks={"request": [lambda request: paths.append(request.url.path)]},
            timeout=10, trust_env=False,
        ) as client:
            output = build_graph(GameWikiApi(client), model).invoke({"question": question})
        return output["result"], paths, model.inputs

    def test_each_fixture_provides_a_cited_answer(self):
        cases = (
            ("星际拓荒", 0, "洞穴快被沙堵住了，什么时候去无日之城？", "循环早段", "沙面升高"),
            ("星际拓荒", 1, "飞船被深巨星的海流推回去怎么办？", "逆时针旋风", "海流"),
            ("缺氧", 0, "缺氧里用水制氧会额外产生什么？", "氢气", "电解器"),
            ("缺氧", 1, "缺氧的净水器能去掉病菌吗？", "净水器不会消灭水中的病菌", "不会消灭"),
        )
        for game, index, question, answer, evidence in cases:
            with self.subTest(question=question):
                name = GAME_FILES[game][index]
                result, paths, inputs = self.ask(question, game, (name,), ((answer, [1]),))
                route = f"/api/games/{self.games[game]}/documents"
                self.assertEqual(result.status, "answered")
                self.assertIn(f"{answer} [1]", result.message)
                self.assertIn(name, result.message)
                self.assertEqual(paths, ["/api/games", route, f"{route}/{self.docs[name]}/preview"])
                self.assertIn(evidence, inputs[DraftAnswer]["sources"][0]["content"])
                self.assertNotIn("sources", inputs[DocumentSelection])

    def test_two_document_answer_keeps_distinct_citations(self):
        names = GAME_FILES["缺氧"]
        result, _, inputs = self.ask(
            "缺氧里电解器会产生什么气体？净水器能去掉病菌吗？",
            "缺氧", names, (("电解水产生氧气和氢气", [1]), ("净水器不会消灭病菌", [2])),
        )
        self.assertEqual(result.status, "answered")
        self.assertIn("氢气 [1]", result.message)
        self.assertIn("病菌 [2]", result.message)
        self.assertEqual([source["original_name"] for source in inputs[DraftAnswer]["sources"]], list(names))
        self.assertIsNotNone(result.answer)
        self.assertEqual((result.answer.game_id, result.answer.game_name), (self.games["缺氧"], "缺氧"))
        self.assertEqual([point.source_ids for point in result.answer.points], [[1], [2]])
        self.assertEqual(
            [citation.model_dump() for citation in result.answer.citations],
            [
                {"number": number, "game_id": self.games["缺氧"],
                 "document_id": self.docs[name], "original_name": name}
                for number, name in enumerate(names, start=1)
            ],
        )

    def test_clarification_and_irrelevant_documents_do_not_fetch_previews(self):
        result, paths, _ = self.ask("怎么供氧？")
        self.assertEqual((result.status, paths), ("clarification", ["/api/games"]))
        result, paths, _ = self.ask("星际拓荒的净水器能去掉病菌吗？", "星际拓荒")
        self.assertEqual(result.status, "insufficient")
        self.assertEqual(paths, ["/api/games", f"/api/games/{self.games['星际拓荒']}/documents"])

    def test_read_sources_can_still_be_insufficient(self):
        result, _, _ = self.ask(
            "深巨星的旋风有多少股？", "星际拓荒", (GAME_FILES["星际拓荒"][1],),
            answer_status="insufficient",
        )
        self.assertEqual(result.status, "insufficient")

    def test_rejects_cross_game_document_id_and_unknown_citation(self):
        wrong_doc = GAME_FILES["缺氧"][0]
        result, paths, _ = self.ask("深巨星", "星际拓荒", invalid_id=self.docs[wrong_doc])
        self.assertEqual(result.status, "error")
        self.assertFalse(any(path.endswith("/preview") for path in paths))
        result, _, _ = self.ask("深巨星", "星际拓荒", (GAME_FILES["星际拓荒"][1],), (("回答", [99]),))
        self.assertEqual(result.status, "error")
        result, _, _ = self.ask("深巨星", "星际拓荒", (GAME_FILES["星际拓荒"][1],), (("回答 [99]", [1]),))
        self.assertEqual(result.status, "error")

    def test_api_failure_is_not_an_empty_catalog(self):
        transport = httpx.MockTransport(lambda _: httpx.Response(503))
        result, paths, inputs = self.ask("星际拓荒", transport=transport)
        self.assertEqual(result.status, "error")
        self.assertIn("HTTP 503", result.message)
        self.assertEqual(paths, ["/api/games"])
        self.assertFalse(inputs)

    def test_chat_adapter_and_local_trace_with_simulated_openai(self):
        game_id = self.games["星际拓荒"]
        name = GAME_FILES["星际拓荒"][1]
        replies = iter((
            {"status": "selected", "game_id": game_id, "clarification_question": None},
            {"document_ids": [self.docs[name]]},
            {"status": "answered", "points": [{"text": "寻找逆时针旋风", "source_ids": [1]}]},
        ))
        calls = []

        def openai_response(request):
            payload = json.loads(request.content)
            calls.append(payload["response_format"]["type"])
            return httpx.Response(200, json={
                "id": "chatcmpl-fixture",
                "object": "chat.completion",
                "created": 0,
                "model": "gpt-4o-mini",
                "choices": [{
                    "index": 0,
                    "message": {"role": "assistant", "content": json.dumps(next(replies))},
                    "finish_reason": "stop",
                }],
            })

        async_client = httpx.AsyncClient(transport=httpx.MockTransport(openai_response), trust_env=False)
        self.addCleanup(lambda: asyncio.run(async_client.aclose()))
        with (
            httpx.Client(transport=httpx.MockTransport(openai_response)) as llm_client,
            httpx.Client(
                base_url="http://gamewiki.test", transport=httpx.MockTransport(self.mock_http),
            ) as wiki_client,
            collect_runs() as traces,
        ):
            model = ChatOpenAI(
                model="gpt-4o-mini", api_key="test-key",
                http_client=llm_client, http_async_client=async_client,
            )
            state = build_graph(GameWikiApi(wiki_client), model).invoke(
                {"question": "怎么穿过深巨星的海流？"}, {"run_name": "gamewiki-ask"},
            )
        self.assertEqual(calls, ["json_schema"] * 3)
        self.assertIn("逆时针旋风 [1]", state["result"].message)
        run_names = {run.name for run in traces.traced_runs}
        self.assertIn("gamewiki-ask", run_names)

    def test_deepseek_uses_named_tool_output_in_all_three_nodes(self):
        game_id = self.games["星际拓荒"]
        name = GAME_FILES["星际拓荒"][1]
        replies = {
            "GameSelection": {"status": "selected", "game_id": game_id, "clarification_question": None},
            "DocumentSelection": {"document_ids": [self.docs[name]]},
            "DraftAnswer": {"status": "answered", "points": [{"text": "寻找逆时针旋风", "source_ids": [1]}]},
        }
        calls = []

        def respond(request):
            payload = json.loads(request.content)
            self.assertEqual(request.url.host, "api.deepseek.com")
            self.assertEqual(request.url.path, "/chat/completions")
            self.assertEqual(request.headers["Authorization"], "Bearer deepseek-test-key")
            self.assertEqual(payload["thinking"], {"type": "disabled"})
            self.assertNotIn("response_format", payload)
            self.assertNotIn("parallel_tool_calls", payload)
            tool = payload["tool_choice"]["function"]["name"]
            self.assertEqual([x["function"]["name"] for x in payload["tools"]], [tool])
            calls.append(tool)
            return httpx.Response(200, json={
                "id": "chatcmpl-deepseek-fixture", "object": "chat.completion",
                "created": 0, "model": "deepseek-flash",
                "choices": [{
                    "index": 0, "finish_reason": "tool_calls",
                    "message": {"role": "assistant", "content": None, "tool_calls": [{
                        "type": "function", "id": "call_fixture",
                        "function": {"name": tool, "arguments": json.dumps(replies[tool])},
                    }]},
                }],
            })

        transport = httpx.MockTransport(respond)
        async_client = httpx.AsyncClient(transport=transport, trust_env=False)
        self.addCleanup(lambda: asyncio.run(async_client.aclose()))
        with (
            httpx.Client(transport=transport) as llm_client,
            httpx.Client(base_url="http://gamewiki.test",
                         transport=httpx.MockTransport(self.mock_http)) as wiki_client,
            patch("gamewiki_agent.service.ChatOpenAI", side_effect=lambda **options: ChatOpenAI(
                **options, http_client=llm_client, http_async_client=async_client,
            )),
        ):
            settings = Settings("http://gamewiki.test", "deepseek-flash", "deepseek", "deepseek-test-key")
            model = create_model(settings)
            state = build_graph(GameWikiApi(wiki_client), model, use_tool_output=True).invoke(
                {"question": "怎么穿过深巨星的海流？"},
            )
        self.assertEqual(calls, list(replies))
        self.assertEqual(state["result"].status, "answered")
        self.assertIn("逆时针旋风 [1]", state["result"].message)
