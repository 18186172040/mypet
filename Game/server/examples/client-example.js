/**
 * 客户端 Socket.io 连接示例
 * 
 * 前端连接后端服务器的示例代码
 */

// 前端连接配置
const SOCKET_CONFIG = {
    url: 'http://localhost:3001',
    options: {
        auth: {
            userId: 'player_' + Date.now(),
            userName: '玩家' + Math.floor(Math.random() * 1000)
        },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000
    }
};

// 创建 Socket 连接
const socket = io(SOCKET_CONFIG.url, SOCKET_CONFIG.options);

// ==================== 连接事件 ====================

socket.on('connect', () => {
    console.log('✅ 已连接到服务器');
    console.log('Socket ID:', socket.id);
});

socket.on('disconnect', (reason) => {
    console.log('❌ 断开连接:', reason);
});

socket.on('connect_error', (error) => {
    console.error('连接错误:', error);
});

// ==================== 房间事件 ====================

/**
 * 创建房间
 */
function createRoom(roomName) {
    socket.emit('room:create', { roomName }, (response) => {
        if (response.success) {
            console.log('房间创建成功:', response.room);
        } else {
            console.error('创建失败:', response.message);
        }
    });
}

/**
 * 加入房间
 */
function joinRoom(roomCode) {
    socket.emit('room:join', { roomCode }, (response) => {
        if (response.success) {
            console.log('加入成功:', response.room);
        } else {
            console.error('加入失败:', response.error);
        }
    });
}

/**
 * 离开房间
 */
function leaveRoom() {
    socket.emit('room:leave', {}, (response) => {
        console.log('离开房间响应:', response);
    });
}

/**
 * 准备/取消准备
 */
function toggleReady() {
    socket.emit('room:ready', {}, (response) => {
        if (response.success) {
            console.log('准备状态:', response.playerReady);
            console.log('可以开始:', response.canStart);
        }
    });
}

/**
 * 开始游戏（房主）
 */
function startGame() {
    socket.emit('room:start', {}, (response) => {
        if (response.success) {
            console.log('游戏开始!');
            console.log('游戏状态:', response.gameState);
        }
    });
}

// ==================== 房间事件监听 ====================

// 加入房间回调
socket.on('room:joined', (data) => {
    console.log('已加入房间:', data.room);
    console.log('你的位置:', data.playerIndex);
});

// 玩家加入
socket.on('room:player-joined', (data) => {
    console.log('新玩家加入:', data.playerName);
});

// 玩家离开
socket.on('room:player-left', (data) => {
    console.log('玩家离开:', data.playerName);
    if (data.newHostId) {
        console.log('新房主:', data.newHostId);
    }
});

// 玩家准备状态变化
socket.on('room:player-ready', (data) => {
    console.log(`${data.playerName} 准备状态:`, data.ready);
    if (data.canStart) {
        console.log('所有玩家已准备，可以开始游戏!');
    }
});

// ==================== 游戏事件 ====================

/**
 * 掷骰子
 */
function rollDice() {
    socket.emit('game:roll-dice', {}, (response) => {
        if (response.success) {
            console.log('骰子点数:', response.dice);
            if (response.isDouble) {
                console.log('🎉 掷出相同点数!');
            }
        } else {
            console.error('掷骰子失败:', response.error);
        }
    });
}

/**
 * 购买地产
 */
function buyProperty(cellId) {
    socket.emit('game:buy-property', { cellId }, (response) => {
        if (response.success) {
            console.log('购买成功:', response.property);
        } else {
            console.error('购买失败:', response.error);
        }
    });
}

/**
 * 放弃购买
 */
function skipBuy() {
    socket.emit('game:skip-buy', {}, (response) => {
        console.log('已放弃购买');
    });
}

// ==================== 游戏事件监听 ====================

// 游戏开始
socket.on('game:started', (data) => {
    console.log('🎮 游戏开始!');
    console.log('玩家列表:', data.players);
    console.log('当前玩家:', data.currentPlayer);
});

// 游戏状态同步
socket.on('game:state', (data) => {
    console.log('游戏状态同步:', data.gameState);
});

// 骰子结果
socket.on('dice-rolled', (data) => {
    console.log('🎲 骰子:', data.dice);
    console.log('总和:', data.dice[0] + data.dice[1]);
    if (data.isDouble) {
        console.log('🎉 相同点数!');
    }
});

// 玩家移动
socket.on('player-moved', (data) => {
    console.log(`${data.playerId} 从 ${data.from} 移动到 ${data.to}`);
    // 更新棋盘 UI
    updatePiecePosition(data.playerId, data.to);
});

// 玩家入狱
socket.on('player-jailed', (data) => {
    console.log(`🚔 ${data.playerName} 被送进监狱!`);
});

// 出狱
socket.on('jail-released', (data) => {
    console.log(`🔓 ${data.playerId} 出狱了! (${data.reason})`);
});

// 地产可用
socket.on('property-available', (data) => {
    console.log('可购买的地产:', data.cell);
    // 显示购买弹窗
    showBuyModal(data.cell);
});

// 地产购买成功
socket.on('property-purchased', (data) => {
    console.log(`${data.playerId} 购买了 ${data.cellName}`);
});

// 租金支付
socket.on('rent-paid', (data) => {
    console.log(`${data.playerId} 支付了 $${data.amount} 租金`);
});

// 机会卡
socket.on('chance-drawn', (data) => {
    console.log('🎴 机会卡:', data.card.text);
    // 显示机会卡动画
    showChanceCard(data.card);
});

// 税收
socket.on('tax-paid', (data) => {
    console.log(`${data.playerId} 支付了 ${data.cellName}: $${data.amount}`);
});

// 玩家破产
socket.on('player-bankrupt', (data) => {
    console.log(`💔 ${data.playerName} 破产了!`);
});

// 游戏结束
socket.on('game-ended', (data) => {
    console.log('🏆 游戏结束!');
    console.log('获胜者:', data.winner);
    console.log('排名:', data.rankings);
    // 显示结算页面
    showSettlement(data);
});

// 回合结束
socket.on('turn-ended', (data) => {
    console.log(`轮到 ${data.nextPlayerName}`);
    // 更新 UI
});

// 额外回合（掷出相同点数）
socket.on('turn-extra', (data) => {
    console.log(`${data.playerId} 可以继续投掷!`);
});

// ==================== 聊天事件 ====================

function sendChat(message) {
    socket.emit('chat:send', { message });
}

socket.on('chat:message', (data) => {
    console.log(`${data.senderName}: ${data.message}`);
    addChatMessage(data);
});

// ==================== 异常处理 ====================

// 玩家断线
socket.on('player:disconnected', (data) => {
    console.log(`⚠️ ${data.playerName} 断线了`);
});

// 玩家超时
socket.on('player:timeout', (data) => {
    console.log(`⏰ ${data.playerName} 超时未重连，视为放弃`);
});

// ==================== 状态同步 ====================

/**
 * 请求完整状态同步
 */
function requestSync() {
    socket.emit('sync:request', {}, (response) => {
        if (response.success) {
            console.log('状态同步成功');
            applyGameState(response.gameState);
        }
    });
}

/**
 * 心跳检测
 */
setInterval(() => {
    socket.emit('ping', { time: Date.now() });
}, 30000);

// ==================== UI 更新辅助函数 ====================

function updatePiecePosition(playerId, position) {
    // 更新前端棋盘上的棋子位置
    // 需要根据实际前端实现
}

function showBuyModal(cell) {
    // 显示购买地产弹窗
    console.log('显示购买弹窗:', cell);
}

function showChanceCard(card) {
    // 显示机会卡动画
    console.log('显示机会卡:', card);
}

function showSettlement(data) {
    // 显示结算页面
    console.log('显示结算:', data);
}

function addChatMessage(data) {
    // 添加聊天消息到聊天框
}

// ==================== 自动重连处理 ====================

socket.on('reconnect', (attemptNumber) => {
    console.log(`重连成功 (第 ${attemptNumber} 次尝试)`);
    // 请求同步状态
    requestSync();
});

socket.on('reconnect_attempt', (attemptNumber) => {
    console.log(`正在重连... (第 ${attemptNumber} 次)`);
});

socket.on('reconnect_failed', () => {
    console.error('重连失败');
    // 可以显示重新连接按钮
});
