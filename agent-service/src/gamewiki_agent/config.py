import os
from dataclasses import dataclass, field
from typing import Literal


@dataclass(frozen=True)
class Settings:
    api_base_url: str
    model_name: str
    model_provider: Literal["openai", "deepseek"]
    model_api_key: str = field(repr=False)

    @classmethod
    def from_environment(cls) -> "Settings":
        provider = os.getenv("GAMEWIKI_MODEL_PROVIDER", "openai").strip().lower()
        if provider not in ("openai", "deepseek"):
            raise ValueError("GAMEWIKI_MODEL_PROVIDER 必须是 openai 或 deepseek。")
        key_name = "DEEPSEEK_API_KEY" if provider == "deepseek" else "OPENAI_API_KEY"
        required = ["GAMEWIKI_MODEL", key_name]
        if os.getenv("LANGSMITH_TRACING", "").strip().lower() == "true":
            required.append("LANGSMITH_API_KEY")
        missing = [name for name in required if not os.getenv(name, "").strip()]
        if missing:
            raise ValueError("缺少环境变量：" + "、".join(missing))
        return cls(
            api_base_url=os.getenv("GAMEWIKI_API_BASE_URL", "http://127.0.0.1:8080"),
            model_name=os.environ["GAMEWIKI_MODEL"].strip(),
            model_provider=provider,
            model_api_key=os.environ[key_name].strip(),
        )
