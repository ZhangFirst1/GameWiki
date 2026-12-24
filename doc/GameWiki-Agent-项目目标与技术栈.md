# GameWiki Agent 项目目标与技术栈（V0.1）

> 项目立项与学习路线记录｜2026-12-24  
> 状态：方案已初步确定，尚未开始项目实现。

## 1. 项目背景与总体目标

GameWiki Agent 是一个面向游戏资料的知识库管理与智能助手系统，也是一个全栈与 Agent 工程学习项目。用户可以通过网页上传、浏览、查询和管理不同游戏的文档，并通过自然语言与知识库交互。

典型用户需求：

- “帮我查询《星际拓荒》中木炉星相关的内容，并指出资料来源。”
- “比较两份游戏攻略中的探索建议，整理成表格。”
- “把与木炉星有关的资料整理成一篇新文档，预览后保存。”
- “修改某篇攻略中的指定内容，保留历史版本。”
- 可选特色：根据用户选择控制游戏剧透等级。

项目不仅追求问答效果，还希望理解一个完整 Web 系统如何开发、构建、部署和运维，以及 Agent 如何接入已有业务系统。

### 1.1 两部分开发原则

| 部分 | 项目形态 | 主要目标 |
| --- | --- | --- |
| 第一部分 | GameWiki 游戏知识库管理系统 | 完成传统前后端、文档管理、数据库、中间件、构建部署及运维 |
| 第二部分 | GameWiki Agent 智能助手 | 在已有系统上加入 RAG、LLM、工具调用、工作流、状态管理和评估 |

先做第一部分，形成可独立运行的知识库管理网站，再做第二部分。第一部分不依赖大模型或 Agent。每项技术按照“先理解业务问题，再引入解决问题的组件”的顺序学习，不追求一次性引入所有技术。

## 2. 第一部分：传统前后端与工程基础设施

### 2.1 功能范围

| 模块 | 初期及后续功能 |
| --- | --- |
| 用户系统 | 注册、登录、身份认证、角色与资源权限 |
| 知识库 | 创建、浏览、编辑、删除游戏知识库 |
| 文档管理 | 上传、下载、预览、编辑、删除或归档文档 |
| 文档版本 | 保存历史版本、查看变更、恢复旧版本 |
| 文档搜索 | 按游戏、标题、标签等进行基本搜索，不进行向量检索 |
| 异步任务 | 文件解析、重复检查、预览生成等任务；展示任务状态 |
| 系统运维 | 健康检查、请求与错误指标、日志、自动化测试与部署 |

### 2.2 技术栈

| 层级 | 确定或计划使用的技术 | 用途 |
| --- | --- | --- |
| 前端 | HTML、CSS、TypeScript、React | 页面、组件、交互 |
| 前端工程 | Node.js、pnpm、Vite | 运行开发工具、依赖管理、打包 |
| 业务后端 | Rust、Axum | HTTP 路由、业务服务、API |
| Rust 工程 | Cargo、Tokio、Serde、Tower/tower-http | 构建、异步 I/O、JSON、中间件 |
| 数据访问 | SQLx、PostgreSQL | SQL、事务、连接池、关系数据 |
| 身份权限 | JWT、RBAC | 登录鉴权与资源访问控制 |
| 缓存 | Redis | 热点缓存、限流、临时状态 |
| 异步任务 | Kafka、Python Document Worker | 文档处理与任务事件 |
| 文件存储 | 本地文件系统（初期） | 原始 Markdown、TXT 等文件 |
| 网络入口 | Nginx | 静态资源托管、反向代理、流式代理 |
| 容器化 | Docker、Docker Compose | 镜像构建、本地多服务运行 |
| 集群 | Kubernetes | Deployment、Service、ConfigMap、Secret、持久卷、健康检查 |
| 集群配置 | Helm Chart、Helm Values | 部署模板与环境参数 |
| 工程自动化 | Git、GitHub Actions、镜像仓库 | 测试、构建、镜像发布与部署 |
| 运维 | Prometheus、Grafana、应用日志 | 请求量、错误率、延迟及资源监控 |

说明：

- 已明确选择 Rust + Axum，而非 Go + Gin；在项目中学习框架，不另外安排大量 Rust 基础课程。
- SQLx 优先于 ORM，便于直接学习 SQL 和数据库访问；Tower 等随实际需求引入。
- 普通 CSS、React 原生状态管理和 fetch 优先；Tailwind CSS、Zustand、TanStack Query、shadcn/ui 等暂不引入。
- 本地文件存储先满足单机开发，容器中使用持久卷；多实例共享文件时再决定 S3 兼容对象存储方案。
- K8s 外部入口可根据部署环境选择 Ingress 或 Gateway API；不提前绑定具体控制器。
- Kafka 用于真实异步任务，不用于每个同步 HTTP 请求。
- GitHub Actions + Helm 是初始 CI/CD 方案；Argo CD、Harbor 等不是第一版前提。

### 2.3 第一部分服务与部署关系

```mermaid
flowchart TD
    U["浏览器"] --> N["Nginx"]
    N --> F["React 前端静态资源"]
    N --> B["Rust + Axum API"]
    B --> P["PostgreSQL"]
    B --> R["Redis"]
    B --> S["原始文件存储"]
    B --> K["Kafka"]
    K --> W["Python Document Worker"]
    W --> S
    W --> P
```

开发期间先在本地运行前端/后端，再接入数据库和中间件；之后使用 Docker Compose 一键运行，最终迁移到 K8s 与 Helm。各服务的版本由 CI/CD 管理。监控覆盖应用和基础设施。

### 2.4 第一部分学习里程碑

| 次序 | 目标 | 验收标准 |
| --- | --- | --- |
| 1 | React + Axum 最小前后端 | 页面能够通过 HTTP 请求后端接口，展示、创建和修改模拟知识库数据 |
| 2 | PostgreSQL 与 SQLx | CRUD 持久化；理解迁移、连接池、事务和索引 |
| 3 | 用户权限与文档管理 | 登录、权限校验、上传下载、文档版本及恢复可用 |
| 4 | Redis | 在合适场景加入缓存、过期、失效及限流机制 |
| 5 | Kafka + Worker | 实际处理文档异步任务，支持状态查询、重试与幂等 |
| 6 | Docker + Compose + Nginx | 一键启动业务应用和依赖；持久数据不因普通重启丢失 |
| 7 | K8s + Helm | 应用可部署、配置可切换、健康检查和版本更新可用 |
| 8 | CI/CD 与监控 | 自动测试/构建/发布；基础指标、日志及故障排查可用 |

## 3. 第二部分：Agent 与 RAG

### 3.1 核心目标

在第一部分的知识库、业务 API、存储及部署环境之上，增加：

1. 游戏文档智能问答，支持来源引用。
2. 通过 RAG 检索知识片段，不依赖大模型凭空回答私有文档内容。
3. Agent 动态选择工具，实现复杂、多轮文档检索与总结。
4. 通过工具安全地创建、修改、整理文档，支持变更预览、人工确认和版本恢复。
5. 持久化工作流状态、流式反馈执行进度，并通过 LangSmith 调试与评估。

### 3.2 Agent 技术栈

| 类别 | 选型 | 职责 |
| --- | --- | --- |
| 开发语言 | Python | Agent、知识检索与文档处理 |
| Agent 服务接口 | FastAPI | 内部 HTTP API、SSE 事件流；不重复实现业务 CRUD |
| Python 工程 | uv、Pydantic、Uvicorn、httpx | 依赖管理、数据校验、ASGI 运行、内部 HTTP 调用 |
| 模型与工具组件 | LangChain | Chat Model、Message、Prompt、Tool、Embedding、Retriever |
| 工作流 | LangGraph StateGraph | State、Node、Edge、条件分支、循环、Checkpoint、Interrupt |
| 调试与评估 | LangSmith | Trace、工具调用记录、延迟、Token、测试集与评估 |
| 生成模型 | GPT API、DeepSeek API | 意图识别、工具选择、总结与回答 |
| 向量模型 | OpenAI Embedding API（初定 text-embedding-3-small） | 文档与问题向量化 |
| 检索 | PostgreSQL + pgvector | 复用数据库，保存 Chunk 向量并进行近邻查询 |
| 文档处理 | Python、LangChain Document Loader / Text Splitter | 文档解析、切分、元数据提取 |
| 工具 | LangChain Function Calling、MCP | 安全查询与操作文档，原生 Tool 优先，随后接入 MCP |
| 工作流持久化 | LangGraph PostgreSQL Checkpointer | 会话工作状态、中断、恢复 |
| 审核 | 确定性 ToolCallReviewer、Human-in-the-loop | 参数、权限、风险与写操作审批 |
| 流式通信 | SSE | 模型 Token、工具执行进度、审批与任务完成事件 |

模型全部通过外部 API 调用；V1 不下载模型权重、不部署 vLLM、不要求 GPU。GPT 与 DeepSeek 通过配置选择，可在同一评测集对比；具体模型 ID、API 参数及配额在实施时确认。Embedding 配置独立于生成模型，切换 GPT 或 DeepSeek 无需重建向量索引。

### 3.3 普通 RAG 是 V1 的知识检索方案

先独立实现普通 RAG，再将 Retriever 注册为 LangGraph Tool，扩展为 Agentic RAG。LLM Wiki + grep 明确推迟，不作为第一版必选功能。

**离线索引：**

```mermaid
flowchart LR
    A["上传/更新文档"] --> B["Rust 保存文档版本"]
    B --> C["Kafka 索引事件"]
    C --> D["Document Worker 解析"]
    D --> E["文本切分"]
    E --> F["Embedding API"]
    F --> G["pgvector 写入索引"]
```

**在线查询：**

```mermaid
flowchart LR
    A["用户问题"] --> B["Query Embedding"]
    B --> C["权限和元数据过滤 + 向量检索"]
    C --> D["Top-K 文档片段"]
    D --> E["Context / Prompt"]
    E --> F["GPT 或 DeepSeek"]
    F --> G["带文档来源的回答"]
```

RAG 初始参数（实验起点，不是最终最优值）：

- 先支持 Markdown / TXT；PDF、Word 等随后扩展。
- 使用 RecursiveCharacterTextSplitter，可先试 400–600 Token 块及适当重叠；以实际 Token 计量、模型限制和检索结果校准。
- 先取 Top-5，可配置；初期不使用 Reranker。
- 文档和 Query 使用相同的 Embedding 模型与兼容配置；索引记录模型及维度。
- Chunk 保存 document_id、document_version、chunk_id、game/knowledge_base_id、章节、文本和来源等信息。剧透等级作为可选元数据。
- 文件更新后异步重建受影响版本的索引；删除/失效版本应及时从默认检索范围排除。
- 回答引用真实检索记录，将来源链接映射到可访问的文档版本；证据不足时明确说明。

### 3.4 Agent 典型工作流

| 工作流 | 执行逻辑 |
| --- | --- |
| 简单问答 | 固定检索 → 上下文构建 → LLM 回答 → 引用 |
| 复杂任务 | 模型决策 → 工具选择 → 审核 → 工具执行 → 更新状态 → 继续决策或结束 |
| 文档操作 | 查询与阅读 → 生成修改方案 → 展示预览/Diff → 用户确认 → Rust API 写入新版本 → 异步重索引 |

初期单 Agent，直接使用 LangGraph StateGraph 学习 Node、Edge 和循环，不强求多 Agent 协作。工具调用事件与模型输出通过 SSE 返回给前端。

### 3.5 Agent 轻量级分层架构

```text
agent-service/
├── domain/             # 领域对象：文档、检索结果、修改方案、审核决策
├── app/                # AgentService、Graph、State、Nodes、Router、Context Builder
├── adapters/
│   ├── models/         # GPT、DeepSeek、Embedding 接入
│   ├── retrieval/      # pgvector Retriever
│   ├── tools/          # Rust API Tool、MCP Client
│   └── stores/         # Checkpointer 等持久化实现
├── api/                # FastAPI 请求入口与 SSE
├── prompts/
├── tests/
├── evals/
├── config.py
└── main.py             # 组件初始化和组装
```

保留领域、应用、适配器、接口和组装的职责分离。应用层允许直接使用 LangChain 与 LangGraph；不重复定义框架已提供的通用 Message、Tool 和 State 组件。领域核心业务对象尽量独立于外部框架，便于测试和替换实现。

### 3.6 工具调用审核及安全边界

| 工具类型 | 示例 | 处理方式 |
| --- | --- | --- |
| 只读 | search_documents、read_document、list_documents、get_versions | 检查合法参数和资源访问权限后自动执行，无须逐次人工点击 |
| 写入 | create_document、update_document、move_document、restore_version | 根据风险展示预览或 Diff，必要时中断并等待用户确认 |
| 高风险 | delete_document、batch_delete | 明确人工确认；优先软删除、限制批量操作 |

Reviewer 初期采用程序规则，不需要另设一个 LLM 审核模型。模型不能自行授予权限。真实身份、资源权限、目标版本等由可信业务上下文和 Rust Backend 校验；实际写入前再次核验权限与版本，并保持操作幂等性。审批绑定具体变更方案，不能批准后偷偷修改方案再执行。限制工具步数、调用超时及输出大小，记录操作审计；不默认提供任意 Bash 执行能力。

私有文档使用外部模型 API 前，应确认允许发送的内容，密钥只在服务端管理。LangSmith Trace 配置脱敏和访问控制，避免泄露密钥及不必要的原始文档。

### 3.7 第二部分学习里程碑

| 次序 | 目标 | 验收标准 |
| --- | --- | --- |
| 1 | 普通 RAG | 上传/索引文档后能检索相关片段，输出可核对的文档引用 |
| 2 | FastAPI + 消息与模型 | Rust 可调用 Agent 服务；GPT、DeepSeek 可通过配置切换 |
| 3 | LangGraph Agent | 能够自主选择检索/阅读工具，多轮决策并终止 |
| 4 | SSE 与会话 | 前端可见流式文本和工具事件；会话与工作流状态可持久化 |
| 5 | 文档工具、审核、MCP | 用户批准后才执行需要确认的文档操作，可恢复中断任务 |
| 6 | LangSmith 与评估 | 可追踪调用链；有独立测试集衡量检索、回答、工具和安全能力 |
| 7 | 工程集成 | 文档更新触发 Kafka 重索引；Agent 接入既有 Docker/K8s/Helm/CI/CD 体系 |

RAG 可用 Recall@K、MRR、NDCG 等检索指标评估；Agent 可用任务成功率、答案正确率、引用准确率、证据支持率、工具调用准确率、延迟及 API 消耗评估。测试集包括正常问答、跨文档问答、资料不足、剧透要求及无权限操作。

## 4. 系统服务分工与数据边界

| 服务 | 主要职责 |
| --- | --- |
| Frontend（React） | 知识库管理界面、文档预览、Agent 对话与审批界面 |
| Backend（Rust + Axum） | 对外业务入口、鉴权、CRUD、文件和版本管理、任务、审批与审计 |
| Document Worker（Python） | 第一部分做文档处理；第二部分扩展 Kafka 消费、切分、Embedding、索引更新 |
| Agent Service（Python + FastAPI） | 组织 RAG 和 LangGraph 工作流、调用模型及工具、流式返回 |
| MCP Server（按需独立或集成） | 标准化暴露文档操作能力，内部调用已有 Rust 业务 API |

Rust 是业务事实和权限的权威入口，Python 不再重复构建用户、文档 CRUD 系统。可共享 PostgreSQL 基础设施，但业务表、向量索引和 Checkpoint 的访问职责应区分；Rust 管理用户可见的任务与对话记录，LangGraph 保存执行状态。文档异步任务走 Kafka，普通问答走 HTTP/SSE，不强制每个请求走消息队列。

## 5. 项目目录（目标形态）

```text
gamewiki/
├── frontend/               # React + TypeScript
├── backend/                # Rust + Axum
├── document-worker/        # Python 文档处理与 Kafka 消费
├── agent-service/          # 第二部分引入
├── mcp-server/             # 第二部分按需引入
├── database/migrations/
├── deploy/
│   ├── nginx/
│   ├── helm/
│   └── monitoring/
├── .github/workflows/
├── docker-compose.yaml
├── .env.example
└── README.md
```

该目录为最终目标，并非开始开发时必须全部创建。参考 D:\UGit 下 ProjectD 的前端工程、DHub 的管理应用与分层思想、dz_hall 的 Web 业务后端，以及 helm-chart / helm-values 的部署组织方式；GameWiki 作为独立项目，不修改现有仓库。

## 6. 暂不引入与后续扩展

| 技术/功能 | 当前决策 |
| --- | --- |
| LLM Wiki + grep | 明确推迟，V1 使用传统 RAG |
| Reranker、混合检索、Query Rewrite | 基础向量检索完成后根据评估引入 |
| Neo4j / GraphRAG、Elasticsearch、Milvus / Qdrant | 不作为 V1 前提 |
| 自部署模型、vLLM / SGLang、轻量本地模型 | V1 全部使用模型 API |
| 多 Agent、SFT / GRPO | 后续算法研究或扩展方向 |
| Tailwind CSS、Zustand、TanStack Query 等 | 前端遇到明确需要时再采用 |
| S3 兼容对象存储、Argo CD、gRPC、Loki、OpenTelemetry | 视部署与学习需求后续引入 |

## 7. 当前开发起点

先建设第一部分的最小前后端系统，仅使用 React、TypeScript、Node.js、pnpm、Vite、Rust、Axum、Tokio、Serde；暂时用内存数据，不接入 PostgreSQL、Redis、Kafka 或 Agent。

起始接口为示例，可在需求设计时调整：

| HTTP 方法 | 路径 | 目的 |
| --- | --- | --- |
| GET | /api/health | 后端健康检查 |
| GET | /api/games | 查询游戏知识库 |
| POST | /api/games | 创建游戏知识库 |
| PATCH | /api/games/{id} | 更新知识库 |
| DELETE | /api/games/{id} | 删除或归档知识库 |

先理解浏览器 → 前端请求 → Axum Router → Handler → 业务逻辑 → JSON 响应的全过程，再逐步接入数据库及其他基础设施。

待明确事项：单机开发目录、具体游戏资料、模型 API 名称及凭据配置、部署环境与镜像仓库、文档大小及权限细节、检索参数和实际评估数据集。当前文档记录的是技术目标与选型，而不是已经完成的实现或经过验证的生产部署。

