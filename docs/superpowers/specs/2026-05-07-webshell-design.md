# WebShell — 基于浏览器的 SSH 终端工具 (设计文档)

## 概述

构建一个基于浏览器的 SSH 终端工具，类似 Xshell 的 Web 版。V1 聚焦 SSH 连接管理 + 终端模拟，V2 扩展 MySQL 数据库管理能力。

## 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 前端框架 | React 19 + TypeScript | SPA，Vite 构建 |
| UI 组件 | Tailwind CSS + shadcn/ui | 暗色主题为主 |
| 终端模拟 | xterm.js + xterm-addon-fit | 浏览器终端标准 |
| 状态管理 | Zustand | 轻量、TS 友好 |
| 路由 | React Router v7 | 页面路由 |
| 后端 | Node.js + TypeScript + Express | REST API |
| WebSocket | ws | 实时双向通信 |
| SSH 连接 | ssh2 | 纯 JS SSH 客户端 |
| 本地存储 | SQLite (better-sqlite3) | 连接配置、密钥 |
| ORM | Drizzle ORM | 轻量类型安全 |
| 部署形态 | 纯 Web App (单用户) | 后续可 Tauri 包装 |

## 项目结构

```
webshell/
├── client/                        # React 前端
│   ├── src/
│   │   ├── components/
│   │   │   ├── Terminal/          # xterm.js 终端组件
│   │   │   ├── ConnectionPanel/   # 连接管理面板
│   │   │   ├── Layout/            # 侧栏 + 主区域布局
│   │   │   └── Settings/          # 设置页面
│   │   ├── stores/                # Zustand stores
│   │   │   ├── useConnectionStore.ts
│   │   │   ├── useTerminalStore.ts
│   │   │   └── useSettingsStore.ts
│   │   ├── hooks/                 # 自定义 hooks
│   │   ├── lib/                   # 工具函数
│   │   └── types/                 # 前端类型
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json
│
├── server/                        # Node.js 后端
│   ├── src/
│   │   ├── routes/                # REST API 路由
│   │   ├── ssh/                   # SSH 连接管理
│   │   │   ├── manager.ts         # SessionManager
│   │   │   ├── session.ts         # SSHSession 类
│   │   │   └── auth.ts            # 认证辅助
│   │   ├── ws/                    # WebSocket handler
│   │   ├── db/                    # SQLite + Drizzle
│   │   │   ├── schema.ts          # 表定义
│   │   │   └── index.ts           # 数据库初始化
│   │   ├── middleware/            # Express 中间件
│   │   └── types/                 # 后端类型
│   ├── package.json
│   └── tsconfig.json
│
├── shared/                        # 前后端共享类型
│   └── types.ts
├── package.json                   # npm workspaces root
└── drizzle.config.ts
```

## 前端架构

### 组件树

```
<App>
  └── <Layout>
        ├── <Sidebar>
        │     ├── <ConnectionGroup>
        │     └── <ConnectionItem>
        ├── <MainArea>
        │     ├── <TabBar>
        │     └── <TabPanel>
        │           └── <TerminalView>
        │                 ├── xterm.js 实例
        │                 └── <ConnectionStatusBar>
        └── <ConnectionDialog>
              └── <SSHConnectionForm>
```

### 页面路由

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | ConnectionManager | 连接列表，增删改查 |
| `/terminal/:id` | TerminalView | SSH 终端 (多标签) |
| `/settings` | Settings | 主题、字体、密钥管理 |

## 后端 API

### REST 接口

```
POST   /api/connections          # 创建连接
GET    /api/connections          # 列表
GET    /api/connections/:id      # 详情
PUT    /api/connections/:id      # 更新
DELETE /api/connections/:id      # 删除
POST   /api/connections/:id/test # 测试连接

POST   /api/keys                 # 导入 SSH 私钥
GET    /api/keys                 # 密钥列表
DELETE /api/keys/:id             # 删除密钥

GET    /api/settings             # 获取设置
PUT    /api/settings             # 更新设置
```

### WebSocket 协议

端点: `ws://host/terminal?connectionId=xxx`

**消息格式:**
- 客户端 → 服务端: 二进制帧 (键盘输入), JSON 控制帧 (resize/keepalive)
- 服务端 → 客户端: 二进制帧 (终端输出), JSON 事件帧 (connected/error/closed)

## 数据模型 (SQLite)

```sql
-- 连接配置
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER DEFAULT 22,
  username TEXT NOT NULL,
  auth_type TEXT NOT NULL,        -- 'password' | 'key'
  key_id TEXT REFERENCES ssh_keys(id),
  password_encrypted TEXT,        -- AES-256-GCM 加密
  group_name TEXT DEFAULT 'Default',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- SSH 密钥
CREATE TABLE ssh_keys (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  private_key_encrypted TEXT NOT NULL,  -- AES-256-GCM 加密
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 全局设置
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

## 安全设计

- 密码和私钥使用 `AES-256-GCM` 加密存储，密钥来自 `SERVER_SECRET`
- `SERVER_SECRET` 首次启动自动生成，写入 `.env`
- WebSocket 校验 connectionId 有效性
- 断开连接立即释放 SSH 会话和 PTY 资源
- 前端 LocalStorage 只存非敏感配置（主题、字体）

## 关键流程

### SSH 终端连接流程
1. 用户填写连接表单 → 保存到 SQLite
2. 前端创建 WebSocket 到 `/terminal?connectionId=xxx`
3. 后端读取连接配置 → ssh2 连接远程服务器
4. 成功 → 通知前端 → xterm.js 渲染
5. 键盘输入 → WebSocket 二进制帧 → ssh2 发送
6. 远程输出 → ssh2 接收 → WebSocket 二进制帧 → xterm.js 渲染

### 断线重连
1. WebSocket 断开 → 前端显示 "重新连接中..."
2. 后端 SSH 会话保持存活 (超时 60s)
3. 前端指数退避重试 (1s→2s→4s→8s→max30s)
4. 超时 → 后端关闭 SSH 会话

## V1 功能范围

- [x] SSH 连接 CRUD
- [x] SSH 终端 (xterm.js, 带 ANSI 色彩)
- [x] 多标签页
- [x] SSH 私钥管理
- [x] 暗色主题
- [x] 连接保活 / 断线重连
- [x] SQLite 持久化

## V2 待扩展

- [ ] MySQL 连接 (表浏览、SQL 查询、数据导出)
- [ ] 分组管理
- [ ] 搜索/过滤连接
- [ ] 亮色主题
- [ ] 会话日志
- [ ] 多用户支持
