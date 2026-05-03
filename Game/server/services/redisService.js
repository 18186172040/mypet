/**
 * Redis 缓存服务
 * 负责游戏状态的存储、读取和过期管理
 * Redis 是可选的，未连接时使用内存存储
 *
 * 设计原则：
 * 1. 以 room:{房间ID} 为键的 Hash 结构存储房间数据
 * 2. 以 user:{用户ID} 为键的存储结构存储用户会话
 * 3. 游戏状态实时更新，房间空闲时设置过期时间
 * 4. 断线重连时从 Redis 恢复数据
 */

const Redis = require('ioredis');
const { REDIS_CONFIG } = require('./dbConfig');
const GAME_CONFIG = require('../config/gameConfig');

class RedisService {
    constructor() {
        this.client = null;
        this.connected = false;
        this.connecting = false;
        // 内存存储（Redis不可用时使用）
        this.memoryStore = new Map();
    }

    /**
     * 初始化 Redis 连接
     */
    async init() {
        if (this.connected || this.connecting) {
            return;
        }

        this.connecting = true;

        try {
            const redisConfig = REDIS_CONFIG;
            
            // 检查是否配置了Redis
            if (!redisConfig.host) {
                console.warn('⚠️ Redis 未配置，服务器将以内存模式运行');
                this.connecting = false;
                return;
            }

            const redisOptions = {
                host: redisConfig.host,
                port: redisConfig.port,
                password: redisConfig.password || undefined,
                connectTimeout: 3000,
                maxRetriesPerRequest: 1,
                enableOfflineQueue: false,
                retryStrategy: () => null
            };

            this.client = new Redis(redisOptions);

            const timeout = setTimeout(() => {
                if (!this.connected) {
                    this.client.disconnect();
                    console.warn('⚠️ Redis 连接超时，服务器将以内存模式运行');
                    this.connecting = false;
                }
            }, 3000);

            this.client.on('ready', () => {
                clearTimeout(timeout);
                this.connected = true;
                this.connecting = false;
                console.log(`✅ Redis 连接成功 (${redisConfig.host}:${redisConfig.port})`);
            });

            this.client.on('error', (err) => {
                if (!this.connected && !this.connecting) {
                    console.warn(`⚠️ Redis 连接失败: ${err.message}`);
                }
            });

            this.client.on('close', () => {
                this.connected = false;
            });

            await this.client.ping();
            this.connected = true;
            this.connecting = false;
            console.log(`✅ Redis 连接成功 (${redisConfig.host}:${redisConfig.port})`);

        } catch (error) {
            console.warn(`⚠️ Redis 连接失败: ${error.message}`);
            console.warn('⚠️ 服务器将以内存模式运行（无状态持久化）');
            this.connected = false;
            this.connecting = false;
        }
    }

    /**
     * 检查是否已连接
     */
    isConnected() {
        return this.connected && this.client && this.client.status === 'ready';
    }

    // ==================== 内存存储辅助方法 ====================

    _getMemoryKey(key) {
        return `memory:${key}`;
    }

    _getFromMemory(key) {
        const memKey = this._getMemoryKey(key);
        const data = this.memoryStore.get(memKey);
        return data ? JSON.parse(data) : null;
    }

    _setToMemory(key, value) {
        const memKey = this._getMemoryKey(key);
        this.memoryStore.set(memKey, JSON.stringify(value));
    }

    _deleteFromMemory(key) {
        this.memoryStore.delete(this._getMemoryKey(key));
    }

    // ==================== 房间数据存储 ====================

    /**
     * 创建房间数据
     */
    async createRoom(roomId, roomData) {
        const key = `room:${roomId}`;
        const roomInfo = {
            id: roomId,
            name: roomData.name || '游戏房间',
            code: roomData.code || '',
            hostId: roomData.hostId || '',
            status: 'waiting',
            createdAt: Date.now(),
            players: roomData.players || [],
            currentPlayers: (roomData.players || []).length,
            maxPlayers: roomData.maxPlayers || 4,
            settings: roomData.settings || {},
            lastActivity: Date.now()
        };

        if (this.isConnected()) {
            try {
                await this.client.hset(key, {
                    ...roomInfo,
                    players: JSON.stringify(roomInfo.players),
                    settings: JSON.stringify(roomInfo.settings),
                    createdAt: String(roomInfo.createdAt),
                    lastActivity: String(roomInfo.lastActivity)
                });
                await this.client.expire(key, 1800);
            } catch (error) {
                this._setToMemory(key, roomInfo);
            }
        } else {
            this._setToMemory(key, roomInfo);
        }

        return roomInfo;
    }

    /**
     * 获取房间数据
     */
    async getRoom(roomId) {
        const key = `room:${roomId}`;

        if (this.isConnected()) {
            try {
                const data = await this.client.hgetall(key);
                if (!data || Object.keys(data).length === 0) return null;
                return this._parseRoomData(data);
            } catch (error) {
                return this._getFromMemory(key);
            }
        } else {
            return this._getFromMemory(key);
        }
    }

    /**
     * 更新房间数据
     */
    async updateRoom(roomId, updates) {
        const key = `room:${roomId}`;

        if (this.isConnected()) {
            try {
                const fields = {};
                for (const [field, value] of Object.entries(updates)) {
                    if (typeof value === 'object' && value !== null) {
                        fields[field] = JSON.stringify(value);
                    } else {
                        fields[field] = String(value);
                    }
                }
                await this.client.hset(key, fields);
                await this.client.expire(key, 1800);
            } catch (error) {
                const room = this._getFromMemory(key);
                if (room) {
                    Object.assign(room, updates);
                    this._setToMemory(key, room);
                }
            }
        }
        return true;
    }

    /**
     * 删除房间
     */
    async deleteRoom(roomId) {
        const roomKey = `room:${roomId}`;
        const gameKey = `game:${roomId}`;

        if (this.isConnected()) {
            try {
                await this.client.del(roomKey, gameKey);
            } catch (error) {
                this._deleteFromMemory(roomKey);
                this._deleteFromMemory(gameKey);
            }
        } else {
            this._deleteFromMemory(roomKey);
            this._deleteFromMemory(gameKey);
        }
        return true;
    }

    /**
     * 获取所有等待中的房间
     */
    async getWaitingRooms() {
        if (this.isConnected()) {
            try {
                const keys = await this.client.keys('room:*');
                const rooms = [];
                for (const key of keys) {
                    const data = await this.client.hgetall(key);
                    if (data && data.status === 'waiting') {
                        rooms.push(this._parseRoomData(data));
                    }
                }
                return rooms;
            } catch (error) {
                return this._getMemoryWaitingRooms();
            }
        } else {
            return this._getMemoryWaitingRooms();
        }
    }

    _getMemoryWaitingRooms() {
        const rooms = [];
        for (const [key, value] of this.memoryStore.entries()) {
            if (key.startsWith('memory:room:')) {
                const room = JSON.parse(value);
                if (room.status === 'waiting') {
                    rooms.push(room);
                }
            }
        }
        return rooms;
    }

    // ==================== 游戏状态存储 ====================

    /**
     * 保存游戏状态
     */
    async saveGameState(roomId, gameState) {
        const key = `game:${roomId}`;

        if (this.isConnected()) {
            try {
                await this.client.set(key, JSON.stringify(gameState));
                if (gameState.status === 'ended') {
                    await this.client.expire(key, 300);
                }
                return true;
            } catch (error) {
                this._setToMemory(key, gameState);
                return false;
            }
        } else {
            this._setToMemory(key, gameState);
            return false;
        }
    }

    /**
     * 获取游戏状态
     */
    async getGameState(roomId) {
        const key = `game:${roomId}`;

        if (this.isConnected()) {
            try {
                const data = await this.client.get(key);
                return data ? JSON.parse(data) : null;
            } catch (error) {
                return this._getFromMemory(key);
            }
        } else {
            return this._getFromMemory(key);
        }
    }

    /**
     * 删除游戏状态
     */
    async deleteGameState(roomId) {
        const key = `game:${roomId}`;
        if (this.isConnected()) {
            try { await this.client.del(key); } catch (e) {}
        }
        this._deleteFromMemory(key);
        return true;
    }

    // ==================== 用户会话管理 ====================

    /**
     * 保存用户会话
     */
    async saveUserSession(userId, sessionData) {
        if (!this.isConnected()) return false;
        const key = `user:${userId}`;
        try {
            await this.client.hset(key, {
                ...sessionData,
                loginAt: String(Date.now()),
                lastActive: String(Date.now())
            });
            await this.client.expire(key, 86400);
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * 获取用户会话
     */
    async getUserSession(userId) {
        if (!this.isConnected()) return null;
        try {
            return await this.client.hgetall(`user:${userId}`);
        } catch (error) {
            return null;
        }
    }

    /**
     * 更新用户活跃时间
     */
    async updateUserActivity(userId) {
        if (!this.isConnected()) return false;
        try {
            await this.client.hset(`user:${userId}`, 'lastActive', String(Date.now()));
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * 删除用户会话
     */
    async deleteUserSession(userId) {
        if (!this.isConnected()) return false;
        try {
            await this.client.del(`user:${userId}`);
            return true;
        } catch (error) {
            return false;
        }
    }

    // ==================== 断线重连处理 ====================

    async getDisconnectedPlayerState(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        if (!gameState || !gameState.players) return null;
        return gameState.players.find(p => p.id === playerId) || null;
    }

    async markPlayerDisconnected(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        if (!gameState || !gameState.players) return false;
        const player = gameState.players.find(p => p.id === playerId);
        if (player) {
            player.disconnected = true;
            player.disconnectedAt = Date.now();
            await this.saveGameState(roomId, gameState);
        }
        return true;
    }

    async markPlayerReconnected(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        if (!gameState || !gameState.players) return false;
        const player = gameState.players.find(p => p.id === playerId);
        if (player) {
            player.disconnected = false;
            player.lastActive = Date.now();
            await this.saveGameState(roomId, gameState);
        }
        return true;
    }

    // ==================== 分布式锁 ====================

    async acquireLock(lockKey, ttl = 5000) {
        if (!this.isConnected()) return true;
        try {
            const result = await this.client.set(`lock:${lockKey}`, '1', 'PX', ttl, 'NX');
            return result === 'OK';
        } catch (error) {
            return true;
        }
    }

    async releaseLock(lockKey) {
        if (!this.isConnected()) return;
        try {
            await this.client.del(`lock:${lockKey}`);
        } catch (error) {}
    }

    // ==================== 辅助方法 ====================

    _parseRoomData(data) {
        return {
            id: data.id,
            name: data.name,
            code: data.code,
            hostId: data.hostId,
            status: data.status,
            createdAt: parseInt(data.createdAt) || Date.now(),
            players: data.players ? JSON.parse(data.players) : [],
            currentPlayers: parseInt(data.currentPlayers) || (data.players ? JSON.parse(data.players).length : 0),
            maxPlayers: parseInt(data.maxPlayers) || 4,
            settings: data.settings ? JSON.parse(data.settings) : {},
            lastActivity: parseInt(data.lastActivity) || Date.now()
        };
    }

    async close() {
        if (this.client) {
            try {
                await this.client.quit();
            } catch (error) {}
            this.client = null;
            this.connected = false;
            this.connecting = false;
            console.log('[Redis] 连接已关闭');
        }
    }
}

module.exports = new RedisService();
