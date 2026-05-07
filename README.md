# NexPet — 宠物数字穿搭平台

## 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 初始化数据库（需要 MySQL 运行中）
npm run init-db

# 3. 启动服务器（默认运行在 3001 端口）
npm start
```

## 功能说明

### 核心功能
- 用户认证（注册/登录/找回密码）
- 宠物档案管理
- AI 图像生成中心
- 社交动态（帖子/评论/关注/私信）
- 大富翁风格多人游戏
- 像素宠物模块
- 宠物服饰商城
- 商家后台管理
- 管理面板

### 后端 API 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/register` | POST | 用户注册 |
| `/api/login` | POST | 用户登录 |
| `/api/orders` | POST | 创建订单 |
| `/api/orders` | GET | 获取用户订单列表 |
| `/api/health` | GET | 服务器健康检查 |

## 技术架构

- 后端：Node.js 原生 HTTP 服务器 + Socket.io
- 数据库：MySQL + Redis（可选）
- 前端：Vue 3 + Tailwind CSS（CDN 引入）

## 端口配置

默认端口：**3001**

环境变量通过 `.env` 文件配置（参考 `.env.example`）。
