import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    api_base_url: str
    model_name: str

    @classmethod
    def from_environment(cls) -> "Settings":
        required = ["GAMEWIKI_MODEL", "OPENAI_API_KEY"]
        if os.getenv("LANGSMITH_TRACING", "").strip().lower() == "true":
            required.append("LANGSMITH_API_KEY")
        missing = [name for name in required if not os.getenv(name, "").strip()]
        if missing:
            raise ValueError("缺少环境变量：" + "、".join(missing))
        return cls(
            api_base_url=os.getenv("GAMEWIKI_API_BASE_URL", "http://127.0.0.1:8080"),
            model_name=os.environ["GAMEWIKI_MODEL"].strip(),
        )
