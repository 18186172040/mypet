const express = require('express');
const db = require('./db');
const { checkAdmin, checkAuth } = require('../utils/auth-utils');

const router = express.Router();

// 验证登录中间件（评论/点赞需要登录）
function requireLogin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, msg: '请先登录' });
  }
  next();
}

const CATEGORY_NAMES = {
  model: '新模型发布',
  feature: '新功能更新',
  event: '热点事件',
};

// 注意：必须放在 router.get('/') 和 router.get('/:id') 之前，否则 /stats 会被 /:id 捕获
router.get('/stats', checkAdmin, async (req, res) => {
  try {
    const [totalResult, aiResult, eventResult, usersResult] = await Promise.all([
      db.queryOne('SELECT COUNT(*) as n FROM news'),
      db.queryOne('SELECT COUNT(*) as n FROM news WHERE is_ai = 1'),
      db.queryOne('SELECT COUNT(*) as n FROM news WHERE category = ?', ['event']),
      db.queryOne('SELECT COUNT(*) as n FROM users'),
    ]);
    const total = totalResult?.n || 0;
    const aiCount = aiResult?.n || 0;
    res.json({
      code: 200,
      data: {
        total: total,
        aiCount: aiCount,
        userCount: total - aiCount,
        eventCount: eventResult?.n || 0,
        totalUsers: usersResult?.n || 0,
      },
    });
  } catch (e) {
    console.error('[News-Stats] Error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// ========== 管理员评论管理（放在所有 /:id/* 路由之前，避免被参数路由拦截）==========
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

// ========== 以上管理员路由必须放在所有 /:id/* 路由之前 ==========

router.get('/', async (req, res) => {
  try {
    const { category, page = 1, per_page = 20, include_offline, sort_by, sort_order } = req.query;
    const showAll = include_offline === 'true' || include_offline === '1';
    
    const allowedSortFields = ['category', 'status', 'publish_time', 'online_time', 'popularity'];
    const sortBy = allowedSortFields.includes(sort_by) ? sort_by : 'popularity';
    const sortOrder = sort_order === 'asc' ? 'ASC' : 'DESC';

    let sql = `SELECT n.*,
      (SELECT COUNT(*) FROM likes WHERE news_id = n.id) as like_count,
      (SELECT COUNT(*) FROM comments WHERE news_id = n.id) as comment_count
    FROM news n`;
    let countSql = 'SELECT COUNT(*) as total FROM news';
    const params = [];
    const conditions = [];

    if (!showAll) {
      conditions.push('status = 1');
    }

    if (category && category !== 'all') {
      conditions.push('category = ?');
      params.push(category);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
      countSql += ' WHERE ' + conditions.join(' AND ');
    }

    const offset = (parseInt(page) - 1) * parseInt(per_page);
    const limit = parseInt(per_page);
    
    let orderByClause;
    if (sortBy === 'popularity') {
      orderByClause = `(like_count * 2 + comment_count * 3) DESC, publish_time DESC`;
    } else if (sortBy === 'status') {
      orderByClause = `status ${sortOrder}`;
    } else if (sortBy === 'category') {
      orderByClause = `category ${sortOrder}`;
    } else if (sortBy === 'online_time') {
      orderByClause = `online_time ${sortOrder}`;
    } else {
      orderByClause = `publish_time ${sortOrder}`;
    }
    
    sql += ` ORDER BY ${orderByClause} LIMIT ${limit} OFFSET ${offset}`;

    const news = await db.query(sql, params);
    const totalResult = await db.queryOne(countSql, params);
    const total = totalResult ? totalResult.total : 0;

    return res.json({
      code: 200,
      data: {
        news,
        total,
        page: parseInt(page),
        per_page: parseInt(per_page),
        pages: Math.ceil(total / parseInt(per_page))
      },
    });
  } catch (e) {
    console.error('[News] Get list error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// ========== 用户点赞列表（必须在 /:id 之前，否则 /liked 会被当成新闻 ID）==========

// GET /api/news/liked - 获取当前用户点赞的新闻列表
router.get('/liked', requireLogin, async (req, res) => {
  try {
    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    const news = await db.query(
      `SELECT n.*,
        (SELECT COUNT(*) FROM likes WHERE news_id = n.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE news_id = n.id) as comment_count,
        1 as user_liked,
        l.created_at as liked_at
      FROM news n
      INNER JOIN likes l ON n.id = l.news_id
      WHERE l.user_id = ? AND n.status = 1
      ORDER BY l.created_at DESC`,
      [userId]
    );

    res.json({ code: 200, data: { news } });
  } catch (e) {
    console.error('[Liked] Get list error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

// ========== 以上用户点赞列表路由必须在所有 /:id/* 路由之前 ==========

router.get('/:id', async (req, res) => {
  try {
    const news = await db.queryOne(
      `SELECT n.*,
        (SELECT COUNT(*) FROM likes WHERE news_id = n.id) as like_count,
        (SELECT COUNT(*) FROM comments WHERE news_id = n.id) as comment_count
      FROM news n WHERE n.id = ?`,
      [req.params.id]
    );
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });
    return res.json({ code: 200, data: news });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.post('/', checkAdmin, async (req, res) => {
  try {
    const { title, summary, category, source_url, isAI, publish_time } = req.body;

    if (!title || !summary) {
      return res.status(400).json({ code: 400, msg: '标题和简介不能为空' });
    }

    const categoryName = CATEGORY_NAMES[category] || '新模型发布';
    const publishTimeValue = publish_time || new Date().toISOString().slice(0, 10);
    const sql = `INSERT INTO news (title, summary, category, category_name, source_url, is_ai, publish_time, status, online_time) VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())`;
    const result = await db.insert(sql, [title.trim(), summary.trim(), category || 'model', categoryName, source_url || '', isAI ? 1 : 0, publishTimeValue]);

    const news = await db.queryOne('SELECT * FROM news WHERE id = ?', [result]);
    return res.status(201).json({ code: 201, data: { news }, msg: '发布成功' });
  } catch (e) {
    console.error('[News] Create error:', e);
    res.status(500).json({ code: 500, msg: '发布失败：' + e.message });
  }
});

router.put('/:id', checkAdmin, async (req, res) => {
  try {
    const { title, summary, category, source_url, isAI } = req.body;

    const news = await db.queryOne('SELECT * FROM news WHERE id = ?', [req.params.id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    const updates = [];
    const params = [];
    if (title !== undefined) { updates.push('title = ?'); params.push(title.trim()); }
    if (summary !== undefined) { updates.push('summary = ?'); params.push(summary.trim()); }
    if (category !== undefined) {
      updates.push('category = ?', 'category_name = ?');
      params.push(category, CATEGORY_NAMES[category] || news.category_name);
    }
    if (source_url !== undefined) { updates.push('source_url = ?'); params.push(source_url); }
    if (isAI !== undefined) { updates.push('is_ai = ?'); params.push(isAI ? 1 : 0); }

    if (updates.length > 0) {
      params.push(req.params.id);
      await db.update(`UPDATE news SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    const updatedNews = await db.queryOne('SELECT * FROM news WHERE id = ?', [req.params.id]);
    return res.json({ code: 200, data: { news: updatedNews }, msg: '更新成功' });
  } catch (e) {
    console.error('[News] Update error:', e);
    res.status(500).json({ code: 500, msg: '更新失败：' + e.message });
  }
});

router.delete('/:id', checkAdmin, async (req, res) => {
  try {
    const news = await db.queryOne('SELECT * FROM news WHERE id = ?', [req.params.id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    await db.remove('DELETE FROM news WHERE id = ?', [req.params.id]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '删除失败：' + e.message });
  }
});

router.patch('/:id/status', checkAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (status === undefined || ![0, 1].includes(Number(status))) {
      return res.status(400).json({ code: 400, msg: '状态值无效，必须为 0 或 1' });
    }

    const news = await db.queryOne('SELECT * FROM news WHERE id = ?', [req.params.id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    const onlineTimeSet = status == 1 ? 'online_time = COALESCE(online_time, NOW()), ' : '';
    await db.update(`UPDATE news SET ${onlineTimeSet}status = ? WHERE id = ?`, [status, req.params.id]);
    
    const updatedNews = await db.queryOne('SELECT * FROM news WHERE id = ?', [req.params.id]);
    res.json({ 
      code: 200, 
      data: { news: updatedNews }, 
      msg: status == 1 ? '上架成功' : '下架成功' 
    });
  } catch (e) {
    console.error('[News] Status update error:', e);
    res.status(500).json({ code: 500, msg: '状态更新失败：' + e.message });
  }
});

// ========== 点赞 ==========

// GET /api/news/:id/likes - 获取点赞数及当前用户是否点赞
router.get('/:id/likes', async (req, res) => {
  try {
    const { id } = req.params;
    const countRow = await db.queryOne('SELECT COUNT(*) as count FROM likes WHERE news_id = ?', [id]);
    const likeCount = countRow ? countRow.count : 0;

    let liked = false;
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      try {
        const { verifyToken } = require('../utils/auth-utils');
        const payload = verifyToken(auth.slice(7));
        if (payload) {
          const userLike = await db.queryOne('SELECT id FROM likes WHERE news_id = ? AND user_id = ?', [id, parseInt(payload.userId, 10)]);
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

    const news = await db.queryOne('SELECT id FROM news WHERE id = ?', [id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    const existing = await db.queryOne('SELECT id FROM likes WHERE news_id = ? AND user_id = ?', [id, userId]);
    if (existing) return res.status(409).json({ code: 409, msg: '已点过赞了' });

    await db.insert('INSERT INTO likes (user_id, news_id) VALUES (?, ?)', [userId, id]);
    const countRow = await db.queryOne('SELECT COUNT(*) as count FROM likes WHERE news_id = ?', [id]);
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

    const result = await db.remove('DELETE FROM likes WHERE news_id = ? AND user_id = ?', [id, userId]);
    if (result.affectedRows === 0) return res.status(404).json({ code: 404, msg: '未点赞过' });

    const countRow = await db.queryOne('SELECT COUNT(*) as count FROM likes WHERE news_id = ?', [id]);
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
      `SELECT c.id, c.content, c.created_at, u.id as user_id, u.username
       FROM comments c LEFT JOIN users u ON c.user_id = u.id
       WHERE c.news_id = ? ORDER BY c.created_at ASC`,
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

    if (!content || !content.trim()) return res.status(400).json({ code: 400, msg: '评论内容不能为空' });
    if (content.trim().length > 500) return res.status(400).json({ code: 400, msg: '评论不能超过500字' });

    const { verifyToken } = require('../utils/auth-utils');
    const payload = verifyToken(req.headers.authorization.slice(7));
    const userId = parseInt(payload.userId, 10);

    const news = await db.queryOne('SELECT id FROM news WHERE id = ?', [id]);
    if (!news) return res.status(404).json({ code: 404, msg: '新闻不存在' });

    const commentId = await db.insert('INSERT INTO comments (user_id, news_id, content) VALUES (?, ?, ?)', [userId, id, content.trim()]);
    const comment = await db.queryOne(
      `SELECT c.id, c.content, c.created_at, u.id as user_id, u.username
       FROM comments c LEFT JOIN users u ON c.user_id = u.id WHERE c.id = ?`,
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
    if (comment.user_id !== userId && payload.role !== 'admin') return res.status(403).json({ code: 403, msg: '无权删除此评论' });

    await db.remove('DELETE FROM comments WHERE id = ?', [commentId]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) {
    console.error('[Comments] Delete error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

module.exports = router;
