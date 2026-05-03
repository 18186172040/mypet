/**
 * 大富翁游戏 API 模块
 * 提供房间管理和游戏相关的辅助函数
 */

const roomService = require('../services/roomService');
const gameEngine = require('../services/gameEngine');
const database = require('../services/database');

/**
 * 获取房间列表
 */
async function handleGetRooms() {
    return await roomService.getRoomList();
}

/**
 * 获取房间详情
 */
async function handleGetRoom(roomId) {
    return await roomService.getRoom(roomId);
}

/**
 * 创建房间
 */
async function handleCreateRoom(options) {
    return await roomService.createRoom(options);
}

/**
 * 加入房间
 */
async function handleJoinRoom(roomCode, player) {
    return await roomService.joinRoom(roomCode, player);
}

/**
 * 离开房间
 */
async function handleLeaveRoom(roomId, playerId) {
    return await roomService.leaveRoom(roomId, playerId);
}

/**
 * 解散房间
 */
async function handleDissolveRoom(roomId, requesterId) {
    return await roomService.dissolveRoom(roomId, requesterId);
}

/**
 * 获取游戏状态
 */
async function handleGetGameState(roomId) {
    return await gameEngine.getGameState(roomId);
}

/**
 * 掷骰子
 */
async function handleRollDice(roomId, playerId) {
    return await gameEngine.rollDice(roomId, playerId);
}

/**
 * 购买地产
 */
async function handleBuyProperty(roomId, playerId, cellId) {
    return await gameEngine.buyProperty(roomId, playerId, cellId);
}

/**
 * 放弃购买
 */
async function handleSkipBuy(roomId, playerId) {
    return await gameEngine.skipPropertyPurchase(roomId, playerId);
}

/**
 * 获取服务器状态
 */
async function handleGetStatus() {
    const rooms = await roomService.getRoomList();
    return {
        success: true,
        data: {
            online: true,
            waitingRooms: rooms.length,
            uptime: process.uptime()
        }
    };
}

/**
 * 获取用户游戏历史
 * @param {string} userId - 用户ID
 * @param {number} limit - 返回记录数
 * @param {number} offset - 偏移量
 */
async function handleGetGameHistory(userId, limit = 20, offset = 0) {
    if (!userId) {
        return { success: false, error: 'USER_ID_REQUIRED' };
    }
    try {
        const history = await database.getGameHistoryByUserId(userId, limit, offset);
        return {
            success: true,
            data: history
        };
    } catch (error) {
        console.error('[API] 获取游戏历史失败:', error);
        return { success: false, error: error.message };
    }
}

/**
 * 获取游戏历史详情
 * @param {string} historyId - 历史记录ID
 */
async function handleGetGameHistoryDetail(historyId) {
    if (!historyId) {
        return { success: false, error: 'HISTORY_ID_REQUIRED' };
    }
    try {
        const record = await database.getGameHistoryById(historyId);
        if (!record) {
            return { success: false, error: 'HISTORY_NOT_FOUND' };
        }
        return {
            success: true,
            data: record
        };
    } catch (error) {
        console.error('[API] 获取游戏历史详情失败:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    handleGetRooms,
    handleGetRoom,
    handleCreateRoom,
    handleJoinRoom,
    handleLeaveRoom,
    handleDissolveRoom,
    handleGetGameState,
    handleRollDice,
    handleBuyProperty,
    handleSkipBuy,
    handleGetStatus,
    handleGetGameHistory,
    handleGetGameHistoryDetail
};