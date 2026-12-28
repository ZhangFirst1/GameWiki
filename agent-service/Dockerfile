FROM python:3.13-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /usr/local/bin/uv

WORKDIR /app
ENV PATH="/app/.venv/bin:${PATH}" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

# 先安装锁定的第三方依赖；只改源码时可以复用这一层。
COPY agent-service/pyproject.toml agent-service/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY agent-service/src/ ./src/
RUN uv sync --locked --no-dev --no-editable

RUN useradd --system --uid 10001 --no-create-home gamewiki
USER gamewiki
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "gamewiki_agent.web:app", "--host", "0.0.0.0", "--port", "8000"]
