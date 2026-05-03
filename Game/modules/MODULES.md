# 宠物大富翁 - 模块化改造说明文档

> 本文档详细说明了宠物大富翁游戏重构为模块化架构的设计决策、模块结构和自定义规则指南。

## 📁 目录结构

```
Game/
├── monopoly.html          # 主入口文件（整合所有模块）
└── modules/              # 模块化后的独立文件
    ├── config.js         # 游戏配置（规则定义）
    ├── auth.js           # 认证模块
    ├── socket.js         # Socket.io 通信
    ├── game-state.js     # 游戏状态管理
    ├── board.js          # 棋盘渲染
    ├── dice.js           # 骰子逻辑
    ├── property.js       # 地产管理
    ├── auction.js        # 拍卖系统
    ├── trade.js          # 交易系统
    ├── ui.js             # UI 更新
    ├── modals.js         # 弹窗管理
    ├── room.js           # 房间管理
    ├── events.js         # 事件处理
    ├── styles.css        # 样式参考
    └── MODULES.md        # 本文档
```

---

## 🎮 模块详解

### 1. config.js - 游戏配置 ⚙️

**用途**: 集中管理游戏的所有可配置参数，便于调整游戏平衡性。

**核心配置项**:

#### 1.1 基础游戏参数
```javascript
START_MONEY: 1500,        // 玩家初始资金
PASS_MONEY: 200,          // 经过起点获得的奖励
JAIL_FINE: 50,            // 入狱保释金
BOARD_SIZE: 41,            // 棋盘格子总数
JAIL_MAX_TURNS: 3,        // 最大入狱回合数
MAX_DOUBLE_ROLLS: 3,      // 连续双数最大次数
```

#### 1.2 骰子配置
```javascript
DICE: {
    MIN: 1,              // 最小点数
    MAX: 6,              // 最大点数
    COUNT: 2             // 骰子数量
}
```

#### 1.3 建筑配置
```javascript
BUILDING: {
    SELL_PRICE_RATIO: 0.5,        // 房屋卖出价格比例
    MORTGAGE_VALUE_RATIO: 0.5,     // 抵押价值比例
    UNMORTGAGE_COST_RATIO: 0.55,   // 解除抵押费用比例
}
```

#### 1.4 税率配置
```javascript
TAX: {
    PET_TAX: 100,         // 普通宠物税
    LUXURY_TAX: 200       // 豪华税
}
```

#### 1.5 公共设施租金
```javascript
UTILITY: {
    SINGLE_RENT_MULTIPLIER: 4,     // 拥有1个公共设施时租金倍数
    DOUBLE_RENT_MULTIPLIER: 10    // 拥有2个公共设施时租金倍数
}
```

#### 1.6 交通设施租金
```javascript
STATION: {
    RENT_BY_COUNT: [25, 50, 100, 200]  // 根据拥有站点数量的租金
}
```

**自定义规则示例**:
```javascript
// 示例：降低初始资金，加快游戏节奏
START_MONEY: 1000,

// 示例：提高豪华税，增加税收压力
TAX: {
    PET_TAX: 150,
    LUXURY_TAX: 300
}

// 示例：修改公共设施租金
UTILITY: {
    SINGLE_RENT_MULTIPLIER: 5,
    DOUBLE_RENT_MULTIPLIER: 12
}
```

---

### 2. BOARD - 棋盘定义 📋

**用途**: 定义棋盘上的40个格子及其属性。

**格子属性说明**:
| 属性 | 类型 | 说明 |
|------|------|------|
| `id` | number | 格子ID (0-40) |
| `name` | string | 格子名称 |
| `type` | string | 格子类型 |
| `color` | string | 颜色组 |
| `price` | number | 购买价格 |
| `housePrice` | number | 房屋建造价格 |
| `rent` | array | 租金表 |
| `action` | string | 特殊动作 |

**格子类型**:
- `corner`: 角落格子（起点、监狱、免费停车）
- `land`: 可购买土地
- `chance`: 机会卡
- `destiny`: 命运卡
- `tax`: 税务格子
- `station`: 交通站点
- `utility`: 公共设施

**颜色分组 (COLOR_GROUPS)**:
| 颜色 | 格子数 | 位置 |
|------|--------|------|
| brown | 2 | [1, 3] |
| blue | 3 | [6, 8, 9] |
| pink | 3 | [11, 13, 14] |
| orange | 3 | [16, 18, 19] |
| red | 3 | [21, 23, 24] |
| yellow | 3 | [26, 28, 29] |
| green | 3 | [31, 32, 34] |
| purple | 2 | [37, 39] |

**自定义棋盘示例**:
```javascript
// 示例：添加新地产
{ id: 40, name: "宠物SPA", type: "land", color: "purple", price: 450, housePrice: 250, rent: [45, 225, 675, 1400, 1800, 2200] }

// 示例：修改现有地产价格
{ id: 1, name: "宠物店", type: "land", color: "brown", price: 80, housePrice: 40, rent: [4, 20, 60, 180, 320, 500] }
```

---

### 3. CHANCE_CARDS / DESTINY_CARDS - 卡片事件 🎴

**机会卡示例**:
```javascript
CHANCE_CARDS: [
    { text: "恭喜发财！获得 $100 奖金！", money: 100, type: 'good' },
    { text: "交通违规，罚款 $50", money: -50, type: 'bad' },
    // ...更多卡片
]
```

**自定义卡片示例**:
```javascript
// 示例：添加特殊卡片
{ text: "双倍租金！某玩家租金翻倍", effect: 'double_rent', type: 'neutral' }
```

---

### 4. 模块依赖关系 🔗

```
                    ┌─────────────┐
                    │   config   │  (配置层 - 底层)
                    └──────┬──────┘
                           │
              ┌────────────┴────────────┐
              │                         │
        ┌─────┴─────┐           ┌──────┴──────┐
        │   auth    │           │ game-state  │
        └─────┬─────┘           └──────┬──────┘
              │                         │
              │    ┌───────────────────┘
              │    │
        ┌─────┴─────┴────────┐
        │       socket         │  (通信层)
        └─────┬─────┬─────────┘
              │     │
    ┌─────────┼─────┼──────────┐
    │         │     │          │
┌───┴───┐ ┌───┴───┐ │    ┌───┴────┐
│ board │ │ dice  │ │    │ events │
└───┬───┘ └───┬───┘ │    └────────┘
    │         │       │
    │    ┌───┴───────┴────┐
    │    │                 │
┌───┴────┴───┐    ┌───────┴──────┐
│  property   │    │     ui      │
└──────┬──────┘    └──────┬─────┘
       │                   │
       │              ┌───┴─────┐
       │              │ modals  │
       │              └────┬────┘
       │                   │
       │    ┌──────────────┤
       │    │              │
┌──────┴────┴──┐  ┌──────┴──────┐
│    auction    │  │   trade    │
└───────────────┘  └──────┬─────┘
                           │
                    ┌──────┴──────┐
                    │    room     │
                    └─────────────┘
```

---

### 5. 模块职责表 📊

| 模块 | 职责 | 导出的主要功能 |
|------|------|---------------|
| `config.js` | 游戏配置常量 | `GameConfig`, `BOARD`, `COLOR_GROUPS` |
| `auth.js` | 用户认证 | `getUserPetInfo()`, `isUserLoggedIn()` |
| `socket.js` | Socket.io通信 | `init()`, `emit()`, `isConnected()` |
| `game-state.js` | 状态管理 | `getState()`, `update()`, `addLog()` |
| `board.js` | 棋盘渲染 | `initBoard()`, `renderAllPieces()` |
| `dice.js` | 骰子控制 | `roll()`, `updateRollButtonState()` |
| `property.js` | 地产管理 | `buyProperty()`, `upgradeHouse()` |
| `auction.js` | 拍卖系统 | `placeBid()`, `showAuctionModal()` |
| `trade.js` | 交易系统 | `confirmTrade()`, `acceptTrade()` |
| `ui.js` | UI更新 | `updateUI()`, `addLog()`, `showWinner()` |
| `modals.js` | 弹窗管理 | `showRules()`, `showEventModal()` |
| `room.js` | 房间管理 | `createRoom()`, `joinRoom()` |
| `events.js` | 事件处理 | `handleTurnEnded()`, `handleDiceRolled()` |

---

## 🎯 自定义规则指南

### 场景1: 调整游戏节奏

**目标**: 加快或减慢游戏进程

```javascript
// 加快游戏 - 降低初始资金
START_MONEY: 1000,        // 从1500降到1000

// 加快游戏 - 提高起点奖励
PASS_MONEY: 300,         // 从200提高到300

// 减慢游戏 - 提高地产价格
{ id: 1, name: "宠物店", price: 100 },  // 从60提高到100
```

### 场景2: 调整难度

**目标**: 让游戏更难或更容易

```javascript
// 更容易 - 降低税收
TAX: {
    PET_TAX: 50,         // 从100降到50
    LUXURY_TAX: 100      // 从200降到100
}

// 更容易 - 提高租金
{ id: 1, rent: [4, 20, 60, 180, 320, 500] },  // 所有租金翻倍

// 更难 - 增加入狱惩罚
JAIL_FINE: 100,          // 从50提高到100
JAIL_MAX_TURNS: 2,       // 从3降到2
```

### 场景3: 添加新地产

**目标**: 在棋盘上添加自定义地产

```javascript
// 在BOARD数组末尾添加
{ id: 40, name: "宠物SPA", type: "land", color: "purple", price: 450, housePrice: 250, rent: [45, 225, 675, 1400, 1800, 2200] }

// 同时更新颜色分组
COLOR_GROUPS = {
    purple: { count: 3, positions: [37, 39, 40] }  // 添加位置40
}
```

### 场景4: 添加新机会卡

**目标**: 增加随机事件

```javascript
CHANCE_CARDS.push(
    { text: "宠物比赛获奖！获得 $150", money: 150, type: 'good' },
    { text: "宠物用品店大促销，花费 $80", money: -80, type: 'bad' },
    { text: "获得神秘礼物，价值 $100", money: 100, type: 'good' }
);
```

### 场景5: 自定义交易规则

**目标**: 调整交易参数

```javascript
PURCHASE: {
    MODAL_TIMEOUT: 60000,     // 购买超时从30秒改为60秒
    AUTO_AUCTION: true,       // 是否自动拍卖
    AUCTION_START_RATIO: 0.4, // 拍卖起拍价比例
    AUCTION_MIN_INCREMENT: 20,// 最低加价从10改为20
}
```

---

## 🔧 整合使用

如需使用模块化版本，在HTML中按以下顺序引入：

```html
<!-- 1. 配置文件（必须最先加载） -->
<script src="modules/config.js"></script>

<!-- 2. 核心模块 -->
<script src="modules/auth.js"></script>
<script src="modules/game-state.js"></script>

<!-- 3. 通信模块 -->
<script src="modules/socket.js"></script>

<!-- 4. 功能模块 -->
<script src="modules/board.js"></script>
<script src="modules/dice.js"></script>
<script src="modules/property.js"></script>
<script src="modules/auction.js"></script>
<script src="modules/trade.js"></script>

<!-- 5. UI模块 -->
<script src="modules/ui.js"></script>
<script src="modules/modals.js"></script>

<!-- 6. 业务模块 -->
<script src="modules/room.js"></script>
<script src="modules/events.js"></script>

<!-- 7. 主程序（在所有模块之后） -->
<script src="main.js"></script>
```

---

## 📝 版本历史

| 版本 | 日期 | 说明 |
|------|------|------|
| 1.0.0 | 2026-04-19 | 初始模块化改造 |
| 1.1.0 | 2026-04-19 | 新增自定义规则指南 |

---

## 🤝 贡献指南

1. 修改 `config.js` 中的配置时请参考本文档的配置项说明
2. 添加新地产时需要同步更新 `COLOR_GROUPS`
3. 所有配置修改后请在本地测试验证
4. 如需添加新模块，请遵循现有的模块结构

---

**作者**: 宠物大富翁开发团队
**最后更新**: 2026-04-19
