<div align="center">
  <h1>WebShell</h1>
  <p><strong>Web-based SSH Terminal & Database Manager</strong></p>
  <p>Web 终端与数据库管理工具</p>
  <p>
    <img src="https://img.shields.io/badge/react-19.1-blue" alt="React 19.1" />
    <img src="https://img.shields.io/badge/express-5.1-green" alt="Express 5.1" />
    <img src="https://img.shields.io/badge/typescript-5.9-blue" alt="TypeScript 5.9" />
    <img src="https://img.shields.io/badge/license-MIT-yellow" alt="MIT License" />
  </p>
</div>

---

## Overview / 概述

**English:** WebShell is a modern web-based SSH terminal and database management tool. It provides a browser-based interface for managing SSH connections, browsing databases, executing SQL queries, and exploring Redis data — all without installing any desktop application.

**中文：** WebShell 是一个现代化的 Web 终端与数据库管理工具。它通过浏览器提供 SSH 连接管理、数据库浏览、SQL 查询执行和 Redis 数据管理功能，无需安装任何桌面应用程序。

## Features / 功能特性

### SSH Terminal / SSH 终端
- Web-based SSH terminal powered by **xterm.js** with full keyboard support
- Password and SSH key authentication
- SSH key management with encrypted storage
- Connection grouping, pinning, and sorting
- 基于 **xterm.js** 的 Web SSH 终端，完整键盘支持
- 密码和 SSH 密钥认证
- SSH 密钥加密存储与管理
- 连接分组、置顶和排序

### Database Manager / 数据库管理
- **MySQL** and **PostgreSQL** support
- Database / table / column browser with tree view
- Table data browser with pagination
- **SQL editor** with syntax highlighting (CodeMirror 6)
- Schema-aware auto-completion for tables and columns
- SQL formatting / beautification
- **Auto-added LIMIT** with pagination for queries without explicit LIMIT
- Table structure viewer
- CSV / JSON export
- 支持 **MySQL** 和 **PostgreSQL**
- 数据库/表/字段树形浏览器
- 带分页的数据浏览
- **SQL 编辑器**，支持语法高亮（CodeMirror 6）
- Schema 感知的自动补全（表名、字段名）
- SQL 格式化/美化
- 自动添加 LIMIT 和分页
- 表结构查看器
- CSV / JSON 导出

### Redis Explorer / Redis 管理
- Key scanning with pattern matching
- Key type-aware value display and editing
- TTL management
- 支持模式匹配的 Key 扫描
- 按类型展示和编辑 Value
- TTL 管理

## Screenshots / 截图

*(Coming soon / 待添加)*

## Tech Stack / 技术栈

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 3.4, Zustand 5 |
| **Editor** | CodeMirror 6 (`@codemirror/lang-sql`, `@codemirror/autocomplete`) |
| **Terminal** | xterm.js 5 + xterm-addon-fit |
| **Backend** | Express 5, TypeScript, tsx |
| **Database** | MySQL (mysql2), PostgreSQL (pg), Redis (ioredis) |
| **SSH** | ssh2 |
| **ORM** | Drizzle ORM (sql.js / SQLite) |

## Getting Started / 快速开始

### Prerequisites / 环境要求

- **Node.js** >= 18
- **npm** >= 9

### Installation / 安装

```bash
# Clone the repository / 克隆仓库
git clone https://github.com/touchfish1/websehell.git
cd websehell

# Install dependencies / 安装依赖
npm install

# Copy environment file / 复制环境变量
cp .env.example .env
```

### Development / 开发运行

Run both frontend and backend concurrently (同时运行前后端):

```bash
# Start the server (port 5003) / 启动后端服务
npm run dev:server

# In another terminal, start the client (port 5173) / 启动前端
npm run dev:client
```

Or run development setup commands individually:

```bash
# Server / 后端
cd server && npm run dev

# Client / 前端
cd client && npm run dev
```

Open **http://localhost:5173** in your browser.

### Production Build / 生产构建

```bash
# Build client / 构建前端
cd client && npm run build

# Build server / 构建后端
cd server && npm run build

# Start server / 启动服务
cd server && npm start
```

### Docker / Docker 部署

**Prerequisites / 环境要求**: Docker & Docker Compose

```bash
# Build and start (generates a random SERVER_SECRET on first run)
# 构建并启动（首次运行自动生成 SERVER_SECRET）
./docker-build.sh

# Or manually / 或手动执行:
SERVER_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
docker compose up -d --build

# Stop / 停止
docker compose down

# View logs / 查看日志
docker compose logs -f
```

The container exposes port **5003** and persists the SQLite database in a Docker volume.

容器暴露 5003 端口，SQLite 数据库持久化存储在 Docker Volume 中。

> ⚠️ **Important**: The `SERVER_SECRET` is used to encrypt stored SSH keys and database passwords.
> It is auto-generated on first start and persisted to the data volume.
> If the volume is lost, saved credentials cannot be decrypted.
>
> ⚠️ **重要**: `SERVER_SECRET` 用于加密存储的 SSH 密钥和数据库密码。
> 首次启动时自动生成并持久化到数据卷中。如果卷丢失，已保存的凭据将无法解密。

## Project Structure / 项目结构

```
webshell/
├── client/                  # React frontend / React 前端
│   └── src/
│       ├── components/      # UI components / UI 组件
│       │   ├── TerminalView.tsx       # SSH terminal / SSH 终端
│       │   ├── ConnectionList.tsx     # Connection list / 连接列表
│       │   ├── DBExplorer.tsx         # Database explorer / 数据库浏览器
│       │   ├── DBTree.tsx             # DB schema tree / 数据库树
│       │   ├── SQLEditor.tsx          # SQL editor / SQL 编辑器
│       │   ├── DataGrid.tsx           # Table data grid / 数据表格
│       │   ├── TableDesigner.tsx      # Table structure / 表结构
│       │   ├── RedisExplorer.tsx      # Redis browser / Redis 浏览器
│       │   └── ...
│       ├── stores/          # Zustand state / 状态管理
│       ├── hooks/           # Custom hooks / 自定义 Hook
│       └── lib/             # API client / API 客户端
├── server/                  # Express backend / Express 后端
│   └── src/
│       ├── routes/          # API routes / 路由
│       ├── db/              # Database managers / 数据库管理器
│       │   ├── mysql-manager.ts
│       │   ├── postgres-manager.ts
│       │   ├── redis-manager.ts
│       │   └── ssh-tunnel.ts
│       ├── middleware/      # Express middleware / 中间件
│       └── ws/              # WebSocket handler / WebSocket
├── shared/                  # Shared TypeScript types / 共享类型
└── docs/                    # Documentation / 文档
```

## API Endpoints / API 接口

### SSH Connections / SSH 连接
- `GET /api/connections` — List connections / 连接列表
- `POST /api/connections` — Create connection / 创建连接
- `PUT /api/connections/:id` — Update connection / 更新连接
- `DELETE /api/connections/:id` — Delete connection / 删除连接

### Database / 数据库
- `GET /api/databases` — List DB connections / 数据库连接列表
- `POST /api/databases/:id/connect` — Connect / 连接数据库
- `POST /api/databases/:id/disconnect` — Disconnect / 断开连接
- `GET /api/databases/:id/schemas` — List databases / 获取库列表
- `GET /api/databases/:id/tables` — List tables / 获取表列表
- `GET /api/databases/:id/columns` — List columns / 获取字段列表
- `GET /api/databases/:id/data` — Browse table data / 浏览数据
- `POST /api/databases/:id/query` — Execute SQL / 执行 SQL
- `POST /api/databases/:id/export` — Export results / 导出结果

### Redis
- `GET /api/databases/:id/redis/keys` — Scan keys / 扫描 Key
- `GET /api/databases/:id/redis/key` — Get key value / 获取 Key 值
- `POST /api/databases/:id/redis/key` — Set key / 设置 Key
- `DELETE /api/databases/:id/redis/key` — Delete key / 删除 Key

### SSH Keys / SSH 密钥
- `GET /api/keys` — List keys / 密钥列表
- `POST /api/keys` — Import key / 导入密钥
- `DELETE /api/keys/:id` — Delete key / 删除密钥

## Configuration / 配置

| Variable / 变量 | Default / 默认值 | Description / 说明 |
|---------------|---------|-------------|
| `PORT` | `5003` | Server port / 服务端口 |
| `ENCRYPTION_KEY` | *(auto-generated on first run)* | Encryption key for sensitive data / 敏感数据加密密钥 |
| `DATABASE_PATH` | `./data/webshell.db` | SQLite database path / SQLite 数据库路径 |

## License / 许可

[MIT](LICENSE)
