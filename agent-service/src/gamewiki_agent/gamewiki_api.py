import httpx
from pydantic import TypeAdapter

from .schemas import Document, Game, Preview


class GameWikiApiError(Exception):
    pass

# 把底层 HTTP 调用包装成三个业务方法
class GameWikiApi:
    def __init__(self, client: httpx.Client):
        self.client = client

    def _get(self, path: str) -> bytes:
        try:
            response = self.client.get(path)
            response.raise_for_status()
        except httpx.HTTPStatusError as error:
            raise GameWikiApiError(
                f"GameWiki 接口 {path} 返回 HTTP {error.response.status_code}。"
            ) from error
        except httpx.RequestError as error:
            raise GameWikiApiError(f"无法连接 GameWiki 接口 {path}。") from error
        return response.content

    # 取得知识库的 ID、名称和描述
    def list_games(self) -> list[Game]:
        return TypeAdapter(list[Game]).validate_json(self._get("/api/games"))

    # 取得该库的文档 ID、文件名和大小，还不读取正文
    def list_documents(self, game_id: int) -> list[Document]:
        path = f"/api/games/{game_id}/documents"
        return TypeAdapter(list[Document]).validate_json(self._get(path))

    # 取得原文件名和正文
    def read_document(self, game_id: int, document_id: int) -> Preview:
        return Preview.model_validate_json(self._get(self._preview_path(game_id, document_id)))

    # 返回的是现有的 Rust 预览 API 地址，不是网页预览弹窗的链接
    def preview_url(self, game_id: int, document_id: int) -> str:
        return str(self.client.base_url.join(self._preview_path(game_id, document_id)))

    @staticmethod
    def _preview_path(game_id: int, document_id: int) -> str:
        return f"/api/games/{game_id}/documents/{document_id}/preview"
