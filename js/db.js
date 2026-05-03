/**
 * 数据库连接管理模块
 * 基于 mysql2 连接池，统一管理数据库连接
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// 从 .env 读取配置
function loadEnv() {
    const envPath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(envPath)) {
        console.warn('[DB] .env 文件不存在，将使用默认配置');
    }
    const content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    const env = {};
    content.split('\n').forEach(line => {
        const [key, ...vals] = line.split('=');
        if (key && key.trim()) {
            env[key.trim()] = vals.join('=').trim();
        }
    });
    return env;
}

const env = loadEnv();

const DB_CONFIG = {
    host:     env.DB_HOST     || 'localhost',
    port:     parseInt(env.DB_PORT) || 3306,
    database: env.DB_NAME     || 'mypet',
    user:     env.DB_USER     || 'root',
    password: env.DB_PASSWORD || '',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4'
};

// 创建连接池
let pool = null;

function getPool() {
    if (!pool) {
        pool = mysql.createPool(DB_CONFIG);
        console.log(`[DB] 连接池已创建 (${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database})`);
    }
    return pool;
}

// 执行查询（带参数）
async function query(sql, params) {
    const p = getPool();
    try {
        // 使用 pool.query 而不是 pool.execute，避免预处理语句的参数类型问题
        const [rows] = await p.query(sql, params);
        return rows;
    } catch (err) {
        console.error('[DB] 查询失败:', sql, '\n  参数:', params, '\n  错误:', err.message);
        throw err;
    }
}

// 获取连接（用于事务等场景）
async function getConnection() {
    return getPool().getConnection();
}

// 测试连接
async function testConnection() {
    try {
        const p = getPool();
        await p.query('SELECT 1');
        console.log('[DB] 数据库连接正常');
        return true;
    } catch (err) {
        console.error('[DB] 数据库连接失败:', err.message);
        return false;
    }
}

// 关闭连接池
async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
        console.log('[DB] 连接池已关闭');
    }
}

module.exports = {
    query,
    getConnection,
    testConnection,
    closePool,
    getPool
};