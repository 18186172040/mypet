/**
 * 房间管理服务
 * 负责房间的创建、加入、准备、离开、解散等生命周期管理
 * 
 * 核心功能：
 * 1. 房间创建 - 验证参数，生成房间码，初始化房间数据
 * 2. 房间加入 - 验证房间状态，检查玩家数量
 * 3. 准备状态 - 玩家准备/取消准备
 * 4. 离开房间 - 处理玩家主动离开
 * 5. 解散房间 - 房主解散房间
 * 6. 自动清理 - 空闲超时自动清理
 * 7. MySQL持久化 - 房间信息持久化到数据库
 */

const { v4: uuidv4 } = require('uuid');
const redis = require('./redisService');
const config = require('../config/gameConfig');
const database = require('./database');

class RoomService {
    constructor() {
        // 内存中维护房间映射（用于快速查找）
        this.roomMap = new Map();
        // 定时器管理
        this.cleanupTimers = new Map();
    }

    /**
     * 创建房间
     * @param {Object} options - 创建选项
     * @param {string} options.hostId - 房主ID
     * @param {string} options.hostName - 房主名称
     * @param {string} options.roomName - 房间名称
     * @param {number} options.maxPlayers - 最大玩家数
     * @returns {Object} 房间信息
     */
    async createRoom(options) {
        const { hostId, hostName, roomName, maxPlayers = 4, petInfo } = options;

        // 生成唯一房间ID
        const roomId = uuidv4();
        // 生成4位房间码
        const roomCode = this.generateRoomCode();

        // 初始化房主玩家
        const hostPlayer = {
            id: hostId,
            name: hostName,
            avatar: (petInfo && petInfo.petAvatar) ? petInfo.petAvatar : PLAYER_AVATARS[0],
            avatarIndex: 0,
            ready: false,
            isHost: true,
            connected: true,
            joinedAt: Date.now(),
            // 存储用户宠物信息用于重连匹配
            userId: hostId,
            metadata: petInfo ? { userData: petInfo } : undefined
        };

        // 创建房间数据
        const roomData = {
            id: roomId,
            code: roomCode,
            name: roomName || '游戏房间',
            hostId: hostId,
            hostName: hostName,
            status: 'waiting', // waiting, playing, ended
            maxPlayers: Math.min(maxPlayers, config.MAX_PLAYERS),
            currentPlayers: 1,
            players: [hostPlayer],
            settings: {
                autoStart: false,
                turnTimeLimit: config.ROOM.TURN_TIMEOUT
            },
            createdAt: Date.now(),
            lastActivity: Date.now()
        };

        // 存储到 Redis
        await redis.createRoom(roomId, roomData);

        // 持久化到 MySQL
        await this.saveRoomToMySQL(roomData);

        // 内存缓存
        this.roomMap.set(roomId, roomData);

        // 设置房间清理定时器
        this.setCleanupTimer(roomId);

        console.log(`[Room] 房间创建成功: ${roomCode} (${roomId})`);

        return {
            success: true,
            room: this.sanitizeRoomData(roomData),
            roomId,
            roomCode
        };
    }

    /**
     * 加入房间
     * @param {string} roomCode - 房间码
     * @param {Object} player - 玩家信息
     */
    async joinRoom(roomCode, player) {
        // 查找房间
        const room = await this.findRoomByCode(roomCode);

        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND', message: '房间不存在' };
        }

        // 检查玩家是否已在房间中（断线重连）- 优先用 id 匹配
        let existingPlayer = room.players.find(p => p.id === player.id);

        // 如果 id 匹配失败，尝试通过 userId 或 name 匹配
        if (!existingPlayer) {
            const userId = player.petInfo?.userId || player.userId;
            const playerName = player.name;

            // 尝试通过 userId 匹配
            if (userId) {
                existingPlayer = room.players.find(p => p.userId === userId);
            }

            // 如果还是找不到，尝试通过 name 匹配
            if (!existingPlayer && playerName) {
                existingPlayer = room.players.find(p => p.name === playerName);
            }

            if (existingPlayer) {
                console.log(`[Room] 通过 ${userId ? 'userId' : 'name'} 匹��到玩家 ${existingPlayer.name} (${existingPlayer.id})`);
            }
        }

        if (existingPlayer) {
            // 断线重连：允许在任何游戏状态下重连
            existingPlayer.connected = true;
            existingPlayer.disconnected = false;
            // 更新玩家信息
            if (player.name && player.name !== existingPlayer.name) {
                existingPlayer.name = player.name;
            }
            if (player.petInfo) {
                existingPlayer.metadata = { userData: player.petInfo };
            }
            await redis.updateRoom(room.id, { players: room.players });
            await this.updateRoomInMySQL(room.id, { players: JSON.stringify(room.players) });

            console.log(`[Room] 玩家 ${player.name || existingPlayer.name} 断线重连到房间 ${roomCode}`);

            return {
                success: true,
                room: this.sanitizeRoomData(room),
                isReconnect: true,
                playerIndex: room.players.indexOf(existingPlayer)
            };
        }

        // 新玩家加入：只有在等待状态才能加入
        if (room.status !== 'waiting') {
            return { success: false, error: 'ROOM_NOT_WAITING', message: '游戏已开始或已结束' };
        }

        if (room.currentPlayers >= room.maxPlayers) {
            return { success: false, error: 'ROOM_FULL', message: '房间已满' };
        }

        // 添加新玩家
        const avatarIndex = room.players.length;
        const newPlayer = {
            id: player.id,
            name: player.name || `玩家${avatarIndex + 1}`,
            avatar: (player.petInfo && player.petInfo.petAvatar) ? player.petInfo.petAvatar : PLAYER_AVATARS[avatarIndex] || '🐾',
            avatarIndex: avatarIndex,
            ready: false,
            isHost: false,
            connected: true,
            joinedAt: Date.now(),
            // 存储用户宠物信息用于重连匹配
            userId: player.petInfo?.userId || player.id,
            metadata: player.petInfo ? { userData: player.petInfo } : undefined
        };

        room.players.push(newPlayer);
        room.currentPlayers = room.players.length;
        room.lastActivity = Date.now();

        // 更新 Redis
        await redis.updateRoom(room.id, {
            players: room.players,
            currentPlayers: room.currentPlayers,
            lastActivity: room.lastActivity
        });

        // 更新 MySQL
        await this.updateRoomInMySQL(room.id, {
            currentPlayers: room.currentPlayers,
            players: JSON.stringify(room.players)
        });

        // 刷新清理定时器
        this.refreshCleanupTimer(room.id);

        console.log(`[Room] 玩家 ${player.name} 加入房间 ${roomCode}`);

        return {
            success: true,
            room: this.sanitizeRoomData(room),
            isReconnect: false,
            playerIndex: room.players.indexOf(newPlayer)
        };
    }

    /**
     * 离开房间
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     */
    async leaveRoom(roomId, playerId) {
        const room = await redis.getRoom(roomId);
        
        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND' };
        }

        const playerIndex = room.players.findIndex(p => p.id === playerId);
        if (playerIndex === -1) {
            return { success: false, error: 'PLAYER_NOT_IN_ROOM' };
        }

        const player = room.players[playerIndex];
        const wasHost = player.isHost;

        // 从房间移除玩家
        room.players.splice(playerIndex, 1);
        room.currentPlayers = room.players.length;

        // 如果是游戏中的玩家，标记为断线
        if (room.status === 'playing') {
            // 游戏中的玩家离开视为放弃
            player.connected = false;
            player.abandoned = true;
        }

        // 如果没有玩家了，删除房间
        if (room.players.length === 0) {
            await redis.deleteRoom(roomId);
            await this.deleteRoomFromMySQL(roomId);
            this.roomMap.delete(roomId);
            this.clearCleanupTimer(roomId);
            console.log(`[Room] 房间 ${roomId} 已删除（无玩家）`);
            return { success: true, roomDeleted: true };
        }

        // 如果房主离开，转移房主
        if (wasHost && room.players.length > 0) {
            room.players[0].isHost = true;
            room.hostId = room.players[0].id;
            room.hostName = room.players[0].name;
            console.log(`[Room] 房主转移给 ${room.players[0].name}`);
        }

        // 如果等待中的房间只剩1人，取消所有准备状态
        if (room.status === 'waiting') {
            room.players.forEach(p => p.ready = false);
        }

        await redis.updateRoom(roomId, {
            players: room.players,
            currentPlayers: room.currentPlayers,
            hostId: room.hostId,
            lastActivity: Date.now()
        });

        // 更新 MySQL
        await this.updateRoomInMySQL(roomId, {
            currentPlayers: room.currentPlayers,
            players: JSON.stringify(room.players),
            hostId: room.hostId
        });

        this.refreshCleanupTimer(roomId);

        console.log(`[Room] 玩家 ${player.name} 离开房间 ${room.code}`);

        return {
            success: true,
            room: this.sanitizeRoomData(room),
            newHostId: wasHost ? room.hostId : null
        };
    }

    /**
     * 玩家准备/取消准备
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     */
    async toggleReady(roomId, playerId) {
        const room = await redis.getRoom(roomId);
        
        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND' };
        }

        if (room.status !== 'waiting') {
            return { success: false, error: 'GAME_ALREADY_STARTED' };
        }

        const player = room.players.find(p => p.id === playerId);
        if (!player) {
            return { success: false, error: 'PLAYER_NOT_IN_ROOM' };
        }

        player.ready = !player.ready;
        room.lastActivity = Date.now();

        await redis.updateRoom(roomId, {
            players: room.players,
            lastActivity: room.lastActivity
        });

        // 更新 MySQL
        await this.updateRoomInMySQL(roomId, {
            players: JSON.stringify(room.players)
        });

        this.refreshCleanupTimer(roomId);

        // 检查是否所有玩家都准备好了
        const allReady = room.players.every(p => p.ready);
        const minPlayers = config.MIN_PLAYERS;

        return {
            success: true,
            playerReady: player.ready,
            allReady: allReady,
            canStart: allReady && room.currentPlayers >= minPlayers,
            room: this.sanitizeRoomData(room)
        };
    }

    /**
     * 交换玩家座位
     * @param {string} roomId - 房间ID
     * @param {number} fromIndex - 第一个位置索引
     * @param {number} toIndex - 第二个位置索引
     */
    async swapSeats(roomId, fromIndex, toIndex) {
        const room = await redis.getRoom(roomId);

        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND' };
        }

        if (room.status !== 'waiting') {
            return { success: false, error: 'GAME_ALREADY_STARTED' };
        }

        // 验证索引有效性
        if (fromIndex < 0 || fromIndex >= room.players.length ||
            toIndex < 0 || toIndex >= room.players.length) {
            return { success: false, error: 'INVALID_INDEX' };
        }

        // 交换位置
        const temp = room.players[fromIndex];
        room.players[fromIndex] = room.players[toIndex];
        room.players[toIndex] = temp;

        room.lastActivity = Date.now();

        await redis.updateRoom(roomId, {
            players: room.players,
            lastActivity: room.lastActivity
        });

        // 更新 MySQL
        await this.updateRoomInMySQL(roomId, {
            players: JSON.stringify(room.players)
        });

        this.refreshCleanupTimer(roomId);

        return { success: true };
    }

    /**
     * 开始游戏
     * @param {string} roomId - 房间ID
     */
    async startGame(roomId) {
        const room = await redis.getRoom(roomId);
        
        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND' };
        }

        // 验证是否可以开始
        const readyPlayers = room.players.filter(p => p.ready);
        if (readyPlayers.length < config.MIN_PLAYERS) {
            return { 
                success: false, 
                error: 'NOT_ENOUGH_PLAYERS',
                message: `需要至少 ${config.MIN_PLAYERS} 名玩家准备才能开始` 
            };
        }

        // 更新房间状态
        room.status = 'playing';
        room.lastActivity = Date.now();
        room.gameStartedAt = Date.now();

        // 清除清理定时器（游戏进行中不需要清理）
        this.clearCleanupTimer(roomId);

        await redis.updateRoom(roomId, {
            status: 'playing',
            lastActivity: room.lastActivity,
            gameStartedAt: room.gameStartedAt
        });

        // 更新 MySQL
        await this.updateRoomInMySQL(roomId, {
            status: 'playing'
        });

        console.log(`[Room] 游戏开始于房间 ${room.code}`);

        return {
            success: true,
            room: this.sanitizeRoomData(room)
        };
    }

    /**
     * 解散房间
     * @param {string} roomId - 房间ID
     * @param {string} requesterId - 请求者ID
     */
    async dissolveRoom(roomId, requesterId) {
        const room = await redis.getRoom(roomId);
        
        if (!room) {
            return { success: false, error: 'ROOM_NOT_FOUND' };
        }

        // 只有房主可以解散
        if (room.hostId !== requesterId) {
            return { success: false, error: 'NOT_HOST' };
        }

        await redis.deleteRoom(roomId);
        await this.deleteRoomFromMySQL(roomId);
        this.roomMap.delete(roomId);
        this.clearCleanupTimer(roomId);

        console.log(`[Room] 房间 ${room.code} 已解散`);

        return { success: true };
    }

    /**
     * 获取房间信息
     * @param {string} roomId - 房间ID
     */
    async getRoom(roomId) {
        const room = await redis.getRoom(roomId);
        
        if (!room) {
            return null;
        }

        return this.sanitizeRoomData(room);
    }

    /**
     * 获取房间列表
     */
    async getRoomList() {
        try {
            // 只从 Redis 实时读取房间列表
            const rooms = await redis.getWaitingRooms();
            return rooms.map(room => this.sanitizeRoomData(room));
        } catch (error) {
            console.error('[Room] 获取房间列表失败:', error.message);
            return [];
        }
    }

    /**
     * 根据房间码查找房间
     */
    async findRoomByCode(code) {
        // 先从 Redis 查找所有房间（包括游戏进行中的）
        try {
            const keys = await redis.client.keys('room:*');
            for (const key of keys) {
                const data = await redis.client.hgetall(key);
                if (data && data.code && data.code.toUpperCase() === code.toUpperCase()) {
                    return this.sanitizeRoomData(redis._parseRoomData(data));
                }
            }
        } catch (e) {
            console.error('[Room] Redis 查找房间失败:', e.message);
        }

        // 如果 Redis 找不到，从 MySQL 查找
        try {
            const rooms = await this.getRoomsFromMySQL();
            const room = rooms.find(r => r.code.toUpperCase() === code.toUpperCase());
            if (room) return this.sanitizeRoomData(room);
        } catch (e) {
            console.error('[Room] MySQL 查找房间失败:', e.message);
        }

        return null;
    }

    // ==================== MySQL 持久化方法 ====================

    /**
     * 保存房间到 MySQL
     */
    async saveRoomToMySQL(room) {
        try {
            await database.query(
                `INSERT INTO monopoly_rooms (id, code, name, host_id, host_name, max_players, current_players, status, players, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                 ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    host_id = VALUES(host_id),
                    host_name = VALUES(host_name),
                    max_players = VALUES(max_players),
                    current_players = VALUES(current_players),
                    status = VALUES(status),
                    players = VALUES(players),
                    updated_at = NOW()`,
                [room.id, room.code, room.name, room.hostId, room.hostName || '', room.maxPlayers, room.currentPlayers || (room.players ? room.players.length : 0), room.status, JSON.stringify(room.players)]
            );
            console.log(`[Room-MySQL] 房间 ${room.code} 已保存到数据库`);
        } catch (error) {
            console.error('[Room-MySQL] 保存房间失败:', error.message);
            throw error;
        }
    }

    /**
     * 从 MySQL 获取等待中的房间列表
     */
    async getRoomsFromMySQL() {
        try {
            const results = await database.query(
                'SELECT * FROM monopoly_rooms WHERE status = ? ORDER BY created_at DESC',
                ['waiting']
            );
            
            return results.map(row => ({
                id: row.id,
                code: row.code,
                name: row.name,
                hostId: row.host_id,
                hostName: row.host_name,
                maxPlayers: row.max_players,
                currentPlayers: row.current_players || 0,
                status: row.status,
                players: typeof row.players === 'string' ? JSON.parse(row.players) : (row.players || []),
                createdAt: new Date(row.created_at).getTime(),
                lastActivity: new Date(row.updated_at).getTime()
            }));
        } catch (error) {
            console.error('[Room-MySQL] 获取房间列表失败:', error.message);
            throw error;
        }
    }

    /**
     * 更新 MySQL 中的房间
     */
    async updateRoomInMySQL(roomId, updates) {
        try {
            const setClause = [];
            const values = [];

            if (updates.name !== undefined) {
                setClause.push('name = ?');
                values.push(updates.name);
            }
            if (updates.hostId !== undefined) {
                setClause.push('host_id = ?');
                values.push(updates.hostId);
            }
            if (updates.status !== undefined) {
                setClause.push('status = ?');
                values.push(updates.status);
            }
            if (updates.maxPlayers !== undefined) {
                setClause.push('max_players = ?');
                values.push(updates.maxPlayers);
            }
            if (updates.currentPlayers !== undefined) {
                setClause.push('current_players = ?');
                values.push(updates.currentPlayers);
            }
            if (updates.players !== undefined) {
                setClause.push('players = ?');
                values.push(typeof updates.players === 'string' ? updates.players : JSON.stringify(updates.players));
            }

            if (setClause.length === 0) return;

            setClause.push('updated_at = NOW()');
            values.push(roomId);

            await database.query(
                `UPDATE monopoly_rooms SET ${setClause.join(', ')} WHERE id = ?`,
                values
            );
        } catch (error) {
            console.error('[Room-MySQL] 更新房间失败:', error.message);
        }
    }

    /**
     * 从 MySQL 删除房间
     */
    async deleteRoomFromMySQL(roomId) {
        try {
            await database.query('DELETE FROM monopoly_rooms WHERE id = ?', [roomId]);
            console.log(`[Room-MySQL] 房间 ${roomId} 已从数据库删除`);
        } catch (error) {
            console.error('[Room-MySQL] 删除房间失败:', error.message);
        }
    }

    // ==================== 私有方法 ====================

    /**
     * 生成4位房间码
     */
    generateRoomCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (let i = 0; i < 4; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }

    /**
     * 清理敏感数据后的房间信息
     */
    sanitizeRoomData(room) {
        return {
            id: room.id,
            code: room.code,
            name: room.name,
            hostId: room.hostId,
            hostName: room.hostName,
            status: room.status,
            maxPlayers: room.maxPlayers,
            currentPlayers: room.currentPlayers,
            players: (room.players || []).map(p => ({
                id: p.id,
                userId: p.userId,
                name: p.name,
                avatar: p.avatar,
                avatarIndex: p.avatarIndex,
                ready: p.ready,
                isHost: p.isHost,
                connected: p.connected
            })),
            settings: room.settings,
            createdAt: room.createdAt
        };
    }

    /**
     * 设置房间清理定时器
     */
    setCleanupTimer(roomId) {
        this.clearCleanupTimer(roomId);
        
        const timer = setTimeout(async () => {
            const room = await redis.getRoom(roomId);
            
            if (room && room.status === 'waiting') {
                // 无人操作的等待房间，自动解散
                await redis.deleteRoom(roomId);
                await this.deleteRoomFromMySQL(roomId);
                this.roomMap.delete(roomId);
                console.log(`[Room] 房间 ${room.code} 因超时自动解散`);
            }
        }, config.ROOM.MAX_IDLE_TIME);

        this.cleanupTimers.set(roomId, timer);
    }

    /**
     * 刷新清理定时器
     */
    refreshCleanupTimer(roomId) {
        this.setCleanupTimer(roomId);
    }

    /**
     * 清除清理定时器
     */
    clearCleanupTimer(roomId) {
        if (this.cleanupTimers.has(roomId)) {
            clearTimeout(this.cleanupTimers.get(roomId));
            this.cleanupTimers.delete(roomId);
        }
    }

    /**
     * 定期清理 MySQL 中的过期房间
     * 每5分钟执行一次
     */
    startPeriodicCleanup() {
        const CLEANUP_INTERVAL = 5 * 60 * 1000; // 5分钟
        
        setInterval(async () => {
            try {
                const rooms = await this.getRoomsFromMySQL();
                const now = Date.now();
                const maxIdle = config.ROOM.MAX_IDLE_TIME;
                let cleanedCount = 0;
                
                for (const room of rooms) {
                    if (room.lastActivity && (now - room.lastActivity > maxIdle)) {
                        await this.deleteRoomFromMySQL(room.id);
                        cleanedCount++;
                    }
                }
                
                if (cleanedCount > 0) {
                    console.log(`[Room] 定期清理: 删除了 ${cleanedCount} 个过期房间`);
                }
            } catch (error) {
                console.error('[Room] 定期清理失败:', error.message);
            }
        }, CLEANUP_INTERVAL);
        
        console.log('[Room] 已启动定期清理任务（每5分钟）');
    }
}

// 导出配置常量供内部使用
const PLAYER_AVATARS = config.PLAYER_AVATARS;

module.exports = new RoomService();
