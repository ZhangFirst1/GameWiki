# 13 - Docker Compose 接入 Agent 问答

## 1. 构建 Agent 镜像

`agent-service/Dockerfile` 使用 Python 3.13，按 `uv.lock` 安装依赖和 Agent 包。包配置会包含问答提示词。镜像用非 root 用户运行 Uvicorn，在容器内监听 `8000`，但不把该端口发布到 Windows。

## 2. 配置 Compose 网络和凭据

根目录 `.env` 只需要为 Compose 提供 `POSTGRES_PASSWORD` 和 `GAMEWIKI_DB_PASSWORD`，可从根目录 `.env.example` 创建。已有的 `agent-service/.env` 提供模型名、提供商和模型密钥；Compose 在容器启动时加载它，并把 `GAMEWIKI_API_BASE_URL` 覆盖为 `http://backend:3000`。这个地址只在 Compose 网络内使用，本机的 Agent 配置不用改。两个 `.env` 都不进入构建上下文。

Agent 的健康检查只检查 HTTP 服务是否可用，不会调用模型。`postgres_data` 和 `document_data` 卷沿用现有配置；首次初始化一个新卷时才会执行 PostgreSQL 建库脚本。

## 3. Nginx 分流

`deploy/nginx/default.conf` 只把 `/api/chat` 转发给 `agent:8000`，并为串行模型请求放宽读取超时。它通过 Docker 的内置 DNS 在请求时解析 Agent 地址；即使 Agent 没有启动，知识库接口仍可转发给 Rust。浏览器继续只访问本机 `8080`。

## 4. 启动和验收

在项目根目录执行：

```powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose exec -T nginx nginx -t
curl.exe -fsS http://127.0.0.1:8080/api/games
```

1. 在 [知识库管理页](http://127.0.0.1:8080/#manage) 创建「缺氧」和「星际拓荒」，分别上传 `agent-service/tests/fixtures/` 中对应的文档。新的 Docker 卷不会读取 Windows 本地 PostgreSQL 或上传目录里的数据。
2. 在 [工作台](http://127.0.0.1:8080/) 问「缺氧里电解器产生什么气体？净水器能去掉病菌吗？」。确认两条结论分别引用供氧和污水处理文件，点击来源能打开正确的原文。
3. 如果知识库正常而问答失败，检查 `docker compose logs --tail 80 agent nginx`。如果只改了 Agent 的 `.env`，执行 `docker compose up -d --force-recreate agent` 重新载入环境变量。

停止服务时使用 `docker compose down`；不添加 `-v`，即可保留数据库和文档卷。
