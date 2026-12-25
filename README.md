# GameWiki

工作台和 `/#manage` 管理页通过 Axum 读取同一份 PostgreSQL 数据。知识库可以增删改查；两个页面都可以上传 UTF-8 的 `.md` / `.txt` 文件并预览原文。文件本体保存到本地，PostgreSQL 只保存文档元数据。AI 对话仍是演示。

## 本地启动

先启动本机 PostgreSQL。用有建库权限的管理员连接 PostgreSQL（例如 `psql -U postgres -d postgres`），在 `psql` 里创建本地应用账号和数据库：

```sql
CREATE ROLE gamewiki LOGIN;
\password gamewiki
CREATE DATABASE gamewiki OWNER gamewiki;
```

`\password` 会提示输入账号密码。已配置好数据库时不用重复创建。在项目根目录打开第一个 PowerShell 终端，填入实际的连接信息并启动后端：

```powershell
cd backend
$env:DATABASE_URL = 'postgresql://gamewiki:替换为URL编码后的密码@127.0.0.1:5432/gamewiki'
cargo run
```

Axum 启动前会连接 PostgreSQL 并执行尚未应用的迁移。看到 `GameWiki API listening` 后，可以访问 <http://127.0.0.1:3000/api/hello>。新数据库默认没有知识库；可以在管理页创建。旧的内存数据不会自动导入。

从 `backend/` 启动时，原文件默认写入 `backend/storage/documents/`，该目录不提交到 Git。如需换位置，在运行后端的 PowerShell 中设置 `$env:GAMEWIKI_STORAGE_DIR = 'D:\GameWiki-data\documents'`。已有文件时，换目录前需要将原文件迁过去；只备份数据库无法恢复文档正文。

如果想练习文档列表，可以在**单独的空开发数据库**中、迁移执行完成后，从 `backend/` 导入只含元数据的演示记录。下面的命令不会创建原始文件：

```powershell
$env:PGCLIENTENCODING = 'UTF8'
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f dev/demo.sql
```

在项目根目录打开第二个 PowerShell 终端，启动前端：

```powershell
cd frontend
pnpm.cmd install
pnpm.cmd dev
```

安装前端依赖只需在首次运行或依赖变更时执行。打开 <http://127.0.0.1:5173> 查看工作台，或打开 <http://127.0.0.1:5173/#manage> 管理知识库。工作台展开某个库、或在管理页点击「管理文档」，都会读取 `/api/games/{id}/documents`。

先创建知识库，再点击「上传文档」。工作台可以选择目标库，管理页直接上传到当前展开的库。单个文件最多 1 MiB。上传后点击列表里的「预览」查看原文；Markdown 不渲染为 HTML。此前仅有元数据的演示记录仍会列出，但没有原文件可预览。

如需与另一套开发服务并行运行，在两个终端中都设置相同的 API 端口（例如 `$env:GAMEWIKI_API_PORT = '3301'`），再分别执行 `cargo run` 和 `pnpm.cmd dev --port 5174`。

## 看懂一次请求

1. `frontend/index.html` 提供挂载点，`frontend/src/main.tsx` 将 React 页面挂载进去。
2. 进入工作台或管理页时，共享的 `useGames` 都会读取 `/api/games`。浏览器访问的是前端地址，Vite 开发代理负责转发到 `3000` 端口。
3. `backend/src/main.rs` 连接数据库并执行迁移，`backend/src/games.rs` 通过 SQLx 查询或更新 PostgreSQL。
4. 前端验证响应并渲染列表。库存在但没有文档时返回 `200` 与 `[]`；库不存在返回 `404`；仍有文档的库删除时返回 `409`。

可以在浏览器开发者工具的 Network 面板观察请求。实现和验收流程见 [PostgreSQL 持久化与文档列表](doc/steps/06%20-%20PostgreSQL持久化与文档列表.md)。

`pnpm.cmd build` 会执行 TypeScript 类型检查并输出静态文件到 `frontend/dist/`。Vite 的代理只用于本地开发，生产环境的 `/api` 转发不在本阶段范围内。
