import unittest
from contextlib import contextmanager

from fastapi.testclient import TestClient

from gamewiki_agent.schemas import Answer, AnswerPoint, Citation, Result
from gamewiki_agent.web import create_app


class ChatWebTest(unittest.TestCase):
    def setUp(self):
        self.questions = []
        self.result = Result(status="insufficient", message="没有足够资料。")

        def ask(question):
            self.questions.append(question)
            return self.result

        @contextmanager
        def service():
            yield ask

        self.client = self.enterContext(TestClient(create_app(service)))

    def test_answered_returns_structured_citations_without_cli_text_or_document_content(self):
        self.result = Result(status="answered", message="CLI-only text", answer=Answer(
            game_id=34, game_name="缺氧",
            points=[AnswerPoint(text="电解器产生氧气和氢气", source_ids=[1])],
            citations=[Citation(number=1, game_id=34, document_id=13, original_name="电解器.md")],
        ))
        response = self.client.post("/api/chat", json={"question": "  电解器会产生什么？  "})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.questions, ["电解器会产生什么？"])
        self.assertIsNone(response.json()["message"])
        self.assertEqual(response.json()["answer"], {
            "game_id": 34, "game_name": "缺氧",
            "points": [{"text": "电解器产生氧气和氢气", "source_ids": [1]}],
            "citations": [{"number": 1, "game_id": 34, "document_id": 13, "original_name": "电解器.md"}],
        })

    def test_clarification_and_insufficient_are_not_http_errors(self):
        for status in ("clarification", "insufficient"):
            with self.subTest(status=status):
                self.result = Result(status=status, message="说明")
                response = self.client.post("/api/chat", json={"question": "怎么供氧？"})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), {"status": status, "message": "说明", "answer": None})

    def test_graph_error_returns_bad_gateway(self):
        self.result = Result(status="error", message="无法访问知识库。")
        response = self.client.post("/api/chat", json={"question": "怎么供氧？"})
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.json()["status"], "error")

    def test_invalid_requests_do_not_invoke_agent(self):
        for body in ({}, {"question": "  "}, {"question": "长" * 2001}, {"question": 123}):
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/chat", json=body).status_code, 422)
        self.assertEqual(self.questions, [])
