const express = require('express');
const db = require('./db');
const { reviewNewsWithAI } = require('../utils/ai-review');
const { checkAdmin, verifyToken } = require('../utils/auth-utils');

const router = express.Router();

// 可选认证中间件（不强制登录）
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const payload = verifyToken(token);
    if (payload) {
      req.user = { ...payload, userId: parseInt(payload.userId, 10) };
    }
  }
  next();
}

const CATEGORY_NAMES = {
  model: '新模型发布',
  feature: '新功能更新',
  event: '热点事件',
};

router.post('/submit', optionalAuth, async (req, res) => {
  try {
    const { title, summary, category, source_url } = req.body;
    
    if (!title || !summary) {
      return res.status(400).json({ code: 400, msg: '标题和简介不能为空' });
    }
    
    const submitter = req.user ? req.user.username : 'anonymous';
    const submitterId = req.user ? req.user.userId : '';
    
    const existingNews = await db.query('SELECT title, summary FROM news LIMIT 50');
    const aiResult = await reviewNewsWithAI(title, summary, existingNews);
    
    const status = aiResult.passed ? 'pending_admin' : 'rejected';
    
    const sql = `INSERT INTO pending_news 
      (title, summary, category, source_url, submitter, submitter_id, 
       ai_passed, ai_similarity, ai_similar_news, ai_reason, ai_reviewed_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`;
    
    const result = await db.insert(sql, [
      title.trim(), summary.trim(), category || 'model', source_url || '',
      submitter, submitterId,
      aiResult.passed ? 1 : 0, aiResult.similarity,
      JSON.stringify(aiResult.similarNews), aiResult.reason, status
    ]);
    
    res.json({
      code: 200,
      msg: aiResult.passed 
        ? '提交成功，已通过AI审核，等待管理员审核' 
        : `提交失败：${aiResult.reason}`,
      data: {
        id: result,
        aiReview: aiResult
      }
    });
  } catch (e) {
    console.error('[Review] Submit error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// 用户查看自己提交的新闻状态 - 必须在 /:id 之前定义
router.get('/my-submissions', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ code: 401, msg: '请先登录' });
    }
    
    const list = await db.query(
      `SELECT id, title, summary, category, source_url, status, 
              ai_passed, ai_similarity, ai_reason,
              admin_status, admin_reviewed_by, admin_reviewed_at, admin_comment,
              created_at
       FROM pending_news 
       WHERE submitter_id = ? 
       ORDER BY created_at DESC`,
      [req.user.userId]
    );
    
    const formattedList = list.map(item => ({
      id: item.id,
      title: item.title,
      summary: item.summary,
      category: item.category,
      sourceUrl: item.source_url,
      status: item.status,
      createdAt: item.created_at,
      aiReview: {
        passed: !!item.ai_passed,
        similarity: item.ai_similarity,
        reason: item.ai_reason || ''
      },
      adminReview: {
        status: item.admin_status,
        reviewedBy: item.admin_reviewed_by,
        reviewedAt: item.admin_reviewed_at,
        comment: item.admin_comment || ''
      }
    }));
    
    res.json({ code: 200, data: { list: formattedList } });
  } catch (e) {
    console.error('[Review] My submissions error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.get('/list', checkAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM pending_news';
    const params = [];
    
    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }
    
    sql += ' ORDER BY created_at DESC';
    
    const list = await db.query(sql, params);
    
    const formattedList = list.map(item => ({
      ...item,
      createdAt: item.created_at,
      submitter: item.submitter || 'anonymous',
      aiReview: {
        passed: !!item.ai_passed,
        similarity: item.ai_similarity,
        similarNews: item.ai_similar_news ? JSON.parse(item.ai_similar_news) : [],
        reason: item.ai_reason || '',
        reviewedAt: item.ai_reviewed_at
      },
      adminReview: {
        status: item.admin_status,
        reviewedBy: item.admin_reviewed_by,
        reviewedAt: item.admin_reviewed_at,
        comment: item.admin_comment || ''
      }
    }));
    
    res.json({ code: 200, data: { list: formattedList } });
  } catch (e) {
    console.error('[Review] List error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.get('/:id', checkAdmin, async (req, res) => {
  try {
    const item = await db.queryOne('SELECT * FROM pending_news WHERE id = ?', [req.params.id]);
    if (!item) {
      return res.status(404).json({ code: 404, msg: '未找到该审核记录' });
    }
    
    const formatted = {
      ...item,
      createdAt: item.created_at,
      submitter: item.submitter || 'anonymous',
      aiReview: {
        passed: !!item.ai_passed,
        similarity: item.ai_similarity,
        similarNews: item.ai_similar_news ? JSON.parse(item.ai_similar_news) : [],
        reason: item.ai_reason || '',
        reviewedAt: item.ai_reviewed_at
      },
      adminReview: {
        status: item.admin_status,
        reviewedBy: item.admin_reviewed_by,
        reviewedAt: item.admin_reviewed_at,
        comment: item.admin_comment || ''
      }
    };
    
    res.json({ code: 200, data: formatted });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.post('/:id/approve', checkAdmin, async (req, res) => {
  try {
    const { title, summary, category, source_url } = req.body;
    const item = await db.queryOne('SELECT * FROM pending_news WHERE id = ?', [req.params.id]);
    
    if (!item) {
      return res.status(404).json({ code: 404, msg: '未找到该审核记录' });
    }
    
    const finalTitle = title || item.title;
    const finalSummary = summary || item.summary;
    const finalCategory = category || item.category;
    const finalSourceUrl = source_url || item.source_url;
    const categoryName = CATEGORY_NAMES[finalCategory] || '新模型发布';
    
    await db.insert(
      `INSERT INTO news (title, summary, category, category_name, source_url, is_ai, publish_time) 
       VALUES (?, ?, ?, ?, ?, 0, NOW())`,
      [finalTitle, finalSummary, finalCategory, categoryName, finalSourceUrl]
    );
    
    await db.update(
      `UPDATE pending_news SET status = 'approved', admin_status = 'approved', 
       admin_reviewed_by = ?, admin_reviewed_at = NOW() WHERE id = ?`,
      [req.user.username, req.params.id]
    );
    
    res.json({ code: 200, msg: '审核通过，新闻已发布' });
  } catch (e) {
    console.error('[Review] Approve error:', e);
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.post('/:id/reject', checkAdmin, async (req, res) => {
  try {
    const { comment } = req.body;
    
    const item = await db.queryOne('SELECT * FROM pending_news WHERE id = ?', [req.params.id]);
    if (!item) {
      return res.status(404).json({ code: 404, msg: '未找到该审核记录' });
    }
    
    await db.update(
      `UPDATE pending_news SET status = 'rejected', admin_status = 'rejected', 
       admin_reviewed_by = ?, admin_reviewed_at = NOW(), admin_comment = ? WHERE id = ?`,
      [req.user.username, comment || '', req.params.id]
    );
    
    res.json({ code: 200, msg: '已拒绝该新闻' });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

router.delete('/:id', checkAdmin, async (req, res) => {
  try {
    const item = await db.queryOne('SELECT id FROM pending_news WHERE id = ?', [req.params.id]);
    if (!item) {
      return res.status(404).json({ code: 404, msg: '未找到该审核记录' });
    }
    
    await db.remove('DELETE FROM pending_news WHERE id = ?', [req.params.id]);
    res.json({ code: 200, msg: '已删除' });
  } catch (e) {
    res.status(500).json({ code: 500, msg: '服务器错误' });
  }
});

module.exports = router;
