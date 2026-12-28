# 12 - DeepSeek 模型适配

## 1. 选择模型提供商

在被 Git 忽略的 `agent-service/.env` 中设置：

```dotenv
GAMEWIKI_MODEL_PROVIDER=deepseek
GAMEWIKI_MODEL=deepseek-flash
DEEPSEEK_API_KEY=填写DeepSeek密钥
```

切回 OpenAI 时，使用 `GAMEWIKI_MODEL_PROVIDER=openai`、对应的 `GAMEWIKI_MODEL` 和 `OPENAI_API_KEY`；不设置提供商时默认使用 OpenAI。`config.py` 只读取被选择的提供商的密钥，不会拿另一个提供商的密钥作为备用。`GAMEWIKI_API_BASE_URL` 仍然是 Rust 业务 API 的地址。

## 2. 保留问答图，切换输出协议

`service.py` 使用现有的 LangChain 客户端连接 `https://api.deepseek.com` 的 Chat Completions 接口，不新增依赖。`graph.py` 的选库、选文档和回答节点继续使用相同的 Pydantic 模型。OpenAI 保留原来的结构化输出；DeepSeek 用具名函数调用传递结构化参数。这里的工具调用仅用于传递对象，没有额外工具执行。DeepSeek 不允许在思考模式下强制指定具名工具，因此此路径显式关闭思考模式。

## 3. 验证 CLI 和网页

启动 PostgreSQL、Rust 后端和前端后，在 `agent-service/` 用现有 CLI 测试：

```powershell
python -m uv run --locked --python 3.13 --env-file .env python -m gamewiki_agent ask "缺氧里电解器产生什么气体？净水器能去掉病菌吗？"
```

确认结果分别引用供氧和污水处理文档。重启 Python Web Agent（命令见 [README](../../README.md#本地网页问答)），让服务重新加载 `.env`；不需要重启 Rust 或 Vite。浏览器中可以继续点开引用确认原文。

离线测试覆盖配置、密钥不回退、DeepSeek 三个节点的请求格式和返回解析，以及 OpenAI 原行为。运行 `python -m uv run --locked --python 3.13 python -m unittest discover -s tests -v`。
