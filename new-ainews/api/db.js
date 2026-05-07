const mysql = require('mysql2/promise');

let pool = null;

function isConnected() {
  return pool !== null;
}

async function connectDB() {
  if (pool) return pool;

  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'ai_news',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4'
  };

  try {
    pool = mysql.createPool(config);
    const conn = await pool.getConnection();
    console.log(`[MySQL] Connected to ${config.host}:${config.port}/${config.database}`);
    conn.release();
    return pool;
  } catch (err) {
    console.error('[MySQL] Connection error:', err.message);
    console.error('[MySQL] 请确保 MySQL 已启动，并检查 .env 中的数据库配置');
    throw err;
  }
}

function getPool() {
  if (!pool) {
    throw new Error('Database not connected. Call connectDB() first.');
  }
  return pool;
}

async function query(sql, params) {
  const pool = getPool();
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function insert(sql, params) {
  const pool = getPool();
  const [result] = await pool.execute(sql, params);
  return result.insertId;
}

async function update(sql, params) {
  const pool = getPool();
  const [result] = await pool.execute(sql, params);
  return result.affectedRows;
}

async function remove(sql, params) {
  const pool = getPool();
  const [result] = await pool.execute(sql, params);
  return result.affectedRows;
}

module.exports = {
  connectDB,
  isConnected,
  getPool,
  query,
  queryOne,
  insert,
  update,
  remove
};
