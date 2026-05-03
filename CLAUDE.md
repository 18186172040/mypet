# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 在此代码库中工作时提供指导。

## 项目概述

NexPet 是一个宠物数字穿搭平台，包含社交功能、大富翁风格多人游戏和像素宠物模块。平台支持用户管理宠物档案、生成 AI 驱动的数字头像、购买虚拟宠物服饰，以及与其他用户进行在线大富翁游戏。

## 命令

### 环境准备与开发

```bash
# 1. 安装依赖
npm install

# 2. 初始化数据库（需要 MySQL 运行中）
npm run init-db
# 等同于: mysql -u root -p < init-db.sql

# 3. 启动服务器（默认运行在 3001 端口）
npm start
# 等同于: node js/server.js

# 后台运行（pm2）
pm2 start js/server.js --name NexPet

# 重启
pm2 restart NexPet
```

### 环境配置

复制 `.env` 文件，配置以下内容：

- MySQL: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- Redis: `REDIS_HOST`, `REDIS_PORT` — 可选，不可用时自动回退到内存模式
- 服务器端口: `PORT` (默认: 3001)
- DeepSeek API: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`
- 豆包 AI: `API_HOST` — 公网可访问地址（豆包图生图需要）

⚠️ **严重安全警告**: 以下文件包含明文 API 密钥，且已被提交到版本控制：
- `api.txt` — 纯文本 DeepSeek API 密钥
- `js/config.js` — 前端可访问的 DeepSeek API 密钥
- `.env` — 数据库密码和 API 密钥（虽在 .gitignore 中但已被追踪）

在生产环境部署前，必须轮换所有已泄露的密钥，并将 `.env` 从 Git 历史中清除。

## 架构

### 后端 — 单进程 Node.js 原生 HTTP 服务器

服务器使用 Node.js 原生 `http` 模块（非 Express），所有路由在 `js/server.js` 中通过字符串匹配 + 正则处理。Socket.io 复用同一 HTTP 服务器。

⚠️ 注意：`server.js` 手动解析 `.env` 文件（第 15-30 行），未使用 `dotenv` 包（尽管 `dotenv` 在 `package.json` 依赖中）。

**服务器启动流程（6 步）:**

1. MySQL 连接池初始化 (`js/db.js`)
2. 大富翁游戏数据库初始化 (`Game/server/services/database.js`)
3. Redis 缓存初始化 (`Game/server/services/redisService.js`)
4. Socket.io 初始化
5. 游戏引擎初始化 (注入 Socket.io 引用)
6. 房间定期清理任务启动 (10 分钟无活动过期)

**API 路由前缀及对应模块:**

| 前缀 | 模块 | 说明 |
|------|------|------|
| `/api/*` | `js/server.js` 内联路由 | 主业务 API (认证、用户、宠物、订单等) |
| `/api/social/*` | `js/social-api.js` | 社交功能 (帖子、评论、关注、私信) |
| `/api/admin/*` | `js/admin.js` | 管理后台 API |
| `/api/pixelpet/*` | `pixelPet/server/pixelPetApi.js` | 像素宠物 AI 生成 |
| `/monopoly/*` | `js/server.js` 内联 + Game 模块 | 大富翁游戏 HTTP API、游戏历史 |

**请求处理辅助函数** (`js/server.js` 第 86-124 行):

- `sendJson(res, statusCode, data)` — 统一 JSON 响应
- `parseBody(req)` — 异步解析请求体 (JSON)
- `corsMiddleware(req, res)` — CORS 处理 (返回 `true` 表示 OPTIONS 预检已处理)
- `serveStaticFile(req, res, filePath)` — 静态文件服务

**关键模块:**

```
js/
├── server.js        # 主 HTTP + Socket.io 服务器，所有路由注册
├── db.js            # MySQL 连接池 (mysql2/promise)，单例模式
├── config.js        # 前端注入配置 (API_PORT, DeepSeek API 密钥) — 含硬编码密钥！
├── auth.js          # 前端认证模块 (localStorage token 管理，Auth 全局对象)
├── login.js         # 登录/登出/令牌验证
├── register.js      # 用户注册
├── user.js          # 用户档案
├── pet.js           # 宠物 CRUD
├── photo.js         # 照片上传、AI 分析、AI 图像生成、豆包生成
├── orderManager.js  # 订单处理 (含商家订单状态管理)
├── products.js      # 商品与商家管理
├── userManager.js   # 管理员用户管理
├── admin.js         # 管理后台 (Dashboard、用户/商品/订单/宠物/图片/游戏/社交管理)
└── social-api.js    # 社交功能 (帖子/点赞/评论/关注/私信/通知/收藏/话题/用户搜索)

Game/server/
├── services/
│   ├── database.js     # 游戏专用 MySQL (含 game_history 表)
│   ├── redisService.js # Redis 缓存 (不可用时回退内存)
│   ├── roomService.js  # 房间生命周期 (创建/加入/离开/解散/定期清理)
│   ├── gameEngine.js   # 大富翁逻辑 (骰子/购买房产/租金/破产)
│   └── socketService.js # Socket.io 事件分发
├── config/
│   ├── gameConfig.js   # 游戏常量 (起始金额 1500, 回合超时 60s)
│   └── boardData.js    # 40 格棋盘 (22 处房产, 4 火车站, 机会/命运格等)
├── src/                # 游戏服务端入口 (config.js, api.js)
└── routes/             # 游戏路由模块（当前为空）

pixelPet/
├── server/pixelPetApi.js  # 像素宠物 API (AI 决策/创建/记忆/交互/重新生成)
├── js/pixelPet.js          # 前端像素宠物逻辑
└── pixel.html              # 像素宠物页面
```

### 数据库 (MySQL — mypet)

核心表: `users`, `pets`, `orders`, `order_items`, `photos`, `products`, `merchants`, `ai_generated_images`

社交表: `social_posts`, `social_likes`, `social_comments`, `social_follows`, `social_messages`, `social_notifications`, `social_bookmarks`, `social_hashtags`

游戏表: `game_history`, `player_stats`, `monopoly_rooms`

`init-db.sql` 包含建库建表脚本。密码使用 SHA256 存储 (`SHA2(?, 256)`)。

### 前端页面

- `index.html` — 首页
- `login.html` / `register.html` / `LostPw.html` — 认证 (登录/注册/忘记密码)
- `user.html` — 用户档案管理
- `pet.html` — 宠物档案管理
- `mall.html` — 宠物服饰商城
- `modeling.html` — 3D 建模/数字头像创建
- `ai-center.html` — AI 图像生成中心
- `social.html` — 社交动态
- `merchant.html` — 商户后台
- `admin.html` — 管理面板
- `Game/monopoly.html` — 大富翁游戏
- `pixelPet/pixel.html` — 像素宠物

### 前端通信

前端通过 `window.Auth` 全局模块管理认证状态：

- `Auth.isLoggedIn()` — 检查登录状态
- `Auth.getToken()` — 获取 Bearer token
- `Auth.getUserPetInfo()` — 获取当前用户 + 主宠信息
- `Auth.loginSuccess(userData, token)` — 登录成功后调用，触发全局 `petdigital_authchange` 事件
- `Auth.logout()` — 退出登录
- `Auth.onAuthChange(callback)` — 监听认证状态变化
- `Auth.loadUserPets()` — 从 API 加载宠物列表

API 地址自动检测: 本地环境使用 `http://localhost:3001/api`，生产环境使用 `{protocol}://{host}/api`。

### 前端技术栈

- **Vue 3** (CDN 引入，无需构建)
- **Tailwind CSS** (通过 CDN `cdn.tailwindcss.com` 加载，非构建时编译)
- **GSAP** 动画库
- **Motion-V** 动画
- **@vueuse/core** Vue 组合式工具集
- **simplex-noise** 噪声生成（像素宠物用）

## 端口配置

默认端口: **3001** (`js/config.js` 中的 `window.API_PORT` 和 `.env` 中的 `PORT`)

⚠️ 注意: README.md 和 DEPLOY.md 中的配置引用的是旧端口 3000，且 README.md 描述的是早期文件存储架构（已废弃）。Nginx 反向代理时请确认 `proxy_pass` 端口与 `.env` 中的 `PORT` 一致（当前为 3001）。

## 主要依赖

- **mysql2** — MySQL 连接池
- **socket.io** — WebSocket 实时通信 (游戏)
- **redis** — 游戏状态持久化 (可选，不可用时回退内存)
- **multer** — 文件上传
- **uuid** — ID 生成
- **node-fetch** — HTTP 请求 (AI API 调用)
- **dotenv** — 环境变量加载（已安装但 server.js 手动解析 .env，未实际使用）
- **vue** — 前端框架 (CDN)
- **tailwindcss** — CSS 框架 (CDN 加载)
- **gsap** / **motion-v** — 动画
- **simplex-noise** — 噪声生成
- **@vueuse/core** — Vue 组合式工具

## 游戏系统

大富翁游戏采用权威服务器模型：

1. 所有游戏逻辑在服务端 `gameEngine.js` 运行
2. 客户端通过 Socket.io 发送操作，服务器广播状态变更
3. Redis 存储房间/游戏状态; MySQL 持久化已完成游戏
4. 房间在 10 分钟无活动后自动过期
5. 回合超时 60 秒 (`gameConfig.js`)
6. 起始资金 1500，棋盘 40 格

## 语言规范

- 所有对话回复、总结、解释内容，必须使用简体中文
- 代码注释、提交信息、文档内容，统一使用简体中文
- 除非用户明确要求，否则不要使用英文回复
