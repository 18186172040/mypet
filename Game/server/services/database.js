/**
 * MySQL 数据库服务
 * 负责数据库连接管理和基础操作
 * 使用 PetDigital 的 mypet 数据库
 */

const mysql = require('mysql2/promise');
const { DB_CONFIG } = require('./dbConfig');

class Database {
    constructor() {
        this.pool = null;
        this.initialized = false;
    }

    /**
     * 初始化数据库连接池
     */
    async init() {
        if (this.initialized) {
            return;
        }

        try {
            this.pool = mysql.createPool(DB_CONFIG);

            // 测试连接
            const connection = await this.pool.getConnection();
            console.log(`✅ MySQL 连接成功 (${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database})`);
            connection.release();

            this.initialized = true;
        } catch (error) {
            console.error(`❌ MySQL 连接失败: ${error.message}`);
            throw error;
        }
    }

    /**
     * 执行查询
     * @param {string} sql - SQL语句
     * @param {Array} params - 参数
     */
    async query(sql, params = []) {
        if (!this.pool) {
            throw new Error('数据库未初始化');
        }
        const [results] = await this.pool.execute(sql, params);
        return results;
    }

    /**
     * 执行多条语句
     * @param {string} sql - SQL语句
     */
    async execute(sql) {
        if (!this.pool) {
            throw new Error('数据库未初始化');
        }
        return await this.pool.execute(sql);
    }

    /**
     * 获取连接
     */
    async getConnection() {
        if (!this.pool) {
            throw new Error('数据库未初始化');
        }
        return await this.pool.getConnection();
    }

    /**
     * 测试连接
     */
    async testConnection() {
        try {
            if (!this.pool) {
                await this.init();
            }
            await this.pool.query('SELECT 1');
            return true;
        } catch (error) {
            console.error('[DB] 连接测试失败:', error.message);
            return false;
        }
    }

    /**
     * 关闭连接池
     */
    async close() {
        if (this.pool) {
            await this.pool.end();
            this.pool = null;
            this.initialized = false;
            console.log('[DB] MySQL 连接池已关闭');
        }
    }

    // ==================== 游戏历史相关方法 ====================

    /**
     * 保存游戏历史记录
     * @param {Object} gameData - 游戏数据
     */
    async saveGameHistory(gameData) {
        const sql = `
            INSERT INTO game_history (id, room_code, winner_id, winner_name, total_turns, players, final_assets, duration, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const params = [
            gameData.id,
            gameData.roomCode,
            gameData.winnerId || null,
            gameData.winnerName || null,
            gameData.totalTurns || 0,
            JSON.stringify(gameData.players || []),
            JSON.stringify(gameData.finalAssets || {}),
            gameData.duration || 0,
            gameData.createdAt || new Date()
        ];
        return await this.query(sql, params);
    }

    /**
     * 获取用户的游戏历史记录
     * @param {string} userId - 用户ID
     * @param {number} limit - 返回记录数，默认20
     * @param {number} offset - 偏移量，默认0
     */
    async getGameHistoryByUserId(userId, limit = 20, offset = 0) {
        // 确保 limit 和 offset 是数字类型
        limit = parseInt(limit) || 20;
        offset = parseInt(offset) || 0;

        const sql = `
            SELECT * FROM game_history
            WHERE JSON_EXTRACT(players, '$[*].userId') LIKE ?
            ORDER BY created_at DESC
            LIMIT ${limit} OFFSET ${offset}
        `;
        return await this.query(sql, [`%${userId}%`]);
    }

    /**
     * 获取游戏历史详情
     * @param {string} historyId - 历史记录ID
     */
    async getGameHistoryById(historyId) {
        const sql = `SELECT * FROM game_history WHERE id = ?`;
        const results = await this.query(sql, [historyId]);
        if (results.length > 0) {
            const record = results[0];
            // 解析 JSON 字段
            record.players = JSON.parse(record.players);
            record.final_assets = record.final_assets ? JSON.parse(record.final_assets) : {};
            return record;
        }
        return null;
    }
}

module.exports = new Database();
