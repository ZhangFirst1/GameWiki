# Docker Compose 与 Nginx 本地部署

根目录的 `docker-compose.yaml` 启动 Nginx、Axum 和 PostgreSQL。前端 Dockerfile 构建 React 静态文件，并将仓库中的 `deploy/nginx/default.conf` 复制到 Nginx 的 `/etc/nginx/conf.d/default.conf`。Nginx 在本机 8080 端口提供页面，并保留 `/api/` 路径转发到 Axum。

本地 `.env` 提供 `POSTGRES_PASSWORD` 和 `GAMEWIKI_DB_PASSWORD`。首次创建数据库卷时，`deploy/postgres/01-create-gamewiki.sh` 创建应用角色和数据库。Axum 启动时执行数据库迁移。数据库和文档原文分别保存在 `postgres_data` 和 `document_data` 中。

从项目根目录运行以下命令。

```powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose exec -T nginx nginx -t
Invoke-RestMethod http://127.0.0.1:8080/api/hello
```

已验证前端构建、两个镜像的构建和三个容器启动。PostgreSQL 健康检查通过，Nginx 配置检查通过。首页、前端 JavaScript、问候接口和知识库列表均返回 200，不存在的知识库文档列表返回 404。上传后重建容器的持久化验证尚未执行。
