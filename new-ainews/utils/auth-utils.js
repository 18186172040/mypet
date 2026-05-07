const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_this_in_production';

function signToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

function checkAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, msg: '未登录或无有效令牌' });
  }
  const token = authHeader.split(' ')[1];
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ code: 401, msg: '令牌无效或已过期' });
  }
  if (payload.role !== 'admin') {
    return res.status(403).json({ code: 403, msg: '无管理员权限' });
  }
  req.user = { ...payload, userId: parseInt(payload.userId, 10) };
  next();
}

function checkAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, msg: '未登录' });
  }
  const token = authHeader.split(' ')[1];
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ code: 401, msg: '令牌无效或已过期' });
  }
  req.user = { ...payload, userId: parseInt(payload.userId, 10) };
  next();
}

module.exports = {
  SECRET,
  signToken,
  verifyToken,
  checkAdmin,
  checkAuth,
};