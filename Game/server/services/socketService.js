/**
 * Socket.io 实时通信服务
 * 
 * 核心功能：
 * 1. 客户端连接管理 - 连接认证、房间分配
 * 2. 状态同步 - 事件驱动同步 + 全量同步兜底
 * 3. 异常处理 - 断线重连、网络延迟、状态不一致
 * 4. 实时广播 - 游戏事件实时推送给所有玩家
 */

const config = require('../config/gameConfig');
const roomService = require('./roomService');
const gameEngine = require('./gameEngine');
const redis = require('./redisService');
const database = require('./database');

class SocketService {
    constructor() {
        this.io = null;
        this.playerSockets = new Map(); // playerId -> socketId
        this.socketPlayers = new Map(); // socketId -> { playerId, roomId }
        this.pendingTrades = new Map(); // roomId -> tradeData
    }

    /**
     * 初始化 Socket.io
     */
    init(io) {
        this.io = io;

        // 设置游戏引擎的 io 引用
        gameEngine.setSocketIO(io);

        // 配置中间件
        io.use((socket, next) => {
            this.authMiddleware(socket, next);
        });

        // 连接事件
        io.on('connection', (socket) => {
            this.handleConnection(socket);
        });

        console.log('[Socket] Socket.io 服务已初始化');
    }

    /**
     * 认证中间件
     */
    authMiddleware(socket, next) {
        // 从 cookie 或 token 获取用户信息
        const token = socket.handshake.auth.token || socket.handshake.query.token;
        const userId = socket.handshake.auth.userId || socket.handshake.query.userId;
        const userName = socket.handshake.auth.userName || socket.handshake.query.userName || '匿名玩家';
        const userData = socket.handshake.auth.userData || socket.handshake.query.userData || null;

        if (userId) {
            socket.userId = userId;
            socket.userName = userName;
            socket.userData = userData;
            next();
        } else {
            // 为匿名用户生成临时ID
            socket.userId = `guest_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            socket.userName = userName;
            socket.userData = null;
            next();
        }
    }

    /**
     * 处理连接
     */
    async handleConnection(socket) {
        console.log(`[Socket] 用户连接: ${socket.userId} (${socket.id})`);

        // 保存映射
        this.playerSockets.set(socket.userId, socket.id);
        this.socketPlayers.set(socket.id, {
            playerId: socket.userId,
            roomId: null
        });

        // 更新用户活跃状态
        await redis.updateUserActivity(socket.userId);

        // 注册事件处理
        this.registerEventHandlers(socket);

        // 断开连接处理
        socket.on('disconnect', (reason) => {
            this.handleDisconnect(socket, reason);
        });

        // 错误处理
        socket.on('error', (error) => {
            console.error(`[Socket] Socket 错误: ${socket.userId}`, error);
        });
    }

    /**
     * 注册事件处理
     */
    registerEventHandlers(socket) {
        // ==================== 房间事件 ====================

        // 创建房间
        socket.on('room:create', async (data, callback) => {
            try {
                if (!data) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'INVALID_DATA', message: '创建房间数据无效' });
                    }
                    return;
                }
                // 使用 petInfo 中的用户信息作为房主身份
                const petInfo = data.petInfo || {};
                const hostId = socket.auth?.userId || petInfo.userId || socket.userId;
                const hostName = petInfo.petName || petInfo.userName || socket.userName || '玩家';

                const result = await roomService.createRoom({
                    hostId: hostId,
                    hostName: hostName,
                    roomName: data?.roomName,
                    maxPlayers: data?.maxPlayers || 4,
                    petInfo: petInfo  // 传递完整宠物信息
                });

                if (result.success) {
                    await this.joinRoom(socket, result.roomCode);
                }

                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 创建房间错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 加入房间
        socket.on('room:join', async (data, callback) => {
            try {
                if (!data || !data.roomCode) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'INVALID_DATA', message: '房间码无效' });
                    }
                    return;
                }
                // 使用 petInfo 中的用户信息
                const petInfo = (data && data.petInfo) || {};
                // 优先使用 socket 认证的 userId
                const playerId = socket.auth?.userId || petInfo.userId || socket.userId;
                const playerName = petInfo.petName || petInfo.userName || socket.userName || '玩家';

                // 通过 roomService 加入房间
                const result = await roomService.joinRoom(data.roomCode, {
                    id: playerId,
                    name: playerName,
                    petInfo: petInfo
                });

                // 如果加入成功，需要更新 socket.io 的房间映射
                if (result.success) {
                    // 加入 Socket.io 房间
                    await socket.join(result.room.id);

                    // 更新映射
                    this.socketPlayers.set(socket.id, {
                        playerId: socket.userId,
                        roomId: result.room.id
                    });

                    // 更新 playerSockets 映射
                    this.playerSockets.set(socket.userId, socket.id);

                    // 通知房间内其他玩家
                    socket.to(result.room.id).emit('room:player-joined', {
                        playerId: socket.userId,
                        playerName: socket.userName,
                        player: result.room.players.find(p => p.id === socket.userId),
                        isReconnect: result.isReconnect
                    });

                    // 广播完整房间状态
                    this.io.to(result.room.id).emit('room:state-update', {
                        room: roomService.sanitizeRoomData(result.room)
                    });
                }

                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 加入房间错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 离开房间
        socket.on('room:leave', async (data, callback) => {
            try {
                const result = await this.leaveRoom(socket);
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 离开房间错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 重新加入房间（断线重连）
        socket.on('room:rejoin', async (data, callback) => {
            try {
                const { roomCode, playerId, userId } = data;
                console.log(`[Socket] 玩家 ${playerId} (userId: ${userId}) 尝试重新加入房间 ${roomCode}`);

                // 获取房间信息
                const room = await roomService.findRoomByCode(roomCode);
                if (!room) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' });
                    }
                    return;
                }

                // 查找玩家：优先用 playerId 匹配，失败则用 userId 匹配
                let player = room.players.find(p => p.id === playerId);

                // 如果 playerId 匹配失败，尝试通过 userId 匹配
                if (!player && userId) {
                    player = room.players.find(p => this._getPlayerUserId(p) === userId);
                }

                // 如果还是找不到，尝试通过 userName 匹配
                if (!player && socket.userName) {
                    player = room.players.find(p => this._getPlayerName(p) === socket.userName);
                }

                if (!player) {
                    console.log(`[Socket] 玩家 ${playerId} 不在房间 ${roomCode} 中，尝试用 userId ${userId} 查找也失败`);
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'PLAYER_NOT_IN_ROOM', message: '玩家不在该房间中' });
                    }
                    return;
                }

                // 更新玩家连接状态
                player.connected = true;
                player.disconnected = false;
                await redis.updateRoom(room.id, { players: room.players });
                await roomService.updateRoomInMySQL(room.id, { players: JSON.stringify(room.players) });

                // 如果游戏进行中，同时更新游戏状态中的玩家连接状态
                let gameState = await gameEngine.getGameState(room.id);
                if (gameState && gameState.status === 'playing') {
                    const gamePlayer = gameState.players.find(p => p.id === player.id);
                    if (gamePlayer) {
                        gamePlayer.connected = true;
                        await gameEngine.saveGameState(room.id, gameState);
                    }
                }

                // 加入 Socket.io 房间
                await socket.join(room.id);

                // 更新 socket 映射
                this.socketPlayers.set(socket.id, {
                    playerId: player.id,
                    roomId: room.id
                });

                // 同时更新 playerSockets 映射
                this.playerSockets.set(player.id, socket.id);

                console.log(`[Socket] 玩家 ${player.id} (${player.name}) 重新加入房间 ${roomCode} 成功`);

                // 发送重连成功事件（仅发送给重连的客户端）
                socket.emit('room:rejoined', {
                    room: room,
                    playerIndex: room.players.findIndex(p => p.id === player.id),
                    isReconnect: true
                });

                // 通知房间内其他玩家该玩家已重连（不是新加入）
                socket.to(room.id).emit('room:player-reconnected', {
                    playerId: player.id,
                    playerName: player.name || socket.userName || '玩家'
                });

                // 获取待处理的交易请求
                let pendingTrade = null;
                if (room.status === 'playing') {
                    // 获取待处理的交易请求
                    pendingTrade = this.pendingTrades.get(room.id) || null;
                }

                if (typeof callback === 'function') {
                    callback({
                        success: true,
                        room: room,
                        isReconnect: true,
                        playerIndex: room.players.findIndex(p => p.id === player.id),
                        gameState: gameState,
                        pendingTrade: pendingTrade
                    });
                }
            } catch (error) {
                console.error('[Socket] 重新加入房间错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 准备/取消准备
        socket.on('room:ready', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await roomService.toggleReady(socketData.roomId, socketData.playerId);

                // 广播给房间内所有玩家
                this.io.to(socketData.roomId).emit('room:player-ready', {
                    playerId: socketData.playerId,
                    playerName: socket.userName,
                    ready: result.playerReady,
                    canStart: result.canStart
                });

                // 广播完整房间状态确保所有客户端同步
                const updatedRoom = await roomService.getRoom(socketData.roomId);
                if (updatedRoom) {
                    this.io.to(socketData.roomId).emit('room:state-update', {
                        room: roomService.sanitizeRoomData(updatedRoom)
                    });
                }

                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 准备状态错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 获取房间列表
        socket.on('room:list', async (data, callback) => {
            try {
                const rooms = await roomService.getRoomList();
                if (typeof callback === 'function') {
                    callback({ success: true, data: rooms });
                }
            } catch (error) {
                console.error('[Socket] 获取房间列表错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 房主开始游戏
        socket.on('room:start', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const room = await roomService.getRoom(socketData.roomId);
                if (room.hostId !== socket.userId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_HOST' });
                    }
                    return;
                }

                // 初始化游戏（会更新房间状态为 playing）
                const gameState = await gameEngine.initGame(socketData.roomId);

                // 重新获取最新房间状态（此时 status 已变为 playing）
                const updatedRoom = await roomService.getRoom(socketData.roomId);

                // 广播完整房间状态
                this.io.to(socketData.roomId).emit('room:state-update', {
                    room: roomService.sanitizeRoomData(updatedRoom)
                });

                // 广播游戏开始
                this.io.to(socketData.roomId).emit('game:started', {
                    roomId: socketData.roomId,
                    players: gameState.players,
                    currentPlayer: gameState.players[0]
                });

                if (typeof callback === 'function') {
                    callback({ success: true, gameState });
                }

            } catch (error) {
                console.error('[Socket] 开始游戏错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 交换座位
        socket.on('room:swap-seats', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const { fromIndex, toIndex } = data;
                if (typeof fromIndex !== 'number' || typeof toIndex !== 'number') {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'INVALID_PARAMETERS' });
                    }
                    return;
                }

                const result = await roomService.swapSeats(socketData.roomId, fromIndex, toIndex);

                if (result.success) {
                    // 广播房间状态更新
                    const updatedRoom = await roomService.getRoom(socketData.roomId);
                    if (updatedRoom) {
                        this.io.to(socketData.roomId).emit('room:state-update', {
                            room: roomService.sanitizeRoomData(updatedRoom)
                        });
                    }
                }

                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 交换座位错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // ==================== 游戏事件 ====================

        // 掷骰子
        socket.on('game:roll-dice', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.rollDice(socketData.roomId, socketData.playerId);
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 掷骰子错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 购买地产
        socket.on('game:buy-property', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.buyProperty(
                    socketData.roomId, 
                    socketData.playerId, 
                    data.cellId
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 购买地产错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 放弃购买 → 触发拍卖
        socket.on('game:skip-buy', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.skipPropertyPurchase(
                    socketData.roomId,
                    socketData.playerId
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 放弃购买错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 升级房屋
        socket.on('property:upgrade', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.upgradeHouse(
                    socketData.roomId,
                    socketData.playerId,
                    data.position
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 升级房屋错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 出售房屋
        socket.on('property:sell-house', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.sellHouse(
                    socketData.roomId,
                    socketData.playerId,
                    data.position
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 出售房屋错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 抵押房产
        socket.on('property:mortgage', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.mortgageProperty(
                    socketData.roomId,
                    socketData.playerId,
                    data.position
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 抵押房产错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 解除抵押
        socket.on('property:unmortgage', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.unmortgageProperty(
                    socketData.roomId,
                    socketData.playerId,
                    data.position
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 解除抵押错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 拍卖出价
        socket.on('game:place-bid', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.placeBid(
                    socketData.roomId,
                    socketData.playerId,
                    data.bidAmount
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 拍卖出价错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 拍卖跳过
        socket.on('game:skip-bid', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.skipBid(
                    socketData.roomId,
                    socketData.playerId
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 拍卖跳过错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 跳过回合（超时处理）
        socket.on('game:skip-turn', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.skipTurn(socketData.roomId, socketData.playerId);
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 跳过回合错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 玩家主动结束回合（需要检查资产状态）
        socket.on('game:end-turn', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.requestEndTurn(socketData.roomId, socketData.playerId);
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 结束回合错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 申请破产（双重认证）
        socket.on('game:request-bankruptcy', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const { confirm, finalConfirm } = data || {};
                const result = await gameEngine.requestBankruptcy(
                    socketData.roomId, 
                    socketData.playerId, 
                    confirm, 
                    finalConfirm
                );
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 申请破产错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 支付保释金出狱
        socket.on('game:pay-jail-fine', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const result = await gameEngine.payJailFine(socketData.roomId, socketData.playerId);
                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 支付保释金错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // ==================== 同步事件 ====================

        // 请求全量状态同步
        socket.on('sync:request', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const gameState = await gameEngine.getGameState(socketData.roomId);
                if (typeof callback === 'function') {
                    callback({ success: true, gameState });
                }
            } catch (error) {
                console.error('[Socket] 状态同步错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 心跳检测
        socket.on('ping', (data, callback) => {
            if (typeof callback === 'function') {
                callback({ pong: Date.now() });
            }
        });

        // ==================== 聊天事件 ====================

        // 发送聊天消息
        socket.on('chat:send', async (data) => {
            const socketData = this.socketPlayers.get(socket.id);
            if (!socketData?.roomId) return;

            this.io.to(socketData.roomId).emit('chat:message', {
                senderId: socket.userId,
                senderName: socket.userName,
                message: data.message,
                timestamp: Date.now()
            });
        });

        // ==================== 交易事件 ====================

        // 发送交易请求
        socket.on('trade:offer', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                const room = await roomService.getRoom(socketData.roomId);
                if (!room) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'ROOM_NOT_FOUND' });
                    }
                    return;
                }

                // 使用 socketData.playerId 而不是 socket.userId，确保重连后也能正确识别
                const fromPlayerIndex = room.players.findIndex(p => p.id === socketData.playerId);
                const toPlayerIndex = data.to;

                if (fromPlayerIndex === -1 || toPlayerIndex === -1 || toPlayerIndex >= room.players.length) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'INVALID_PLAYER' });
                    }
                    return;
                }

                if (fromPlayerIndex === toPlayerIndex) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'CANNOT_TRADE_WITH_SELF' });
                    }
                    return;
                }

                const toPlayer = room.players[toPlayerIndex];

                // 验证交易内容不为空
                if (!data.fromMoney && !data.toMoney && 
                    !data.fromProperties?.length && !data.toProperties?.length) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'EMPTY_TRADE' });
                    }
                    return;
                }

                // 存储交易状态
                const tradeData = {
                    from: fromPlayerIndex,
                    fromName: socket.userName,
                    to: toPlayerIndex,
                    toName: toPlayer.name,
                    fromMoney: data.fromMoney || 0,
                    toMoney: data.toMoney || 0,
                    fromProperties: data.fromProperties || [],
                    toProperties: data.toProperties || [],
                    timestamp: Date.now()
                };
                this.pendingTrades.set(socketData.roomId, tradeData);

                // 广播给房间内所有玩家（包括发送者）
                this.io.to(socketData.roomId).emit('trade:offer', tradeData);

                if (typeof callback === 'function') {
                    callback({ success: true });
                }
            } catch (error) {
                console.error('[Socket] 发送交易请求错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 接受交易
        socket.on('trade:accept', async (data, callback) => {
            try {
                const socketData = this.socketPlayers.get(socket.id);
                if (!socketData?.roomId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_IN_ROOM' });
                    }
                    return;
                }

                // 验证接收者身份
                const room = await roomService.getRoom(socketData.roomId);
                if (!room) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'ROOM_NOT_FOUND' });
                    }
                    return;
                }

                // 使用 socketData.playerId 而不是 socket.userId，确保重连后也能正确识别
                const receiverIndex = room.players.findIndex(p => p.id === socketData.playerId);
                if (receiverIndex !== data.to) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'NOT_TRADE_RECEIVER' });
                    }
                    return;
                }

                // 更新游戏状态（交易地产和金钱）
                const result = await gameEngine.executeTrade(
                    socketData.roomId,
                    data.from,
                    data.to,
                    data.fromMoney || 0,
                    data.toMoney || 0,
                    data.fromProperties || [],
                    data.toProperties || []
                );

                if (result.success) {
                    // 清除交易状态
                    this.pendingTrades.delete(socketData.roomId);
                    
                    // 广播交易成功
                    this.io.to(socketData.roomId).emit('trade:accepted', {
                        from: data.from,
                        to: data.to,
                        fromMoney: data.fromMoney,
                        toMoney: data.toMoney,
                        fromProperties: data.fromProperties,
                        toProperties: data.toProperties
                    });
                }

                if (typeof callback === 'function') {
                    callback(result);
                }
            } catch (error) {
                console.error('[Socket] 接受交易错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 拒绝交易
        socket.on('trade:reject', async (data) => {
            const socketData = this.socketPlayers.get(socket.id);
            if (!socketData?.roomId) return;

            // 清除交易状态
            this.pendingTrades.delete(socketData.roomId);

            // 广播到房间
            this.io.to(socketData.roomId).emit('trade:rejected', {
                from: data.from,
                to: data.to,
                fromName: data.fromName,
                toName: data.toName
            });
        });

        // 取消交易（发起方取消）
        socket.on('trade:cancel', async (data) => {
            const socketData = this.socketPlayers.get(socket.id);
            if (!socketData?.roomId) return;

            // 清除交易状态
            this.pendingTrades.delete(socketData.roomId);

            this.io.to(socketData.roomId).emit('trade:cancelled', {
                from: data.from,
                to: data.to,
                fromName: data.fromName,
                toName: data.toName
            });
        });

        // ==================== 游戏历史事件 ====================

        // 获取用户游戏历史
        socket.on('history:get', async (data, callback) => {
            try {
                const userId = data?.userId || socket.userId;
                const limit = data?.limit || 20;
                const offset = data?.offset || 0;

                const result = await database.getGameHistoryByUserId(userId, limit, offset);
                if (typeof callback === 'function') {
                    callback({ success: true, data: result });
                }
            } catch (error) {
                console.error('[Socket] 获取游戏历史错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });

        // 获取游戏历史详情
        socket.on('history:get-detail', async (data, callback) => {
            try {
                if (!data?.historyId) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'HISTORY_ID_REQUIRED' });
                    }
                    return;
                }

                const record = await database.getGameHistoryById(data.historyId);
                if (!record) {
                    if (typeof callback === 'function') {
                        callback({ success: false, error: 'HISTORY_NOT_FOUND' });
                    }
                    return;
                }
                if (typeof callback === 'function') {
                    callback({ success: true, data: record });
                }
            } catch (error) {
                console.error('[Socket] 获取游戏历史详情错误:', error);
                if (typeof callback === 'function') {
                    callback({ success: false, error: error.message });
                }
            }
        });
    }

    /**
     * 加入房间
     */
    async joinRoom(socket, roomCode) {
        const result = await roomService.joinRoom(roomCode, {
            id: socket.userId,
            name: socket.userName
        });

        if (result.success) {
            // 加入 Socket.io 房间
            await socket.join(result.room.id);

            // 更新映射
            this.socketPlayers.set(socket.id, {
                playerId: socket.userId,
                roomId: result.room.id
            });

            // 更新 playerSockets 映射（用于通过 playerId 查找 socket）
            this.playerSockets.set(socket.userId, socket.id);

            // 通知房间内其他玩家（to 不包含发送者自己）
            socket.to(result.room.id).emit('room:player-joined', {
                playerId: socket.userId,
                playerName: socket.userName,
                player: result.room.players.find(p => p.id === socket.userId),
                isReconnect: result.isReconnect
            });

            // 同时通知房主（发送者自己）有新玩家加入
            socket.emit('room:player-joined', {
                playerId: socket.userId,
                playerName: socket.userName,
                player: result.room.players.find(p => p.id === socket.userId),
                isReconnect: result.isReconnect
            });

            // 广播完整房间状态给房间内所有玩家（确保同步）
            this.io.to(result.room.id).emit('room:state-update', {
                room: roomService.sanitizeRoomData(result.room)
            });

            // 发送房间状态给玩家（区分新加入和重连）
            const eventName = result.isReconnect ? 'room:rejoined' : 'room:joined';
            socket.emit(eventName, {
                room: result.room,
                playerIndex: result.playerIndex
            });

            // 如果游戏已经开始，发送游戏状态
            if (result.room.status === 'playing') {
                const gameState = await gameEngine.getGameState(result.room.id);
                socket.emit('game:state', { gameState });
            }
        }

        return result;
    }

    /**
     * 离开房间
     */
    async leaveRoom(socket) {
        const socketData = this.socketPlayers.get(socket.id);
        if (!socketData?.roomId) {
            return { success: false, error: 'NOT_IN_ROOM' };
        }

        const roomId = socketData.roomId;
        const result = await roomService.leaveRoom(roomId, socketData.playerId);

        // 离开 Socket.io 房间
        socket.leave(roomId);

        // 更新映射
        this.socketPlayers.set(socket.id, {
            playerId: socketData.playerId,
            roomId: null
        });

        // 通知房间内其他玩家
        this.io.to(roomId).emit('room:player-left', {
            playerId: socketData.playerId,
            playerName: socket.userName,
            newHostId: result.newHostId
        });

        // 广播完整房间状态确保所有客户端同步
        if (result.room) {
            this.io.to(roomId).emit('room:state-update', {
                room: roomService.sanitizeRoomData(result.room)
            });
        }

        return result;
    }

    /**
     * 处理断开连接
     */
    async handleDisconnect(socket, reason) {
        console.log(`[Socket] 用户断开: ${socket.userId}, 原因: ${reason}`);

        const socketData = this.socketPlayers.get(socket.id);

        if (socketData?.roomId) {
            // 标记玩家断线
            await redis.markPlayerDisconnected(socketData.roomId, socketData.playerId);

            // 通知房间
            this.io.to(socketData.roomId).emit('player:disconnected', {
                playerId: socketData.playerId,
                playerName: socket.userName
            });

            // 如果是游戏进行中，设置重连宽限期
            const gameState = await gameEngine.getGameState(socketData.roomId);
            if (gameState && gameState.status === 'playing') {
                // 在宽限期内可以重连
                setTimeout(async () => {
                    // 检查玩家是否已重连
                    if (!this.playerSockets.has(socketData.playerId)) {
                        // 玩家未重连，视为放弃
                        await this.handlePlayerTimeout(socketData.roomId, socketData.playerId);
                    }
                }, config.ROOM.RECONNECT_GRACE_PERIOD);
            }
        }

        // 清理映射
        this.playerSockets.delete(socketData?.playerId);
        this.socketPlayers.delete(socket.id);
    }

    /**
     * 处理玩家超时未重连
     * 掉线玩家只标记状态并广播，不触发游戏结束判断
     */
    async handlePlayerTimeout(roomId, playerId) {
        const room = await roomService.getRoom(roomId);
        if (!room) return;

        const gameState = await gameEngine.getGameState(roomId);
        if (!gameState || gameState.status !== 'playing') return;

        const player = gameState.players.find(p => p.id === playerId);
        if (!player) return;

        // 玩家超时，标记为掉线状态（不标记为 abandoned）
        player.connected = false;

        await gameEngine.saveGameState(roomId, gameState);

        // 只广播掉线通知，不触发游戏结束
        this.io.to(roomId).emit('player:offline', {
            playerId,
            playerName: player.name,
            message: `${player.name} 已掉线，将在重连宽限期内等待...`
        });

        // 如果是当前玩家，自动跳过回合
        if (player.id === gameState.players[gameState.currentPlayerIndex]?.id) {
            await gameEngine.endTurn(roomId);
        }
    }

    /**
     * 广播到指定房间
     */
    broadcast(roomId, event, data) {
        if (this.io) {
            this.io.to(roomId).emit(event, data);
        }
    }

    /**
     * 获取在线玩家数
     */
    getOnlineCount() {
        return this.playerSockets.size;
    }

    /**
     * 统一获取玩家的 userId（支持多种存储格式）
     */
    _getPlayerUserId(player) {
        if (!player) return null;
        // 优先从直接字段获取，然后从 metadata 获取
        return player.userId || 
               (player.metadata && player.metadata.userId) || 
               (player.metadata && player.metadata.userData && player.metadata.userData.userId) ||
               null;
    }

    /**
     * 统一获取玩家的名称（支持多种存储格式）
     */
    _getPlayerName(player) {
        if (!player) return null;
        // 优先从直接字段获取，然后从 metadata 获取
        return player.name || 
               (player.metadata && player.metadata.userName) || 
               (player.metadata && player.metadata.userData && player.metadata.userData.petName) ||
               (player.metadata && player.metadata.userData && player.metadata.userData.userName) ||
               null;
    }
}

module.exports = new SocketService();
