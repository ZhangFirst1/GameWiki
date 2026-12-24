# GameWiki Hello World

当前只验证一条链路：浏览器里的 React 页面请求 `/api/hello`，Vite 开发服务器将请求转发给 Axum，页面显示 Rust 返回的问候语。

## 本地启动

在项目根目录打开第一个 PowerShell 终端，启动后端：

```powershell
cd backend
cargo run
```

后端监听 `127.0.0.1:3000`。首次运行时 Cargo 会下载并编译依赖；看到 `GameWiki API listening` 后，可以打开 <http://127.0.0.1:3000/api/hello> 检查 JSON。

在项目根目录打开第二个 PowerShell 终端，启动前端：

```powershell
cd frontend
pnpm.cmd install
pnpm.cmd dev
```

安装前端依赖只需在首次运行或依赖变更时执行。打开 <http://127.0.0.1:5173>，应该看到 `GameWiki` 和 `Hello, World!`。

## 看懂一次请求

1. `frontend/index.html` 提供挂载点，`frontend/src/main.tsx` 将 React 页面挂载进去。
2. 页面初次挂载时用 `fetch('/api/hello')` 发请求。浏览器访问的是前端地址，`frontend/vite.config.ts` 中的开发代理负责转发到 `3000` 端口。
3. `backend/src/main.rs` 中的 Axum 路由调用 `hello`，由 Serde 把 Rust 结构体序列化成 JSON。
4. 前端读取 JSON 中的 `message`，更新 React 状态，页面随之重新渲染。如果后端不可用或回复格式不对，页面显示错误。

可以在浏览器开发者工具的 Network 面板观察 `/api/hello` 的响应。也可以修改 Rust 中的问候语，重启后端并刷新页面；停止后端后刷新则应看到错误提示。

`pnpm.cmd build` 会执行 TypeScript 类型检查并输出静态文件到 `frontend/dist/`。Vite 的代理只用于本地开发，生产环境的 `/api` 转发不在本阶段范围内。
