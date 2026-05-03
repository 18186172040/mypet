# 宠物大富翁联机对战 - 测试说明书

## 一、环境准备

### 1.1 系统要求
- Node.js >= 14.0.0
- MySQL >= 8.0
- Redis >= 6.0 (可选，支持持久化)

### 1.2 安装依赖
```bash
cd Game/server
npm install
```

### 1.3 数据库初始化
```bash
# 在MySQL中创建数据库
mysql -u root -p < Game/server/sql/init-database.sql
```

### 1.4 配置环境变量
在项目根目录创建 `.env` 文件：
```env
# 游戏服务器端口
GAME_PORT=3002

# MySQL配置
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=mypet

# Redis配置（可选）
REDIS_HOST=localhost
REDIS_PORT=6379
# REDIS_PASSWORD=your_password

# Node环境
NODE_ENV=development
```

## 二、启动服务器

```bash
cd Game/server
npm start
# 或使用nodemon（开发模式）
npx nodemon src/server.js
```

**预期输出：**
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

## 三、功能测试场景

### 3.1 单机模式测试（离线模式）

**步骤：**
1. 打开浏览器访问 `http://localhost:3002/monopoly.html`
2. 页面加载后自动进入离线模式
3. 点击"创建房间"按钮
4. 输入房间名称（可选）
5. 点击"开始游戏"
6. AI玩家自动加入并开始游戏

**验证点：**
- ✅ 棋盘正确显示40个格子
- ✅ 4个玩家棋子显示在起点
- ✅ 点击"掷骰子"按钮，骰子动画正常
- ✅ 棋子沿棋盘移动
- ✅ 到达格子后显示购买/事件弹窗
- ✅ AI玩家自动掷骰并行动
- ✅ 游戏结束显示胜利者

---

### 3.2 联机模式测试（2人游戏）

**前置条件：** 打开两个浏览器窗口（或一个Chrome、一个Firefox）

#### 步骤1：玩家A创建房间
1. 在窗口A打开 `http://localhost:3002/monopoly.html`
2. 点击"创建房间"
3. 输入昵称（如"小明"）
4. 记录显示的**房间码**（例如：`ABCD`）

#### 步骤2：玩家B加入房间
1. 在窗口B打开 `http://localhost:3002/monopoly.html`
2. 在"加入房间"输入框中输入房间码 `ABCD`
3. 点击"加入"
4. 输入昵称（如"小红"）

**验证点：**
- ✅ 双方都显示"加入房间成功！"聊天消息
- ✅ 等待页面显示2名玩家
- ✅ 房间码正确显示
- ✅ 玩家B能看到玩家A的头像

#### 步骤3：准备并开始游戏
1. 双方点击"准备"按钮
2. 验证按钮状态变为"已准备"（绿色勾号）
3. 房主（玩家A）的"开始游戏"按钮变亮
4. 玩家A点击"开始游戏"

**验证点：**
- ✅ 聊天窗口显示"🎮 游戏开始！"
- ✅ 双方进入游戏页面
- ✅ 棋盘正确渲染
- ✅ 当前玩家（玩家A）的掷骰按钮可用

#### 步骤4：游戏流程测试
1. 玩家A点击"掷骰子"
2. 等待移动和事件处理
3. 玩家B回合时，窗口B的掷骰按钮可用

**验证点：**
- ✅ 骰子显示正确的点数
- ✅ 玩家棋子沿路径移动（动画）
- ✅ 日志显示移动信息
- ✅ 到达地产格子显示购买弹窗
- ✅ 购买后地产显示所有者颜色条
- ✅ 经过起点获得$200
- ✅ 机会卡事件正常弹窗
- ✅ 回合自动切换
- ✅ 60秒回合计时器工作正常

---

### 3.3 联机模式测试（4人游戏）

**步骤：**
1. 玩家A创建房间（如上）
2. 玩家B、C、D依次加入
3. 全部准备后开始游戏

**验证点：**
- ✅ 4名玩家正确显示
- ✅ 棋子位置错开显示（偏移布局）
- ✅ 回合顺序正确（0→1→2→3→0）
- ✅ 多人同时在线无卡顿

---

### 3.4 特殊格子测试

| 格子类型 | 测试步骤 | 预期结果 |
|---------|---------|---------|
| **起点** | 移动到格子0 | 显示"停留在起点"，回合结束 |
| **监狱（路过）** | 移动到格子10 | 显示"路过监狱"，回合结束 |
| **入狱** | 掷出3次相同点数 或 走到格子30 | 棋子移入监狱，显示入狱提示 |
| **免费停车** | 移动到格子20 | 显示"休息"，回合结束 |
| **机会/命运** | 移动到机会格子（2,7,17,27,33,36） | 随机抽取一张卡，执行效果 |
| **税务** | 移动到格子4或38 | 扣除相应金额 |
| **地产购买** | 移动到无人地产 | 弹出购买确认框 |
| **支付租金** | 移动到他人地产 | 自动扣款，所有者获得租金 |

---

### 3.5 断线重连测试

**步骤：**
1. 2人游戏中，玩家A断开网络（关闭浏览器或断网）
2. 观察玩家B的界面

**验证点：**
- ✅ 玩家B看到"⚠️ 玩家A断线了"提示
- ✅ 玩家A的棋子变为半透明或灰色
- ✅ 30秒后（配置项），玩家A自动超时
- ✅ 玩家A的回合自动跳过
- ✅ 如果玩家A在断线前重连（刷新页面），可以继续游戏

---

### 3.6 房间管理测试

#### 3.6.1 解散房间
**步骤：**
1. 房主在等待页面点击"解散房间"
2. 确认解散

**验证点：**
- ✅ 所有玩家返回大厅
- ✅ 房间从列表移除
- ✅ 聊天显示解散提示

#### 3.6.2 离开房间
**步骤：**
1. 非房主玩家点击"离开房间"

**验证点：**
- ✅ 该玩家返回大厅
- ✅ 房间玩家数减少
- ✅ 若房主离开，房主自动转移给第一个玩家

#### 3.6.3 房间列表刷新
**步骤：**
1. 创建多个房间
2. 刷新大厅页面

**验证点：**
- ✅ 房间列表正确显示
- ✅ 显示房间名、房间码、玩家数/最大玩家数
- ✅ 状态标签正确（等待中/游戏中）
- ✅ "加入"按钮在游戏进行中时禁用

---

### 3.7 API接口测试

使用 `curl` 或 Postman 测试：

```bash
# 1. 健康检查
curl http://localhost:3002/api/health

# 2. 获取房间列表
curl http://localhost:3002/monopoly/rooms

# 3. 获取房间详情
curl http://localhost:3002/monopoly/rooms/TEST

# 4. 创建房间（API）
curl -X POST http://localhost:3002/monopoly/rooms \
  -H "Content-Type: application/json" \
  -d '{"hostId":"test","hostName":"测试","roomName":"API测试","maxPlayers":4}'

# 5. 加入房间
curl -X POST http://localhost:3002/monopoly/rooms/ABCD/join \
  -H "Content-Type: application/json" \
  -d '{"playerId":"player2","playerName":"玩家2"}'

# 6. 获取游戏状态
curl http://localhost:3002/monopoly/games/ROOM_ID

# 7. 掷骰子
curl -X POST http://localhost:3002/monopoly/games/ROOM_ID/roll \
  -H "Content-Type: application/json" \
  -d '{"playerId":"player1"}'

# 8. 购买地产
curl -X POST http://localhost:3002/monopoly/games/ROOM_ID/buy \
  -H "Content-Type: application/json" \
  -d '{"playerId":"player1","cellId":1}'

# 9. 服务状态
curl http://localhost:3002/monopoly/status
```

**预期响应格式：**
```json
{
  "success": true,
  "data": { ... }
}
```

---

### 3.8 边界情况测试

| 场景 | 测试步骤 | 预期结果 |
|------|---------|---------|
| **重复掷骰** | 已掷骰后再次点击 | 提示"已经掷过骰子" |
| **非当前玩家操作** | 玩家B在玩家A回合掷骰 | 提示"当前不是你的回合" |
| **金钱不足购买** | 余额<$地产价格时走到地产 | 提示"金钱不足"，自动跳过 |
| **破产** | 租金/税收导致金钱≤0 | 显示破产，移出游戏 |
| **只剩1人** | 其他3人破产 | 立即显示胜利者 |
| **快速连续点击** | 快速点击掷骰按钮 | 按钮禁用，防止重复提交 |

---

### 3.9 性能测试

**使用Apache Bench（ab）进行压力测试：**

```bash
# 测试静态页面加载
ab -n 100 -c 10 http://localhost:3002/monopoly.html

# 测试API响应
ab -n 1000 -c 50 http://localhost:3002/monopoly/rooms

# 测试游戏状态查询
ab -n 500 -c 20 http://localhost:3002/monopoly/games/TEST
```

**关注指标：**
- 响应时间 < 100ms
- 错误率 < 1%
- 并发连接正常

---

### 3.10 数据一致性测试

**步骤：**
1. 4人游戏中，记录玩家A的初始余额（$1500）
2. 玩家A走到"税务"格子（$200）
3. 检查玩家A余额变为$1300
4. 检查所有客户端余额一致

**验证点：**
- ✅ 所有客户端显示相同余额
- ✅ 地产所有权同步
- ✅ 位置同步
- ✅ 回合索引同步

---

## 四、调试技巧

### 4.1 查看服务器日志
```bash
# 实时查看日志
tail -f logs/game.log

# 或直接查看控制台输出（开发模式）
# 所有操作都会打印详细日志
```

### 4.2 浏览器调试
1. 打开开发者工具（F12）
2. 查看Console标签 - Socket连接日志
3. 查看Network标签 - WebSocket帧
4. 查看Application标签 - LocalStorage（如有）

### 4.3 Redis调试
```bash
# 连接Redis
redis-cli

# 查看所有游戏房间
KEYS room:*

# 查看特定房间
GET room:ROOM_ID

# 查看游戏状态
GET game:ROOM_ID

# 清空所有数据（重置）
FLUSHDB
```

### 4.4 查看数据库
```bash
mysql -u root -p mypet

# 查看游戏记录表
SELECT * FROM game_records ORDER BY created_at DESC LIMIT 10;

# 查看房间统计
SELECT * FROM rooms;
```

---

## 五、常见问题排查

| 问题 | 可能原因 | 解决方案 |
|------|---------|---------|
| 无法连接Socket | 端口3002被占用 | `netstat -ano \| findstr :3002` 结束占用进程 |
| 创建房间失败 | Redis未启动 | 启动Redis: `redis-server` |
| 房间列表为空 | 数据库连接失败 | 检查.env配置，确保MySQL运行 |
| 骰子不转动 | 前端Socket未连接 | 检查浏览器Console错误 |
| 其他人看不到移动 | Socket广播失败 | 检查server.js日志 |
| 页面白屏 | monopoly.html路径错误 | 确保文件在正确位置 |

---

## 六、自动化测试脚本

### 6.1 快速功能测试
```bash
# 一键启动并测试
cd Game/server
npm test  # 需先配置package.json中的test脚本
```

### 6.2 压力测试脚本（Node.js）
```javascript
// stress-test.js
const io = require('socket.io-client');

const BOTS = 10;
const bots = [];

for (let i = 0; i < BOTS; i++) {
    const socket = io('http://localhost:3002', {
        auth: { userId: `bot_${i}`, userName: `机器人${i}` }
    });

    socket.on('connect', () => {
        console.log(`Bot ${i} 连接成功`);
        socket.emit('room:create', { roomName: `压力测试${i}`, maxPlayers: 4 });
    });

    socket.on('room:joined', (data) => {
        setTimeout(() => socket.emit('room:ready'), 1000);
    });

    bots.push(socket);
}
```

---

## 七、验收标准

### 7.1 功能完整性
- [x] 房间创建/加入/离开
- [x] 玩家准备/开始游戏
- [x] 掷骰子移动
- [x] 地产购买
- [x] 租金支付
- [x] 机会卡
- [x] 税务缴纳
- [x] 监狱机制
- [x] 破产处理
- [x] 游戏结束结算
- [x] 断线重连
- [x] 聊天功能
- [x] 实时同步

### 7.2 代码质量
- [x] 后端权威模式（服务器计算）
- [x] 事件驱动同步
- [x] 状态持久化（Redis）
- [x] 异常处理
- [x] 日志记录

### 7.3 用户体验
- [x] 响应式界面
- [x] 流畅动画
- [x] 实时反馈
- [x] 断线提示
- [x] 回合计时

---

## 八、联系方式

如有问题，请查看：
- 服务器日志
- 浏览器Console
- Redis数据状态

---

*最后更新：2026年4月*
