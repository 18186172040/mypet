'use strict';

const { exec } = require('child_process');
const path = require('path');
const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();

const SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_this_in_production';

function verifyAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: '未登录' });
  }
  const token = auth.slice(7);
  try {
    const decoded = jwt.verify(token, SECRET);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '仅管理员可执行此操作' });
    }
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ code: 401, message: 'Token 无效或已过期' });
  }
}

router.post('/run-script', verifyAdmin, (req, res) => {
  const { command } = req.body;
  if (!command || typeof command !== 'string') {
    return res.status(400).json({ code: 400, message: '缺少 command 参数' });
  }

  const dangerous = ['rm -rf', 'del /f /s /q', 'format', 'mkfs', 'dd if=', 'shutdown', 'reboot', 'powershell', 'cmd /c', 'curl ', 'wget '];
  const cmdLower = command.toLowerCase();
  for (const d of dangerous) {
    if (cmdLower.includes(d)) {
      return res.status(403).json({ code: 403, message: '禁止执行危险命令: ' + d });
    }
  }

  exec(command, { cwd: __dirname, timeout: 600000 }, (err, stdout, stderr) => {
    if (err) {
      return res.json({
        code: 500,
        success: false,
        message: err.message,
        stderr: stderr
      });
    }
    return res.json({
      code: 200,
      success: true,
      stdout: stdout,
      stderr: stderr
    });
  });
});

module.exports = router;