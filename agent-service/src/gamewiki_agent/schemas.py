from typing import Literal, NotRequired, TypedDict

from pydantic import BaseModel


class Game(BaseModel):
    id: int
    name: str
    description: str


class Document(BaseModel):
    id: int
    original_name: str
    size_bytes: int


class Preview(BaseModel):
    original_name: str
    content: str


class Source(BaseModel):
    number: int
    game_id: int
    document_id: int
    original_name: str
    preview_url: str
    content: str


class GameSelection(BaseModel):
    status: Literal["selected", "clarification"]
    game_id: int | None
    clarification_question: str | None


class DocumentSelection(BaseModel):
    document_ids: list[int]


class AnswerPoint(BaseModel):
    text: str
    source_ids: list[int]


class DraftAnswer(BaseModel):
    status: Literal["answered", "insufficient"]
    points: list[AnswerPoint]


class Result(BaseModel):
    status: Literal["answered", "clarification", "insufficient", "error"]
    message: str


class QuestionState(TypedDict):
    question: str
    games: NotRequired[list[Game]]
    game_id: NotRequired[int]
    documents: NotRequired[list[Document]]
    selected_document_ids: NotRequired[list[int]]
    sources: NotRequired[list[Source]]
    draft: NotRequired[DraftAnswer]
    result: NotRequired[Result]
