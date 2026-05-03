# 宠物大富翁 + PetDigital 统一服务器

## 快速启动

```bash
cd Game/server
npm install
npm start
```

访问: http://localhost:3002

游戏页面: http://localhost:3002/monopoly.html

## 统一服务器功能

### 1. PetDigital 业务 API (原有功能)
- 用户注册/登录
- 宠物管理
- 照片分析/AI 生成
- 商品管理
- 订单系统
- 管理后台

### 2. 大富翁游戏 API
- `/monopoly/rooms` - 房间管理
- `/monopoly/games/:id` - 游戏状态
- `/monopoly/status` - 服务状态
- Socket.io - 实时多人同步

### 3. 游戏前端
- 独立页面: `/monopoly.html`
- 支持联机对战和离线单机
- 实时状态同步
- 60秒回合计时器
- 断线重连支持

### 4. 游戏核心功能
- 40格宠物主题棋盘
- 8种颜色地产组（棕、蓝、粉、橙、红、黄、绿、紫）
- 机会/命运卡系统
- 火车站、机场等交通设施
- 电力公司等公用事业
- 税务格子
- 监狱机制（连续3次相同点数入狱）
- 破产清算
- 最终排名结算

## 环境配置

使用项目根目录 `.env` 文件:

```env
# 游戏服务器端口
GAME_PORT=3002

# MySQL配置
DB_HOST=localhost
DB_PORT=3306
DB_NAME=mypet
DB_USER=root
DB_PASSWORD=your_password

# Redis配置（可选，用于游戏状态持久化）
REDIS_HOST=localhost
REDIS_PORT=6379
```

## 项目结构

```
Game/server/
├── src/server.js          # 统一服务器入口
├── services/
│   ├── dbConfig.js        # 数据库配置管理
│   ├── database.js        # MySQL 服务
│   ├── redisService.js    # Redis 缓存/游戏状态持久化
│   ├── roomService.js     # 房间管理（创建/加入/准备）
│   ├── gameEngine.js      # 游戏规则引擎（权威模式）
│   └── socketService.js   # Socket.io 实时通信
├── routes/api.js          # 游戏 API 路由
├── config/
│   ├── gameConfig.js      # 游戏配置常量
│   └── boardData.js       # 棋盘数据（40格）
└── docs/
    ├── 架构文档.md         # 详细架构说明
    └── TEST.md            # 测试说明书
```

## Socket.io 事件

### 客户端 → 服务器
| 事件 | 说明 | 参数 |
|------|------|------|
| `room:create` | 创建房间 | `{ roomName, maxPlayers }` |
| `room:join` | 加入房间 | `{ roomCode }` |
| `room:leave` | 离开房间 | `{}` |
| `room:ready` | 切换准备状态 | `{}` |
| `room:start` | 房主开始游戏 | `{}` |
| `game:roll-dice` | 掷骰子 | `{}` |
| `game:buy-property` | 购买地产 | `{ cellId }` |
| `game:skip-buy` | 放弃购买 | `{}` |
| `chat:send` | 发送聊天 | `{ message }` |
| `ping` | 心跳检测 | `{}` |

### 服务器 → 客户端
| 事件 | 说明 | 数据 |
|------|------|------|
| `room:joined` | 加入房间成功 | `{ room, playerIndex }` |
| `room:player-joined` | 玩家加入 | `{ playerId, playerName, player }` |
| `room:player-left` | 玩家离开 | `{ playerId, playerName, newHostId }` |
| `room:player-ready` | 准备状态变化 | `{ playerId, ready, canStart }` |
| `game:started` | 游戏开始 | `{ roomId, players, currentPlayer }` |
| `game:state` | 全量状态同步 | `{ gameState }` |
| `dice-rolled` | 骰子结果 | `{ dice, isDouble, total }` |
| `player-moved` | 玩家移动 | `{ playerId, from, to, path }` |
| `property-available` | 可购买地产 | `{ playerId, cell }` |
| `property-purchased` | 地产已购买 | `{ playerId, cellId, price }` |
| `rent-paid` | 租金支付 | `{ playerId, ownerId, amount }` |
| `chance-drawn` | 机会卡 | `{ playerId, card }` |
| `tax-paid` | 税收 | `{ playerId, cellName, amount }` |
| `player-jailed` | 入狱 | `{ playerId, forced }` |
| `jail-released` | 出狱 | `{ playerId, reason }` |
| `player-bankrupt` | 破产 | `{ playerId, playerName, creditorId }` |
| `turn-extra` | 额外回合 | `{ playerId, player }` |
| `turn-ended` | 回合结束 | `{ nextPlayerId, turn }` |
| `game-ended` | 游戏结束 | `{ winner, rankings, totalTurns }` |
| `chat:message` | 聊天消息 | `{ senderId, senderName, message }` |
| `player:disconnected` | 断线 | `{ playerId, playerName }` |
| `player:timeout` | 超时 | `{ playerId, playerName }` |

## 启动输出示例

```
╔═══════════════════════════════════════════════════════════════════════╗
║                                                                       ║
║          🐾 宠物大富翁 + 空间识宠 统一服务器 🐾                       ║
║                                                                       ║
║           服务地址: http://localhost:3002                               ║
║                                                                       ║
╠═══════════════════════════════════════════════════════════════════════╣
║  API 路由:                                                            ║
║    /api/*                  - PetDigital 业务 API                       ║
║    /monopoly/*             - 大富翁游戏 API                            ║
║    /monopoly.html          - 大富翁游戏页面                            ║
║                                                                       ║
╠═══════════════════════════════════════════════════════════════════════╣
║  Socket.io: ws://localhost:3002                                        ║
╚═══════════════════════════════════════════════════════════════════════╝
```

## 棋盘配置

| 格子ID | 名称 | 类型 | 价格/租金 |
|--------|------|------|----------|
| 0 | 起点 | 角落 | $0 |
| 1 | 宠物店 | 地产-棕 | $60 |
| 2 | 机会 | 机会 | - |
| 3 | 宠物诊所 | 地产-棕 | $60 |
| 4 | 宠物税 | 税务 | $100 |
| 5 | 火车站 | 交通 | $200 |
| 6 | 宠物超市 | 地产-蓝 | $100 |
| 7 | 命运 | 机会 | - |
| 8 | 宠物美容 | 地产-蓝 | $100 |
| 9 | 宠物乐园 | 地产-蓝 | $120 |
| 10 | 监狱 | 角落 | - |
| 11 | 水族馆 | 地产-粉 | $140 |
| 12 | 电力公司 | 公用 | $150 |
| 13 | 动物园 | 地产-粉 | $140 |
| 14 | 博物馆 | 地产-粉 | $160 |
| 15 | 火车站 | 交通 | $200 |
| 16 | 图书馆 | 地产-橙 | $180 |
| 17 | 机会 | 机会 | - |
| 18 | 学校 | 地产-橙 | $180 |
| 19 | 公园 | 地产-橙 | $200 |
| 20 | 免费停车 | 角落 | - |
| 21 | 赌场 | 地产-红 | $220 |
| 22 | 命运 | 机会 | - |
| 23 | 温泉 | 地产-红 | $220 |
| 24 | 酒店 | 地产-红 | $240 |
| 25 | 火车站 | 交通 | $200 |
| 26 | 医院 | 地产-黄 | $260 |
| 27 | 机会 | 机会 | - |
| 28 | 银行 | 地产-黄 | $260 |
| 29 | 购物中心 | 地产-黄 | $280 |
| 30 | 入狱 | 角落 | - |
| 31 | 体育馆 | 地产-绿 | $300 |
| 32 | 宠物咖啡厅 | 地产-绿 | $300 |
| 33 | 机会 | 机会 | - |
| 34 | 电视台 | 地产-绿 | $320 |
| 35 | 机场 | 交通 | $200 |
| 36 | 命运 | 机会 | - |
| 37 | 游乐园 | 地产-紫 | $350 |
| 38 | 豪华税 | 税务 | $200 |
| 39 | 海景别墅 | 地产-紫 | $400 |

## 测试

详细测试说明请查看 [TEST.md](./docs/TEST.md)
