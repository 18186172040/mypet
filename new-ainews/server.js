'use strict';

require('dotenv').config({ path: __dirname + '/.env' });
const express = require('express');
const path = require('path');
const { connectDB } = require('./api/db');

const authRouter = require('./api/auth');
const newsRouter = require('./api/news');
const aiRouter = require('./api/ai');
const reviewRouter = require('./api/review');
const usersRouter = require('./api/users');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-session-token');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// 禁用静态资源缓存（开发环境）
app.use((req, res, next) => {
  if (req.path.match(/\.(html|js|css|json)$/i)) {
    res.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.header('Pragma', 'no-cache');
    res.header('Expires', '0');
    res.header('Surrogate-Control', 'no-store');
  }
  next();
});

app.use(express.static(path.join(__dirname)));
app.use('/templates', express.static(path.join(__dirname, 'templates')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.use('/database', express.static(path.join(__dirname, 'database')));

app.use('/api/auth', authRouter);
app.use('/api/ai', aiRouter);
app.use('/api/review', reviewRouter);
app.use('/api/users', usersRouter);
app.use('/api/news', newsRouter);
app.use('/api/tools', require('./api/tools'));

const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_this_in_production';

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

connectDB().then(() => {
  console.log('[Server] MySQL connected, AI News server is ready.');
}).catch((err) => {
  console.error('[Server] MySQL connection failed:', err.message);
  console.error('[Server] 请确保 MySQL 已启动，并检查 .env 中的数据库配置');
  process.exit(1);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  AI News 服务已启动`);
  console.log(`  访问地址: http://localhost:${PORT}`);
  console.log(`  管理员入口: http://localhost:${PORT}/admin/admin.html`);
  console.log(`  默认管理员账号: admin / admin123`);
  console.log(`========================================`);
});

module.exports = app;
