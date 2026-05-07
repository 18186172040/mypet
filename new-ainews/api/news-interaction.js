'use strict';

const express = require('express');
const db = require('./db');
const router = express.Router();

// 验证登录中间件（评论/点赞需要登录）
function requireLogin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, msg: '请先登录' });
  }
  next();
}

// ========== 点赞 ==========

// GET /api/news/:id/likes - 获取点赞数及当前用户是否点赞
router.get('/:id/likes', async (req, res) => {
  try {
    const { id } = req.params;

    const countRow = await db.queryOne(
      'SELECT COUNT(*) as count FROM likes WHERE news_id = ?',
      [id]
    );
    const likeCount = countRow ? countRow.count : 0;

    // 检查当前用户是否点赞（如果有 token）
    let liked = false;
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      try {
        const { verifyToken } = require('../utils/auth-utils');
        const payload = verifyToken(auth.slice(7));
        if (payload) {
          const userLike = await db.queryOne(
            'SELECT id FROM likes WHERE news_id = ? AND user_id = ?',
            [id, parseInt(payload.userId, 10)]
          );
          liked = !!userLike;
        }
      } catch (e) { /* ignore */ }
    }

    res.json({ code: 200, data: { like_count: likeCount, liked } });
  } catch (e) {
    console.error('[Likes] Get error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// POST /api/news/:id/like - 点赞
router.post('/:id/like', requireLogin, async (req, res) => {
  try {
    const { id } = req.params;
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    // 检查新闻是否存在
    const news = await db.queryOne('SELECT id FROM news WHERE id = ?', [id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    // 查重
    const existing = await db.queryOne(
      'SELECT id FROM likes WHERE news_id = ? AND user_id = ?',
      [id, userId]
    );
    if (existing) {
      return res.status(409).json({ code: 409, msg: '已点过赞了' });
    }

    await db.insert('INSERT INTO likes (user_id, news_id) VALUES (?, ?)', [userId, id]);

    const countRow = await db.queryOne(
      'SELECT COUNT(*) as count FROM likes WHERE news_id = ?',
      [id]
    );

    res.json({ code: 200, data: { liked: true, like_count: countRow.count }, msg: '点赞成功' });
  } catch (e) {
    console.error('[Likes] Post error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// DELETE /api/news/:id/like - 取消点赞
router.delete('/:id/like', requireLogin, async (req, res) => {
  try {
    const { id } = req.params;
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    const result = await db.remove(
      'DELETE FROM likes WHERE news_id = ? AND user_id = ?',
      [id, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ code: 404, msg: '未点赞过' });
    }

    const countRow = await db.queryOne(
      'SELECT COUNT(*) as count FROM likes WHERE news_id = ?',
      [id]
    );

    res.json({ code: 200, data: { liked: false, like_count: countRow.count }, msg: '取消点赞' });
  } catch (e) {
    console.error('[Likes] Delete error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// ========== 评论 ==========

// GET /api/news/:id/comments - 获取评论列表
router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const comments = await db.query(
      `SELECT c.id, c.content, c.created_at,
              u.id as user_id, u.username
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.news_id = ?
       ORDER BY c.created_at ASC`,
      [id]
    );
    res.json({ code: 200, data: { comments } });
  } catch (e) {
    console.error('[Comments] List error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// POST /api/news/:id/comments - 发布评论
router.post('/:id/comments', requireLogin, async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ code: 400, msg: '评论内容不能为空' });
    }
    if (content.trim().length > 500) {
      return res.status(400).json({ code: 400, msg: '评论不能超过500字' });
    }

    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    // 检查新闻是否存在
    const news = await db.queryOne('SELECT id FROM news WHERE id = ?', [id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    const commentId = await db.insert(
      'INSERT INTO comments (user_id, news_id, content) VALUES (?, ?, ?)',
      [userId, id, content.trim()]
    );

    const comment = await db.queryOne(
      `SELECT c.id, c.content, c.created_at, u.id as user_id, u.username
       FROM comments c LEFT JOIN users u ON c.user_id = u.id
       WHERE c.id = ?`,
      [commentId]
    );

    res.status(201).json({ code: 201, data: { comment }, msg: '评论成功' });
  } catch (e) {
    console.error('[Comments] Post error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// DELETE /api/news/:id/comments/:commentId - 删除评论（仅作者或管理员可删）
router.delete('/:id/comments/:commentId', requireLogin, async (req, res) => {
  try {
    const { commentId } = req.params;
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    const comment = await db.queryOne('SELECT user_id FROM comments WHERE id = ?', [commentId]);
    if (!comment) return res.status(404).json({ code: 404, msg: '评论不存在' });

    if (comment.user_id !== userId && payload.role !== 'admin') {
      return res.status(403).json({ code: 403, msg: '无权删除此评论' });
    }

    await db.remove('DELETE FROM comments WHERE id = ?', [commentId]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) {
    console.error('[Comments] Delete error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// ========== 管理员评论管理 ==========

const { checkAdmin } = require('../utils/auth-utils');

// GET /api/news/admin/comments - 获取所有评论（管理员）
router.get('/admin/comments', checkAdmin, async (req, res) => {
  try {
    const { news_id, user_id } = req.query;
    let sql = `
      SELECT c.id, c.content, c.created_at, c.news_id,
             u.id as user_id, u.username,
             n.title as news_title
      FROM comments c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN news n ON c.news_id = n.id
      WHERE 1=1
    `;
    const params = [];
    if (news_id) { sql += ' AND c.news_id = ?'; params.push(news_id); }
    if (user_id) { sql += ' AND c.user_id = ?'; params.push(user_id); }
    sql += ' ORDER BY c.created_at DESC';

    const comments = await db.query(sql, params);
    res.json({ code: 200, data: { comments } });
  } catch (e) {
    console.error('[Admin Comments] List error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// DELETE /api/news/admin/comments/:commentId - 删除任意评论（仅管理员）
router.delete('/admin/comments/:commentId', checkAdmin, async (req, res) => {
  try {
    const { commentId } = req.params;
    const comment = await db.queryOne('SELECT id FROM comments WHERE id = ?', [commentId]);
    if (!comment) return res.status(404).json({ code: 404, msg: '评论不存在' });

    await db.remove('DELETE FROM comments WHERE id = ?', [commentId]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) {
    console.error('[Admin Comments] Delete error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

module.exports = router;