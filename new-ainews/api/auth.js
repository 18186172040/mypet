const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { signToken } = require('../utils/auth-utils');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ code: 400, msg: '用户名和密码不能为空' });
    }
    if (username.length < 3 || username.length > 50) {
      return res.status(400).json({ code: 400, msg: '用户名长度需在3-50个字符之间' });
    }
    if (password.length < 6) {
      return res.status(400).json({ code: 400, msg: '密码长度至少为6个字符' });
    }

    const existing = await db.queryOne('SELECT id FROM users WHERE username = ?', [username]);
    if (existing) {
      return res.status(409).json({ code: 409, msg: '用户名已存在' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const role = username === 'admin' ? 'admin' : 'user';
    const userId = await db.insert(
      'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
      [username, hashedPassword, role]
    );

    const token = signToken({ userId: userId.toString(), username, role });

    return res.status(201).json({
      code: 201, msg: '注册成功',
      data: { token, user: { id: userId, username, role } },
    });
  } catch (e) {
    console.error('[Auth] Register error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ code: 400, msg: '用户名和密码不能为空' });
    }

    const user = await db.queryOne('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) {
      return res.status(401).json({ code: 401, msg: '用户名或密码错误' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ code: 401, msg: '用户名或密码错误' });
    }

    await db.update('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

    const token = signToken({
      userId: user.id.toString(),
      username: user.username,
      role: user.role,
    });

    res.json({
      code: 200, msg: '登录成功',
      data: { token, user: { id: user.id, username: user.username, role: user.role } },
    });
  } catch (e) {
    console.error('[Auth] Login error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ code: 401, msg: '未登录' });
    }
    const token = authHeader.split(' ')[1];
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(token);
    if (!payload) {
      return res.status(401).json({ code: 401, msg: '令牌无效或已过期' });
    }
    res.json({
      code: 200,
      data: { id: parseInt(payload.userId, 10), username: payload.username, role: payload.role },
    });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.post('/verify-password', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ code: 401, msg: '未登录' });
    }
    const token = authHeader.split(' ')[1];
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(token);
    if (!payload) {
      return res.status(401).json({ code: 401, msg: '令牌无效或已过期' });
    }

    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ code: 400, msg: '请输入密码' });
    }

    const users = await db.query('SELECT password FROM users WHERE id = ?', [payload.userId]);
    if (!users || users.length === 0) {
      return res.status(404).json({ code: 404, msg: '用户不存在' });
    }

    const isMatch = await bcrypt.compare(password, users[0].password);
    if (!isMatch) {
      return res.status(401).json({ code: 401, msg: '密码错误' });
    }

    res.json({ code: 200, msg: '验证成功' });
  } catch (e) {
    console.error('[Auth] Verify password error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

router.post('/logout', (req, res) => {
  res.json({ code: 200, msg: '已退出登录' });
});

module.exports = router;
