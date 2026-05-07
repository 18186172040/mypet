const { chatWithDeepSeek, chatWithDeepSeekStream, PUBLIC_PROMPT, SYSTEM_PROMPT } = require('./ai-chat');
const db = require('./db');
const { checkAdmin, checkAuth } = require('../utils/auth-utils');
const express = require('express');

const router = express.Router();

// 检测 chat_records 表的实际列名（每次调用都实时检测，不缓存）
async function getIdCol() {
  try {
    const [cols] = await db.getPool().query('DESCRIBE chat_records');
    const names = cols.map(c => c.Field);
    if (names.includes('user_id')) return 'user_id';
    if (names.includes('admin_id')) return 'admin_id';
    return 'user_id'; // 默认
  } catch (e) {
    console.warn('[AI] 检测列名失败:', e.message);
    return 'user_id';
  }
}

// 检测是否还有 session_id 列（用于 INSERT 时的列名拼接）
async function hasSessionCol() {
  try {
    const [cols] = await db.getPool().query('DESCRIBE chat_records');
    return cols.map(c => c.Field).includes('session_id');
  } catch (e) {
    return false;
  }
}

// 通用保存对话记录（兼容旧/新版表结构）
async function saveChatRecord(userId, role, content) {
  const col = await getIdCol();
  const hasSession = await hasSessionCol();
  if (hasSession) {
    await db.insert(
      `INSERT INTO chat_records (${col}, session_id, role, content) VALUES (?, ?, ?, ?)`,
      [userId, 'default', role, content]
    );
  } else {
    await db.insert(
      `INSERT INTO chat_records (${col}, role, content) VALUES (?, ?, ?)`,
      [userId, role, content]
    );
  }
}

// 通用查询对话历史
async function loadChatHistory(userId) {
  const col = await getIdCol();
  const records = await db.query(
    `SELECT role, content FROM chat_records WHERE ${col} = ? ORDER BY created_at ASC LIMIT 20`,
    [userId]
  );
  return records.map(r => ({ role: r.role === 'assistant' ? 'assistant' : r.role, content: r.content }));
}

// ==================== 用户对话（所有登录用户可用） ====================
router.post('/chat', checkAuth, async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ code: 400, msg: '消息内容不能为空' });
    }

    const userId = parseInt(req.user.userId, 10);

    let messages = [];
    if (history && Array.isArray(history) && history.length > 0) {
      messages = history.map(h => ({ role: h.role === 'ai' ? 'assistant' : h.role, content: h.content }));
    } else {
      try {
        messages = await loadChatHistory(userId);
      } catch (e) {
        console.warn('[AI-Chat] 加载历史失败:', e.message);
      }
    }

    messages.push({ role: 'user', content: message.trim() });

    let replyContent;
    try {
      replyContent = await chatWithDeepSeek(messages, PUBLIC_PROMPT);
    } catch (llmError) {
      console.error('[AI-Chat] LLM 失败:', llmError.message);
      return res.status(500).json({ code: 500, msg: '大模型调用失败：' + llmError.message });
    }

    try {
      await saveChatRecord(userId, 'user', message.trim());
      await saveChatRecord(userId, 'assistant', replyContent);
    } catch (e) {
      console.warn('[AI-Chat] 保存记录失败:', e.message);
    }

    res.json({ code: 200, data: { reply: replyContent } });
  } catch (e) {
    console.error('[AI-Chat] 错误:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// 流式对话（所有登录用户可用）
router.post('/chat/stream', checkAuth, async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ code: 400, msg: '消息内容不能为空' });
    }

    const userId = parseInt(req.user.userId, 10);

    let messages = [];
    if (history && Array.isArray(history) && history.length > 0) {
      messages = history.map(h => ({ role: h.role === 'ai' ? 'assistant' : h.role, content: h.content }));
    } else {
      try {
        messages = await loadChatHistory(userId);
      } catch (e) {
        console.warn('[AI-Chat-Stream] 加载历史失败:', e.message);
      }
    }

    messages.push({ role: 'user', content: message.trim() });

    const fullContent = await chatWithDeepSeekStream(messages, res, PUBLIC_PROMPT);

    if (res.headersSent) {
      try {
        await saveChatRecord(userId, 'user', message.trim());
        await saveChatRecord(userId, 'assistant', fullContent || '');
      } catch (e) {
        console.warn('[AI-Chat-Stream] 保存记录失败:', e.message);
      }
    }
  } catch (e) {
    console.error('[AI-Chat-Stream] 错误:', e);
    if (!res.headersSent) {
      res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
    }
  }
});

// 获取对话历史
router.get('/history', checkAuth, async (req, res) => {
  try {
    const userId = parseInt(req.user.userId, 10);
    const records = await loadChatHistory(userId);
    res.json({ code: 200, data: { messages: records } });
  } catch (e) {
    console.error('[AI-History] 错误:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// 管理端专用（生成新闻，SYSTEM_PROMPT）
router.post('/admin/chat', checkAdmin, async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ code: 400, msg: '消息内容不能为空' });
    }

    const adminId = parseInt(req.user.userId, 10);

    let messages = [];
    if (history && Array.isArray(history) && history.length > 0) {
      messages = history.map(h => ({ role: h.role === 'ai' ? 'assistant' : h.role, content: h.content }));
    }

    messages.push({ role: 'user', content: message.trim() });

    let replyContent;
    try {
      replyContent = await chatWithDeepSeek(messages, SYSTEM_PROMPT);
    } catch (llmError) {
      console.error('[AI-Admin-Chat] LLM 失败:', llmError.message);
      return res.status(500).json({ code: 500, msg: '大模型调用失败：' + llmError.message });
    }

    try {
      await saveChatRecord(adminId, 'user', message.trim());
      await saveChatRecord(adminId, 'assistant', replyContent);
    } catch (e) {
      console.warn('[AI-Admin-Chat] 保存记录失败:', e.message);
    }

    res.json({ code: 200, data: { reply: replyContent } });
  } catch (e) {
    console.error('[AI-Admin-Chat] 错误:', e);
    res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
  }
});

// 管理端流式对话（生成新闻，SYSTEM_PROMPT）
router.post('/admin/chat/stream', checkAdmin, async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ code: 400, msg: '消息内容不能为空' });
    }

    const adminId = parseInt(req.user.userId, 10);

    let messages = [];
    if (history && Array.isArray(history) && history.length > 0) {
      messages = history.map(h => ({ role: h.role === 'ai' ? 'assistant' : h.role, content: h.content }));
    }

    messages.push({ role: 'user', content: message.trim() });

    const fullContent = await chatWithDeepSeekStream(messages, res, SYSTEM_PROMPT);

    if (res.headersSent) {
      try {
        await saveChatRecord(adminId, 'user', message.trim());
        await saveChatRecord(adminId, 'assistant', fullContent || '');
      } catch (e) {
        console.warn('[AI-Admin-Chat-Stream] 保存记录失败:', e.message);
      }
    }
  } catch (e) {
    console.error('[AI-Admin-Chat-Stream] 错误:', e);
    if (!res.headersSent) {
      res.status(500).json({ code: 500, msg: '服务器错误：' + e.message });
    }
  }
});

// 兼容旧版 public/chat（返回友好提示）
router.post('/public/chat', async (req, res) => {
  res.status(401).json({ code: 401, msg: '此接口已停用，请登录后使用 AI 对话功能' });
});

module.exports = router;
