# NexPet — 宠物数字穿搭平台

## 项目概述

NexPet 是一个宠物数字穿搭平台，包含社交功能、大富翁风格多人游戏和像素宠物模块。平台支持用户管理宠物档案、生成 AI 驱动的数字头像、购买虚拟宠物服饰，以及与其他用户进行在线大富翁游戏。

## 环境准备与开发

```bash
# 1. 安装依赖
npm install

# 2. 初始化数据库（需要 MySQL 运行中）
npm run init-db

# 3. 启动服务器（默认运行在 3001 端口）
npm start

# 后台运行（pm2）
pm2 start js/server.js --name NexPet

# 重启
pm2 restart NexPet
```

## 环境配置

复制 `.env` 文件，配置以下内容：

- MySQL: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
- Redis: `REDIS_HOST`, `REDIS_PORT` — 可选，不可用时自动回退到内存模式
- 服务器端口: `PORT` (默认: 3001)
- DeepSeek API: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`
- 豆包 AI: `API_HOST` — 公网可访问地址（豆包图生图需要）

## 架构

### 后端 — 单进程 Node.js 原生 HTTP 服务器

- 服务器使用 Node.js 原生 `http` 模块（非 Express）
- Socket.io 复用同一 HTTP 服务器
- MySQL 连接池 + Redis 缓存（可选）

**API 路由前缀及对应模块：**

| 前缀 | 模块 | 说明 |
|------|------|------|
| `/api/*` | `js/server.js` 内联路由 | 主业务 API (认证、用户、宠物、订单等) |
| `/api/social/*` | `js/social-api.js` | 社交功能 (帖子、评论、关注、私信) |
| `/api/admin/*` | `js/admin.js` | 管理后台 API |
| `/api/pixelpet/*` | `pixelPet/server/pixelPetApi.js` | 像素宠物 AI 生成 |
| `/monopoly/*` | `js/server.js` 内联 + Game 模块 | 大富翁游戏 HTTP API、游戏历史 |

### 数据库 (MySQL)

核心表: `users`, `pets`, `orders`, `order_items`, `photos`, `products`, `merchants`, `ai_generated_images`

社交表: `social_posts`, `social_likes`, `social_comments`, `social_follows`, `social_messages`, `social_notifications`, `social_bookmarks`, `social_hashtags`

游戏表: `game_history`, `player_stats`, `monopoly_rooms`

`init-db.sql` 包含建库建表脚本。

### 前端页面

- `index.html` — 首页
- `login.html` / `register.html` / `LostPw.html` — 认证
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

### 前端技术栈

- **Vue 3** (CDN 引入，无需构建)
- **Tailwind CSS** (通过 CDN 加载)
- **GSAP** / **Motion-V** 动画
- **@vueuse/core** Vue 组合式工具集
- **simplex-noise** 噪声生成

## 端口配置

默认端口: **3001**

## 主要依赖

- **mysql2** — MySQL 连接池
- **socket.io** — WebSocket 实时通信
- **redis** — 游戏状态持久化（可选）
- **multer** — 文件上传
- **uuid** — ID 生成
- **node-fetch** — HTTP 请求 (AI API 调用)

## 游戏系统

大富翁游戏采用权威服务器模型：

1. 所有游戏逻辑在服务端 `gameEngine.js` 运行
2. 客户端通过 Socket.io 发送操作，服务器广播状态变更
3. Redis 存储房间/游戏状态; MySQL 持久化已完成游戏
4. 房间在 10 分钟无活动后自动过期
5. 回合超时 60 秒
6. 起始资金 1500，棋盘 40 格
