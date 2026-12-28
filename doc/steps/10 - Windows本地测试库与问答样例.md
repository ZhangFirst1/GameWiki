# 10 - Windows 本地测试库与问答样例

## 数据库和文件位置

在当前 Windows 用户下配置了一个独立的 PostgreSQL 17 开发实例，不需要 Docker 或 Windows 服务。它只监听 `127.0.0.1:55438`，应用使用 `gamewiki` 账号连接 `gamewiki` 库。数据库文件在 `%LOCALAPPDATA%\GameWiki\postgres-dev`，密码由当前用户的 Windows 数据保护机制加密保存，不写入仓库。文档文件由 Rust 保存到 `backend/storage/documents/`。

重启后可在项目根目录运行以下命令。脚本会启动已配置的数据库（若它尚未启动），并只为本次后端启动设置 `DATABASE_URL`。没有这套本地配置的电脑仍按 [README](../../README.md) 创建自己的数据库。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\backend\dev\run-local-windows.ps1
```

在另一个终端用 `pnpm.cmd dev` 从 `frontend/` 启动前端，打开 <http://127.0.0.1:5173/#manage>。Agent 的本机 API 地址为 `http://127.0.0.1:3000`，不是 Docker 入口的 `8080`。

## 问答样例

`agent-service/tests/fixtures/` 中有《缺氧》和《星际拓荒》各两份 Markdown。测试直接读取这个版本控制下的目录，不再依赖被忽略的 `/storage/`。样例通过现有业务 API 上传，数据库记录和实际文件保持对应。

可以询问：

- `缺氧里电解器产生什么气体？净水器能去掉病菌吗？`：两部分分别引用供氧和污水处理。
- `飞船被深巨星的海流推回，应该找哪种旋风？`：引用深巨星文档。
- `洞穴快被沙堵住了，什么时候去无日之城？`：引用沙漏双星文档。

离线回归测试：在 `agent-service/` 执行 `$env:LANGSMITH_TRACING = 'false'`，然后运行 `python -m uv run --locked --python 3.13 python -m unittest discover -s tests -v`。不要对已经有样例的数据库再设置 `GAMEWIKI_FIXTURE_API_URL`，因为该测试模式只接受空部署。
