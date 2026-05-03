/**
 * Socket.IO 通信模块 - 宠物大富翁
 * =============================================
 * 处理与服务器的实时通信
 * =============================================
 */

const SocketManager = (function() {
    'use strict';

    // ==================== 模块状态 ====================
    let socket = null;
    let socketConnected = false;
    let heartbeatInterval = null;
    let eventHandlers = {};
    let reconnectAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = GameConfig.SOCKET.RECONNECTION_ATTEMPTS || 5;

    // ==================== 初始化Socket连接 ====================
    /**
     * 初始化Socket.IO连接
     * @param {Object} handlers - 事件处理器对象
     * @returns {boolean} 是否成功初始化
     */
    function init(handlers) {
        if (socket) return false;

        const petInfo = Auth.getUserPetInfo();
        if (!petInfo || !petInfo.userId) {
            alert('请先登录后再进入游戏！');
            if (confirm('是否前往登录页面？')) {
                window.location.href = '/login.html';
            }
            return false;
        }

        // 保存事件处理器
        eventHandlers = handlers || {};

        socket = io(GameConfig.SOCKET.URL, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
            reconnectionDelay: GameConfig.SOCKET.RECONNECTION_DELAY || 1000,
            auth: {
                userId: petInfo.userId,
                userName: petInfo.petName || petInfo.userName || '玩家',
                userData: petInfo
            }
        });

        // 绑定事件
        bindEvents();

        return true;
    }

    // ==================== 绑定Socket事件 ====================
    function bindEvents() {
        // 连接事件
        socket.on('connect', () => {
            console.log('✅ 已连接到服务器');
            socketConnected = true;
            reconnectAttempts = 0;
            triggerHandler('connect');
            startHeartbeat();
        });

        // 断开连接事件
        socket.on('disconnect', (reason) => {
            console.log('❌ 断开连接:', reason);
            socketConnected = false;
            triggerHandler('disconnect', reason);
            stopHeartbeat();
        });

        // 连接错误事件
        socket.on('connect_error', (err) => {
            console.log('❌ 连接错误:', err.message);
            socketConnected = false;
            reconnectAttempts++;
            triggerHandler('connect_error', { error: err, attempts: reconnectAttempts });
        });

        // 心跳响应
        socket.on('pong', () => {
            // 心跳正常
        });

        // 房间事件
        socket.on('room:joined', (data) => triggerHandler('room:joined', data));
        socket.on('room:rejoined', (data) => triggerHandler('room:rejoined', data));
        socket.on('room:state-update', (data) => triggerHandler('room:state-update', data));
        socket.on('room:player-joined', (data) => triggerHandler('room:player-joined', data));
        socket.on('room:player-left', (data) => triggerHandler('room:player-left', data));
        socket.on('room:player-reconnected', (data) => triggerHandler('room:player-reconnected', data));
        socket.on('room:player-ready', (data) => triggerHandler('room:player-ready', data));
        socket.on('room:created', () => triggerHandler('room:created'));
        socket.on('room:list-update', (data) => triggerHandler('room:list-update', data));

        // 游戏事件
        socket.on('game:started', (data) => triggerHandler('game:started', data));
        socket.on('game:state', (data) => triggerHandler('game:state', data));
        socket.on('dice-rolled', (data) => triggerHandler('dice-rolled', data));
        socket.on('player-moved', (data) => triggerHandler('player-moved', data));
        socket.on('player-teleported', (data) => triggerHandler('player-teleported', data));
        socket.on('turn-ended', (data) => triggerHandler('turn-ended', data));
        socket.on('turn:ended', (data) => triggerHandler('turn:ended', data));
        socket.on('turn-extra', (data) => triggerHandler('turn-extra', data));
        socket.on('turn:awaiting-end', (data) => triggerHandler('turn:awaiting-end', data));
        socket.on('turn:extra-turn', (data) => triggerHandler('turn:extra-turn', data));
        socket.on('turn:skipped', (data) => triggerHandler('turn:skipped', data));

        // 地产事件
        socket.on('property-available', (data) => triggerHandler('property-available', data));
        socket.on('property-purchased', (data) => triggerHandler('property-purchased', data));
        socket.on('property-mortgaged', (data) => triggerHandler('property-mortgaged', data));
        socket.on('property-unmortgaged', (data) => triggerHandler('property-unmortgaged', data));
        socket.on('house-updated', (data) => triggerHandler('house-updated', data));

        // 租金事件
        socket.on('rent-paid', (data) => triggerHandler('rent-paid', data));
        socket.on('rent-exempt', (data) => triggerHandler('rent-exempt', data));
        socket.on('tax-paid', (data) => triggerHandler('tax-paid', data));
        socket.on('utility-paid', (data) => triggerHandler('utility-paid', data));
        socket.on('transport-paid', (data) => triggerHandler('transport-paid', data));
        socket.on('station-paid', (data) => triggerHandler('station-paid', data));
        socket.on('station-ownership-updated', (data) => triggerHandler('station-ownership-updated', data));

        // 特殊格子事件
        socket.on('chance-drawn', (data) => triggerHandler('chance-drawn', data));
        socket.on('destiny-drawn', (data) => triggerHandler('destiny-drawn', data));
        socket.on('player-jailed', (data) => triggerHandler('player-jailed', data));
        socket.on('jail-released', (data) => triggerHandler('jail-released', data));

        // 玩家状态事件
        socket.on('player-bankrupt', (data) => triggerHandler('player-bankrupt', data));
        socket.on('bankruptcy-requested', (data) => triggerHandler('bankruptcy-requested', data));
        socket.on('player:disconnected', (data) => triggerHandler('player:disconnected', data));
        socket.on('player:offline', (data) => triggerHandler('player:offline', data));

        // 拍卖事件
        socket.on('auction-started', (data) => triggerHandler('auction-started', data));
        socket.on('auction-bid', (data) => triggerHandler('auction-bid', data));
        socket.on('auction-skip', (data) => triggerHandler('auction-skip', data));
        socket.on('auction-next-turn', (data) => triggerHandler('auction-next-turn', data));
        socket.on('auction-ended', (data) => triggerHandler('auction-ended', data));
        socket.on('auction-countdown', (data) => triggerHandler('auction-countdown', data));

        // 游戏结束事件
        socket.on('game-ending', (data) => triggerHandler('game-ending', data));
        socket.on('game-ended', (data) => triggerHandler('game-ended', data));

        // 聊天事件
        socket.on('chat:message', (data) => triggerHandler('chat:message', data));

        // 交易事件
        socket.on('trade:offer', (data) => triggerHandler('trade:offer', data));
        socket.on('trade:accepted', (data) => triggerHandler('trade:accepted', data));
        socket.on('trade:rejected', (data) => triggerHandler('trade:rejected', data));
        socket.on('trade:cancelled', (data) => triggerHandler('trade:cancelled', data));
        socket.on('trade:completed', (data) => triggerHandler('trade:completed', data));
    }

    // ==================== 触发事件处理器 ====================
    function triggerHandler(eventName, data) {
        if (eventHandlers[eventName] && typeof eventHandlers[eventName] === 'function') {
            eventHandlers[eventName](data);
        }
    }

    // ==================== 心跳机制 ====================
    function startHeartbeat() {
        stopHeartbeat();
        heartbeatInterval = setInterval(() => {
            if (socket && socketConnected) {
                socket.emit('ping');
            }
        }, GameConfig.SOCKET.HEARTBEAT_INTERVAL || 25000);
    }

    function stopHeartbeat() {
        if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
            heartbeatInterval = null;
        }
    }

    // ==================== 发送事件 ====================
    /**
     * 发送Socket事件（带回调）
     * @param {string} event - 事件名
     * @param {Object} data - 数据
     * @param {Function} callback - 回调函数
     */
    function emit(event, data = {}, callback) {
        console.log('[SocketManager.emit] 事件:', event, '数据:', data);
        console.log('[SocketManager.emit] socketConnected:', socketConnected, 'socket:', socket ? '存在' : 'null');

        if (!socket || !socketConnected) {
            console.log('[SocketManager.emit] ❌ 未连接服务器');
            if (callback) callback({ success: false, error: '未连接服务器' });
            return;
        }

        socket.emit(event, data, (response) => {
            console.log('[SocketManager.emit] 事件', event, '响应:', response);
            if (callback) callback(response);
        });
    }

    // ==================== 获取连接状态 ====================
    function isConnected() {
        return socketConnected;
    }

    // ==================== 获取Socket实例 ====================
    function getSocket() {
        return socket;
    }

    // ==================== 断开连接 ====================
    function disconnect() {
        stopHeartbeat();
        if (socket) {
            socket.disconnect();
            socket = null;
            socketConnected = false;
        }
    }

    // ==================== 重新连接 ====================
    function reconnect() {
        if (socket) {
            socket.connect();
        }
    }

    // ==================== 注册事件处理器 ====================
    function registerHandlers(handlers) {
        eventHandlers = { ...eventHandlers, ...handlers };
    }

    // ==================== 公共接口 ====================
    return {
        init,
        emit,
        isConnected,
        getSocket,
        disconnect,
        reconnect,
        registerHandlers,
        startHeartbeat,
        stopHeartbeat
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SocketManager;
}
