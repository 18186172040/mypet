'use strict';

const express = require('express');
const db = require('./db');
const { checkAdmin } = require('../utils/auth-utils');

const router = express.Router();

// ==================== 用户管理 ====================
// GET /api/users - 获取用户列表
router.get('/', checkAdmin, async (req, res) => {
  try {
    const { role, search } = req.query;
    let sql = 'SELECT id, username, role, created_at, last_login FROM users';
    const params = [];
    const conditions = [];

    if (role) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (search) {
      conditions.push('username LIKE ?');
      params.push(`%${search}%`);
    }
    if (conditions.length) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY created_at DESC';

    const users = await db.query(sql, params);
    res.json({ code: 200, data: { users } });
  } catch (e) {
    console.error('[Users] List error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// DELETE /api/users/:id - 删除用户
router.delete('/:id', checkAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const user = await db.queryOne('SELECT role FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ code: 404, msg: '用户不存在' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ code: 403, msg: '不能删除管理员账号' });
    }

    await db.remove('DELETE FROM users WHERE id = ?', [id]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) {
    console.error('[Users] Delete error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// ==================== 对话记录 ====================
// chat_records 列名检测（不缓存，实时检测）
async function getChatIdCol() {
  try {
    const [cols] = await db.getPool().query('DESCRIBE chat_records');
    const names = cols.map(c => c.Field);
    if (names.includes('user_id')) return 'user_id';
    if (names.includes('admin_id')) return 'admin_id';
    return 'user_id';
  } catch (e) {
    console.warn('[ChatRecords] 检测列名失败:', e.message);
    return 'user_id';
  }
}

// GET /api/chat-records - 获取对话记录列表
router.get('/chat-records', checkAdmin, async (req, res) => {
  try {
    const { user_id, search } = req.query;
    const idCol = await getChatIdCol();

    let sql = `
      SELECT cr.id, cr.${idCol} as user_id, cr.role, cr.content, cr.created_at,
             u.username
      FROM chat_records cr
      LEFT JOIN users u ON u.id = cr.${idCol}
    `;
    const params = [];
    const conditions = [];

    if (user_id) {
      conditions.push(`cr.${idCol} = ?`);
      params.push(user_id);
    }
    if (search) {
      conditions.push('cr.content LIKE ?');
      params.push(`%${search}%`);
    }
    if (conditions.length) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY cr.created_at DESC LIMIT 200';

    const records = await db.query(sql, params);
    res.json({ code: 200, data: { records } });
  } catch (e) {
    console.error('[ChatRecords] List error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

module.exports = router;
