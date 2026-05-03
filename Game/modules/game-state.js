/**
 * 游戏状态管理模块 - 宠物大富翁
 * =============================================
 * 管理游戏的全局状态和状态转换
 * =============================================
 */

const GameState = (function() {
    'use strict';

    // ==================== 初始状态定义 ====================
    const INITIAL_STATE = {
        // 房间状态
        currentRoom: null,
        roomCode: '',
        isHost: false,

        // 玩家状态
        localPlayerIndex: 0,
        localPlayerId: null,
        players: [],
        playerReady: {},

        // 游戏进程状态
        currentPlayerIndex: 0,
        gameStarted: false,

        // 回合状态
        waitingForBuy: false,
        waitingForDice: true,
        waitingForEndTurn: false,
        diceRolled: false,
        isAnimating: false,

        // 地产状态
        properties: {},           // { cellId: ownerIndex }
        propertyHouses: {},       // { cellId: houseLevel }
        mortgagedProperties: {}, // { cellId: true }
        pendingProperty: null,
        pendingPropertyCellId: null,

        // 交易状态
        pendingTrade: null,

        // 拍卖状态
        auction: null,

        // 重连状态
        isReconnecting: false,

        // 聊天日志
        eventLogs: []
    };

    // ==================== 当前状态 ====================
    let state = { ...INITIAL_STATE };

    // ==================== 状态重置 ====================
    /**
     * 重置游戏状态到初始值
     */
    function reset() {
        state = {
            ...INITIAL_STATE,
            playerReady: {},
            properties: {},
            propertyHouses: {},
            mortgagedProperties: {},
            eventLogs: []
        };
    }

    // ==================== 获取状态 ====================
    /**
     * 获取完整游戏状态
     * @returns {Object} 当前游戏状态
     */
    function getState() {
        return { ...state };
    }

    /**
     * 获取状态中的特定字段
     * @param {string} key - 字段名
     * @returns {*} 字段值
     */
    function get(key) {
        return state[key];
    }

    // ==================== 设置状态 ====================
    /**
     * 更新游戏状态（合并）
     * @param {Object} updates - 要更新的字段
     */
    function update(updates) {
        state = { ...state, ...updates };
    }

    /**
     * 设置状态中的特定字段
     * @param {string} key - 字段名
     * @param {*} value - 字段值
     */
    function set(key, value) {
        state[key] = value;
    }

    // ==================== 房间状态 ====================
    /**
     * 设置当前房间
     * @param {Object} room - 房间对象
     */
    function setRoom(room) {
        state.currentRoom = room;
        state.roomCode = room?.code || '';
        state.isHost = room?.hostId === state.localPlayerId;
    }

    /**
     * 获取当前房间
     * @returns {Object|null} 房间对象
     */
    function getRoom() {
        return state.currentRoom;
    }

    // ==================== 玩家状态 ====================
    /**
     * 设置本地玩家索引
     * @param {number} index - 玩家索引
     */
    function setLocalPlayer(index) {
        state.localPlayerIndex = index;
        if (state.currentRoom?.players) {
            state.localPlayerId = state.currentRoom.players[index]?.id;
        }
    }

    /**
     * 获取当前玩家
     * @returns {Object|null} 当前玩家对象
     */
    function getCurrentPlayer() {
        return state.players?.[state.currentPlayerIndex] || null;
    }

    /**
     * 获取本地玩家
     * @returns {Object|null} 本地玩家对象
     */
    function getLocalPlayer() {
        return state.players?.[state.localPlayerIndex] || null;
    }

    /**
     * 检查是否是本地玩家的回合
     * @returns {boolean}
     */
    function isMyTurn() {
        const current = getCurrentPlayer();
        return current && current.id === state.localPlayerId;
    }

    /**
     * 更新玩家信息
     * @param {Array} players - 玩家数组
     */
    function setPlayers(players) {
        state.players = players || [];
    }

    /**
     * 更新单个玩家信息
     * @param {Object} playerData - 玩家数据
     */
    function updatePlayer(playerData) {
        const index = state.players.findIndex(p => p.id === playerData.id);
        if (index >= 0) {
            state.players[index] = { ...state.players[index], ...playerData };
        }
    }

    // ==================== 回合状态 ====================
    /**
     * 检查是否等待掷骰子
     * @returns {boolean}
     */
    function isWaitingForDice() {
        return state.waitingForDice;
    }

    /**
     * 设置等待掷骰子状态
     * @param {boolean} waiting
     */
    function setWaitingForDice(waiting) {
        state.waitingForDice = waiting;
        if (waiting) {
            state.diceRolled = false;
        }
    }

    /**
     * 检查是否已掷骰子
     * @returns {boolean}
     */
    function hasRolledDice() {
        return state.diceRolled;
    }

    /**
     * 设置骰子已掷出
     */
    function setDiceRolled() {
        state.diceRolled = true;
        state.waitingForDice = false;
    }

    /**
     * 检查是否等待购买
     * @returns {boolean}
     */
    function isWaitingForBuy() {
        return state.waitingForBuy;
    }

    /**
     * 设置等待购买状态
     * @param {boolean} waiting
     * @param {Object} property - 待购买的地产
     */
    function setWaitingForBuy(waiting, property = null) {
        state.waitingForBuy = waiting;
        state.pendingProperty = waiting ? property : null;
        state.pendingPropertyCellId = waiting ? property?.id : null;
    }

    /**
     * 检查是否等待结束回合
     * @returns {boolean}
     */
    function isWaitingForEndTurn() {
        return state.waitingForEndTurn;
    }

    /**
     * 设置等待结束回合状态
     * @param {boolean} waiting
     */
    function setWaitingForEndTurn(waiting) {
        state.waitingForEndTurn = waiting;
    }

    // ==================== 地产状态 ====================
    /**
     * 获取地产所有者
     * @param {number} cellId - 格子ID
     * @returns {number|null} 所有者索引
     */
    function getPropertyOwner(cellId) {
        return state.properties[cellId] ?? state.properties[String(cellId)] ?? null;
    }

    /**
     * 设置地产所有者
     * @param {number} cellId - 格子ID
     * @param {number} ownerIndex - 所有者索引
     */
    function setPropertyOwner(cellId, ownerIndex) {
        state.properties[String(cellId)] = ownerIndex;
    }

    /**
     * 检查地产是否已被购买
     * @param {number} cellId - 格子ID
     * @returns {boolean}
     */
    function isPropertyOwned(cellId) {
        return getPropertyOwner(cellId) !== null;
    }

    /**
     * 获取地产房屋等级
     * @param {number} cellId - 格子ID
     * @returns {number} 房屋等级 (0-5, 5表示酒店)
     */
    function getHouseLevel(cellId) {
        return state.propertyHouses[cellId] || 0;
    }

    /**
     * 设置地产房屋等级
     * @param {number} cellId - 格子ID
     * @param {number} level - 房屋等级
     */
    function setHouseLevel(cellId, level) {
        state.propertyHouses[cellId] = level;
    }

    /**
     * 检查地产是否抵押
     * @param {number} cellId - 格子ID
     * @returns {boolean}
     */
    function isPropertyMortgaged(cellId) {
        return !!state.mortgagedProperties[cellId];
    }

    /**
     * 设置地产抵押状态
     * @param {number} cellId - 格子ID
     * @param {boolean} mortgaged - 是否抵押
     */
    function setPropertyMortgaged(cellId, mortgaged) {
        if (mortgaged) {
            state.mortgagedProperties[cellId] = true;
        } else {
            delete state.mortgagedProperties[cellId];
        }
    }

    /**
     * 获取玩家拥有的地产列表
     * @param {number} playerIndex - 玩家索引
     * @returns {Array} 地产ID数组
     */
    function getPlayerProperties(playerIndex) {
        const properties = [];
        for (const [cellId, owner] of Object.entries(state.properties)) {
            if (owner === playerIndex) {
                properties.push(parseInt(cellId));
            }
        }
        return properties;
    }

    // ==================== 玩家资产计算 ====================
    /**
     * 计算玩家的总资产
     * @param {number} playerIndex - 玩家索引
     * @returns {number} 总资产
     */
    function calculatePlayerAssets(playerIndex) {
        const player = state.players[playerIndex];
        if (!player) return 0;

        let assets = player.money || 0;
        const properties = getPlayerProperties(playerIndex);

        for (const cellId of properties) {
            const cell = BOARD[cellId];
            if (!cell) continue;

            // 加上地产购买价格
            assets += cell.price;

            // 如果有房屋/酒店，加上建筑价值
            const houseLevel = getHouseLevel(cellId);
            if (houseLevel > 0 && cell.housePrice) {
                assets += cell.housePrice * houseLevel * GameConfig.BUILDING.SELL_PRICE_RATIO;
            }

            // 抵押中的地产只计算一半价值
            if (isPropertyMortgaged(cellId)) {
                assets -= cell.price * GameConfig.BUILDING.MORTGAGE_VALUE_RATIO;
            }
        }

        return assets;
    }

    // ==================== 动画状态 ====================
    /**
     * 检查是否正在动画中
     * @returns {boolean}
     */
    function isAnimating() {
        return state.isAnimating;
    }

    /**
     * 设置动画状态
     * @param {boolean} animating
     */
    function setAnimating(animating) {
        state.isAnimating = animating;
    }

    // ==================== 游戏日志 ====================
    /**
     * 添加游戏日志
     * @param {string} message - 日志消息
     * @param {string} type - 日志类型
     */
    function addLog(message, type = '') {
        state.eventLogs.push({
            message,
            type,
            timestamp: Date.now()
        });

        // 限制日志数量
        if (state.eventLogs.length > 100) {
            state.eventLogs.shift();
        }
    }

    /**
     * 获取游戏日志
     * @returns {Array} 日志数组
     */
    function getLogs() {
        return [...state.eventLogs];
    }

    /**
     * 清空游戏日志
     */
    function clearLogs() {
        state.eventLogs = [];
    }

    // ==================== 交易状态 ====================
    /**
     * 设置待处理交易
     * @param {Object} trade - 交易对象
     */
    function setPendingTrade(trade) {
        state.pendingTrade = trade;
    }

    /**
     * 清除待处理交易
     */
    function clearPendingTrade() {
        state.pendingTrade = null;
    }

    /**
     * 获取待处理交易
     * @returns {Object|null}
     */
    function getPendingTrade() {
        return state.pendingTrade;
    }

    // ==================== 拍卖状态 ====================
    /**
     * 设置拍卖状态
     * @param {Object} auction - 拍卖对象
     */
    function setAuction(auction) {
        state.auction = auction;
    }

    /**
     * 清除拍卖状态
     */
    function clearAuction() {
        state.auction = null;
    }

    /**
     * 获取拍卖状态
     * @returns {Object|null}
     */
    function getAuction() {
        return state.auction;
    }

    // ==================== 序列化/反序列化 ====================
    /**
     * 序列化状态用于存储
     * @returns {string}
     */
    function serialize() {
        return JSON.stringify(state);
    }

    /**
     * 从存储恢复状态
     * @param {string} data - 序列化的状态
     */
    function deserialize(data) {
        try {
            const parsed = JSON.parse(data);
            state = { ...INITIAL_STATE, ...parsed };
        } catch (e) {
            console.error('状态恢复失败:', e);
            reset();
        }
    }

    // ==================== 公共接口 ====================
    return {
        // 基础方法
        reset,
        getState,
        get,
        set,
        update,

        // 房间
        setRoom,
        getRoom,

        // 玩家
        setLocalPlayer,
        getCurrentPlayer,
        getLocalPlayer,
        setPlayers,
        updatePlayer,
        isMyTurn,

        // 回合
        isWaitingForDice,
        setWaitingForDice,
        hasRolledDice,
        setDiceRolled,
        isWaitingForBuy,
        setWaitingForBuy,
        isWaitingForEndTurn,
        setWaitingForEndTurn,

        // 地产
        getPropertyOwner,
        setPropertyOwner,
        isPropertyOwned,
        getHouseLevel,
        setHouseLevel,
        isPropertyMortgaged,
        setPropertyMortgaged,
        getPlayerProperties,
        calculatePlayerAssets,

        // 动画
        isAnimating,
        setAnimating,

        // 日志
        addLog,
        getLogs,
        clearLogs,

        // 交易
        setPendingTrade,
        clearPendingTrade,
        getPendingTrade,

        // 拍卖
        setAuction,
        clearAuction,
        getAuction,

        // 序列化
        serialize,
        deserialize
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameState;
}
