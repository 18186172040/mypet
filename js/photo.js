/**
 * Photo API - 用户照片上传、存储、AI分析及管理
 * 图片文件存于 images/ 目录，元数据存储于 MySQL photos 表
 * 建模动态记录存储于 modeling_records 表
 */

const fs      = require('fs');
const path    = require('path');
const crypto  = require('crypto');
const https   = require('https');
const http    = require('http');
const fetch   = require('node-fetch');
const db      = require('./db');

const IMAGES_DIR = path.join(__dirname, '..', 'images');
const SOCIAL_IMAGES_DIR = path.join(IMAGES_DIR, 'socialUser');
const API_KEY     = 'sk-df1aa13d524f4d279bed69baeef564f4';
const API_URL     = 'https://api.deepseek.com/v1/chat/completions';

// 豆包 AI 图片生成配置
const DOUBAO_API_URL  = 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
const DOUBAO_API_KEY  = '5e9fde78-7e9f-42b3-aca2-04915fa66f9c';
const DOUBAO_MODEL    = 'doubao-seedream-4-0-250828';

// 确保目录存在
function ensureDir() {
    if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });
    if (!fs.existsSync(SOCIAL_IMAGES_DIR)) fs.mkdirSync(SOCIAL_IMAGES_DIR, { recursive: true });
}

function genId() {
    return crypto.randomBytes(6).toString('hex');
}

/**
 * 下载远程图片到 Buffer（兼容 Node.js 所有版本）
 */
function downloadBuffer(url) {
    return new Promise((resolve, reject) => {
        const protocol = url.startsWith('https') ? https : http;
        const req = protocol.get(url, { timeout: 30000 }, (res) => {
            if (res.statusCode !== 200) {
                reject(new Error(`HTTP ${res.statusCode}`));
                return;
            }
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () => resolve(Buffer.concat(chunks)));
            res.on('error', reject);
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('下载超时')); });
    });
}

function sendJson(res, code, data) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(data));
}

function isValidStoredPath(p) {
    return typeof p === 'string' && p.length > 0 && !p.endsWith('/');
}

// ---------- 工具函数 ----------

/**
 * 映射数据库行 -> 前端 photo 对象
 */
function mapPhoto(row) {
    const storedUrl = isValidStoredPath(row.image_url)
        ? row.image_url.replace(/^\/+/, '').replace(/^images\/socialUser\//, '').replace(/^socialUser\//, '')
        : (row.filename ? row.filename : '');
    return {
        id:         row.id,
        petId:      row.pet_id || null,
        filename:   row.filename,
        timestamp:  row.created_at ? row.created_at.toISOString() : new Date().toISOString(),
        mood:       row.mood || '',
        tags:       row.tags ? row.tags.split(',').filter(Boolean) : [],
        caption:    row.caption || '',
        aiAnalysis: row.ai_analysis || '',
        url:        storedUrl ? `/images/socialUser/${storedUrl}` : ''
    };
}

/**
 * 根据 username 查找 user_id（兼容无外键约束的情况）
 */
async function findUserIdByUsername(username) {
    const rows = await db.query(
        'SELECT id FROM users WHERE username = ?',
        [username.trim().toLowerCase()]
    );
    return rows.length ? rows[0].id : null;
}

// ---------- 路由处理器 ----------

/**
 * 检查用户是否被封禁 AI 功能（供其他函数复用）
 * 逻辑：ai_ban_expires 为 NULL 或已过期（当前时间 >= 封禁时间）→ 可以使用
 *       ai_ban_expires 有值且未过期 → 不能使用
 */
async function checkAiBanned(username) {
    if (!username) return null;
    try {
        // 检查 users 表的 ai_ban_expires 字段
        const userRows = await db.query(`
            SELECT ai_ban_expires FROM users WHERE username = ?
        `, [username]);

        if (userRows && userRows.length > 0 && userRows[0].ai_ban_expires) {
            const banExpires = userRows[0].ai_ban_expires;
            // 如果当前时间 < 封禁时间，则还在封禁期内，不能使用
            if (new Date() < new Date(banExpires)) {
                return {
                    banned: true,
                    reason: '管理员操作',
                    bannedUntil: new Date(banExpires).toISOString()
                };
            }
        }

        // ai_ban_expires 为 NULL 或已过期，可以使用
        return null;
    } catch (e) {
        console.error('[AI Ban] 检查封禁状态失败:', e.message);
        return null;
    }
}

/**
 * POST /api/photo/upload
 * 上传照片（base64），保存到 images/，元数据写入 MySQL
 * body: { username, imageBase64, mood, tags, caption, petId }
 */
async function handleSocialImageUpload(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, imageBase64, filename } = JSON.parse(body);
            if (!username || !imageBase64) { sendJson(res, 400, { success: false, message: '缺少必要参数' }); return; }

            const match = imageBase64.match(/^data:image\/(\w+);base64,(.+)$/);
            if (!match) { sendJson(res, 400, { success: false, message: '图片格式不支持' }); return; }
            ensureDir();
            const ext = match[1] || 'jpg';
            const buf = Buffer.from(match[2], 'base64');
            const id = genId();
            const safeName = (filename || id).replace(/[^a-zA-Z0-9_-]/g, '_');
            const finalName = `${safeName}.${ext}`;
            const filepath = path.join(SOCIAL_IMAGES_DIR, finalName);
            fs.writeFileSync(filepath, buf);
            const imageUrl = `/images/socialUser/${finalName}`;
            sendJson(res, 200, { success: true, imageUrl, filename: finalName });
        } catch (e) {
            sendJson(res, 500, { success: false, message: e.message });
        }
    });
}

function handlePhotoUpload(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, imageBase64, mood, tags, caption, petId } = JSON.parse(body);
            if (!username || !imageBase64) { sendJson(res, 400, { success: false, message: '缺少必要参数（username / imageBase64）' }); return; }

            // 后端检查用户是否被封禁 AI 功能
            const banInfo = await checkAiBanned(username.trim().toLowerCase());
            if (banInfo && banInfo.banned) {
                console.log(`[Photo] 上传被拦截: 用户 ${username} 已被封禁 AI 功能`);
                sendJson(res, 403, {
                    success: false,
                    message: 'AI 功能已被封禁',
                    aiBanned: true,
                    reason: banInfo.reason,
                    bannedUntil: banInfo.bannedUntil
                });
                return;
            }

            const match = imageBase64.match(/^data:image\/(\w+);base64,(.+)$/);
            if (!match) { sendJson(res, 400, { success: false, message: '图片格式不支持' }); return; }

            ensureDir();
            const ext      = match[1] || 'jpg';
            const buf      = Buffer.from(match[2], 'base64');
            const id       = genId();
            const filename = `${id}.${ext}`;
            const filepath = path.join(SOCIAL_IMAGES_DIR, filename);

            fs.writeFileSync(filepath, buf);

            // 查找 user_id
            const userId = await findUserIdByUsername(username);

            const tagsStr = Array.isArray(tags) ? tags.join(',') : (tags || '');

            const imageUrl = `/images/socialUser/${filename}`;

            await db.query(
                'INSERT INTO photos (id, user_id, username, pet_id, image_url, filename, mood, tags, caption) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [id, userId, username.trim().toLowerCase(), petId || null, imageUrl, filename, mood || '', tagsStr, caption || '']
            );

            console.log(`[Photo] 上传: ${filename} | 用户: ${username} | 宠物: ${petId || '未关联'} | 心情: ${mood || '未记录'} | 路径: ${imageUrl}`);
            sendJson(res, 200, { success: true, photo: { id, filename, mood: mood || '', tags: tagsStr ? tagsStr.split(',') : [], caption: caption || '', aiAnalysis: '', url: imageUrl, imageUrl, timestamp: new Date().toISOString() }, imageUrl });
        } catch (e) {
            console.error('[Photo] 上传失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * GET /api/photos?username=xxx
 * 获取指定用户的照片列表（按时间倒序）
 */
async function handleGetPhotos(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username  = (parsedUrl.query.username || '').trim().toLowerCase();

    if (!username) { sendJson(res, 200, { success: true, photos: [] }); return; }

    try {
        const rows = await db.query(
            'SELECT * FROM photos WHERE username = ? ORDER BY created_at DESC',
            [username]
        );
        const photos = rows.map(row => mapPhoto(row));
        sendJson(res, 200, { success: true, photos });
    } catch (e) {
        console.error('[Photo] 获取照片失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * DELETE /api/photo/:id?username=xxx
 * 删除指定照片
 */
async function handleDeletePhoto(req, res, photoId, username) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'DELETE') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }
    if (!username) { sendJson(res, 400, { success: false, message: '缺少 username 参数' }); return; }

    try {
        const rows = await db.query(
            'SELECT filename, image_url FROM photos WHERE id = ? AND username = ?',
            [photoId, username.trim().toLowerCase()]
        );
        if (!rows.length) { sendJson(res, 404, { success: false, message: '照片不存在' }); return; }

        const filename = rows[0].filename;
        const file = path.join(SOCIAL_IMAGES_DIR, path.basename(filename));
        if (fs.existsSync(file)) fs.unlinkSync(file);

        await db.query('DELETE FROM photos WHERE id = ? AND username = ?', [photoId, username.trim().toLowerCase()]);

        // 同步删除该照片关联的建模动态记录
        await db.query('DELETE FROM modeling_records WHERE photo_id = ?', [photoId]);

        console.log(`[Photo] 删除: ${filename} | 用户: ${username} | 级联删除建模记录`);
        sendJson(res, 200, { success: true });
    } catch (e) {
        console.error('[Photo] 删除失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * POST /api/photo/analyze
 * 用 AI 分析照片内容
 * body: { photoId, username, imageBase64 }
 */
async function handleAnalyzePhoto(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { photoId, username, imageBase64 } = JSON.parse(body);
            if (!imageBase64) { sendJson(res, 400, { success: false, message: '缺少图片数据' }); return; }

            // 后端检查用户是否被封禁 AI 功能
            if (username) {
                const banInfo = await checkAiBanned(username.trim().toLowerCase());
                if (banInfo && banInfo.banned) {
                    console.log(`[AI Analyze] 被拦截: 用户 ${username} 已被封禁 AI 功能`);
                    sendJson(res, 403, {
                        success: false,
                        message: 'AI 功能已被封禁',
                        aiBanned: true,
                        reason: banInfo.reason,
                        bannedUntil: banInfo.bannedUntil
                    });
                    return;
                }
            }

            const prompt = `你是一位专业的宠物健康与行为分析AI。请根据这张宠物照片，从以下维度进行专业分析，返回JSON格式（严格JSON，无markdown包裹）：
{
  "health": "健康状况评估（1-100分）及简要说明",
  "mood": "当前情绪状态（开心/平静/警惕/紧张/疲惫/兴奋）",
  "trait": "识别出的性格特征（1-3个关键词）",
  "suggestion": "对该宠物主人的养护建议（2-3句）",
  "age_estimate": "目测年龄段（幼年/成年/老年）",
  "health_alert": "是否发现异常（无/有），如有请说明"
}
请用中文回答，只返回JSON。`;

            const resp = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
                body: JSON.stringify({
                    model: 'deepseek-chat',
                    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }]
                })
            });

            if (!resp.ok) {
                console.error('[AI] 分析请求失败:', resp.status);
                sendJson(res, 502, { success: false, message: 'AI 服务暂时不可用' });
                return;
            }

            const d       = await resp.json();
            let   content = (d.choices?.[0]?.message?.content || '').replace(/^```json\s*/i, '').replace(/```$/, '').trim();
            let   result  = {};
            try { result = JSON.parse(content); } catch {
                result = { health: '分析失败', mood: '未知', trait: '未知', suggestion: '无法解析AI响应', age_estimate: '未知', health_alert: '无' };
            }

            // 更新 MySQL 中的 ai_analysis
            if (photoId) {
                await db.query('UPDATE photos SET ai_analysis = ? WHERE id = ?', [JSON.stringify(result), photoId]);
            }

            sendJson(res, 200, { success: true, analysis: result });
        } catch (e) {
            console.error('[Photo] AI分析失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * POST /api/photo/caption
 * AI 为照片生成描述性标题
 * body: { mood, tags }
 */
async function handleAiCaption(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { mood, tags } = JSON.parse(body);
            const prompt = `根据宠物的心情"${mood || '未知'}"和标签"${tags || ''}"，生成一段温馨有趣的宠物日记标题（15字以内），直接返回文字，不要JSON。`;

            const resp = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
                body: JSON.stringify({
                    model: 'deepseek-chat',
                    messages: [{ role: 'user', content: prompt }]
                })
            });
            const d       = await resp.json();
            const caption = (d.choices?.[0]?.message?.content || '美好的一天').trim();
            sendJson(res, 200, { success: true, caption });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误' });
        }
    });
}

/**
 * POST /api/ai/doubao-generate
 * 豆包 AI 图片生成代理接口（带封禁检查）- 仅支持图生图
 * body: { username, prompt, image }
 */
function handleDoubaoGenerate(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, prompt, image } = JSON.parse(body);
            if (!username) { sendJson(res, 400, { success: false, message: '缺少用户名' }); return; }

            // 验证图片 URL（必须提供图片）
            if (!image) {
                sendJson(res, 400, { success: false, message: '请先上传宠物照片作为参考图' });
                return;
            }

            // 后端检查用户是否被封禁 AI 功能
            const banInfo = await checkAiBanned(username.trim().toLowerCase());
            if (banInfo && banInfo.banned) {
                console.log(`[Doubao AI] 生成被拦截: 用户 ${username} 已被封禁 AI 功能`);
                sendJson(res, 403, {
                    success: false,
                    message: 'AI 功能已被封禁',
                    aiBanned: true,
                    reason: banInfo.reason,
                    bannedUntil: banInfo.bannedUntil
                });
                return;
            }

            console.log(`[Doubao AI] 开始生成 | 用户: ${username} | Prompt: ${prompt?.substring(0, 50)}...`);

            // 确定发送给豆包 API 的图片参数
            let imageParam = image;

            if (!image.startsWith('http')) {
                // 本地相对路径：直接从文件系统读取并转为 base64
                console.log(`[Doubao AI] 本地图片，直接读取文件...`);

                // 构建本地文件路径
                const filePath = path.join(__dirname, '..', image);
                console.log(`[Doubao AI] 本地文件路径: ${filePath}`);

                try {
                    if (!fs.existsSync(filePath)) {
                        throw new Error(`文件不存在: ${filePath}`);
                    }
                    
                    const buffer = fs.readFileSync(filePath);
                    const ext = image.split('.').pop() || 'jpg';
                    const mimeType = ext === 'png' ? 'image/png' : (ext === 'gif' ? 'image/gif' : 'image/jpeg');
                    imageParam = `data:${mimeType};base64,${buffer.toString('base64')}`;
                    console.log(`[Doubao AI] 图片已转为 base64，长度: ${imageParam.length}`);
                } catch (readErr) {
                    console.error(`[Doubao AI] 读取图片失败:`, readErr.message);
                    sendJson(res, 500, { success: false, message: '无法读取上传的图片: ' + readErr.message });
                    return;
                }
            }

            // 调用豆包 AI 图片生成 API（图生图）
            let response;
            try {
                response = await fetch(DOUBAO_API_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${DOUBAO_API_KEY}`
                    },
                    body: JSON.stringify({
                        model: DOUBAO_MODEL,
                        prompt: prompt || '',
                        image: imageParam,
                        sequential_image_generation: 'disabled',
                        response_format: 'url',
                        size: '2K',
                        stream: false,
                        watermark: true
                    })
                });
            } catch (fetchErr) {
                console.error(`[Doubao AI] 网络请求失败:`, fetchErr.message);
                sendJson(res, 500, { success: false, message: '网络请求失败: ' + fetchErr.message });
                return;
            }

            if (!response.ok) {
                const errorText = await response.text().catch(() => 'Unknown error');
                console.error(`[Doubao AI] API 请求失败: ${response.status}`, errorText.substring(0, 200));
                sendJson(res, 502, { success: false, message: `AI 服务暂时不可用 (${response.status})` });
                return;
            }

            // 处理非流式响应
            let data;
            try {
                data = await response.json();
            } catch (jsonErr) {
                const responseText = await response.text().catch(() => '');
                console.error(`[Doubao AI] JSON 解析失败:`, jsonErr.message, 'Response:', responseText.substring(0, 300));
                sendJson(res, 500, { success: false, message: 'AI 响应格式错误' });
                return;
            }

            let generatedImages = [];

            // 解析返回的图片URL
            if (data.data && Array.isArray(data.data)) {
                for (const item of data.data) {
                    const imageUrl = item?.image_url || item?.url;
                    if (imageUrl && typeof imageUrl === 'string') {
                        generatedImages.push(imageUrl);
                        console.log(`[Doubao AI] 生成图片: ${imageUrl.substring(0, 60)}...`);
                    }
                }
            } else if (data.image_url) {
                generatedImages.push(data.image_url);
                console.log(`[Doubao AI] 生成图片: ${data.image_url.substring(0, 60)}...`);
            } else if (data.url) {
                generatedImages.push(data.url);
                console.log(`[Doubao AI] 生成图片: ${data.url.substring(0, 60)}...`);
            }

            if (generatedImages.length > 0) {
                console.log(`[Doubao AI] 生成完成: ${generatedImages.length} 张图片 | 用户: ${username}`);
                sendJson(res, 200, { success: true, images: generatedImages });
            } else {
                console.warn('[Doubao AI] 响应格式未知:', JSON.stringify(data).substring(0, 200));
                sendJson(res, 500, { success: false, message: '未能解析生成的图片' });
            }
        } catch (e) {
            console.error('[Doubao AI] 生成失败:', e.message, e.stack);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

module.exports = {
    handleSocialImageUpload,
    handlePhotoUpload,
    handleGetPhotos,
    handleDeletePhoto,
    handleAnalyzePhoto,
    handleAiCaption,
    handleDoubaoGenerate,          // 豆包 AI 图片生成代理
    handleModelingLog,             // 写入建模动态记录
    handleGetModelingLogs,         // 读取建模动态记录
    handleDeleteModelingLog,       // 删除建模动态记录
    handleSaveAiImages,           // 保存 AI 生成图片
    handleGetAiImages,            // 获取 AI 生成图片
    handleSelectAiImage,           // 选择/取消选择 AI 图片
    handleDeleteAiImage,          // 删除 AI 图片
    handleCheckAiBan               // 检查 AI 封禁状态
};

/* ============================================================
   AI 封禁检查 API
============================================================ */

/**
 * GET /api/ai/check-ban?username=xxx
 * 检查用户是否被封禁 AI 生成权限
 * 逻辑：ai_ban_expires 为 NULL 或已过期 → 可以使用，banned=false
 *       ai_ban_expires 有值且未过期 → 不能使用，banned=true
 */
async function handleCheckAiBan(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username = (parsedUrl.query.username || '').trim().toLowerCase();

    if (!username) { sendJson(res, 200, { banned: false }); return; }

    try {
        // 检查 users 表的 ai_ban_expires 字段
        const userRows = await db.query(`
            SELECT ai_ban_expires FROM users WHERE username = ?
        `, [username]);

        if (userRows && userRows.length > 0 && userRows[0].ai_ban_expires) {
            const banExpires = userRows[0].ai_ban_expires;
            // 如果当前时间 < 封禁时间，则还在封禁期内
            if (new Date() < new Date(banExpires)) {
                sendJson(res, 200, {
                    banned: true,
                    reason: '管理员操作',
                    bannedUntil: new Date(banExpires).toISOString()
                });
                return;
            }
        }

        // ai_ban_expires 为 NULL 或已过期，可以使用
        sendJson(res, 200, { banned: false });
    } catch (e) {
        console.error('[AI Ban] 检查封禁状态失败:', e.message);
        sendJson(res, 200, { banned: false });
    }
}

/* ============================================================
   建模档案动态记录 API
============================================================ */

/**
 * POST /api/modeling/log
 * 写入一条建模动态记录
 * body: { photoId, username, logType, logContent }
 */
function handleModelingLog(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { photoId, username, logType, logContent } = JSON.parse(body);
            if (!username || !logContent) {
                sendJson(res, 400, { success: false, message: '缺少必要参数（username / logContent）' });
                return;
            }

            const id      = genId();
            const userId  = await findUserIdByUsername(username);
            const safeType = /^(sys|info|data|success|warn|error|ai)$/.test(logType) ? logType : 'sys';

            await db.query(
                'INSERT INTO modeling_records (id, photo_id, user_id, username, log_type, log_content) VALUES (?, ?, ?, ?, ?, ?)',
                [id, photoId || null, userId, username.trim().toLowerCase(), safeType, logContent]
            );

            console.log(`[ModelingLog] 写入动态: 用户=${username} | 类型=${safeType} | 内容=${logContent.substring(0, 30)}...`);
            sendJson(res, 200, {
                success: true,
                record: {
                    id,
                    photo_id: photoId || null,
                    username: username.trim().toLowerCase(),
                    log_type: safeType,
                    log_content: logContent,
                    created_at: new Date().toISOString()
                }
            });
        } catch (e) {
            console.error('[ModelingLog] 写入失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * GET /api/modeling/logs?username=xxx[&photoId=xxx]
 * 读取建模动态记录（按时间倒序）
 */
async function handleGetModelingLogs(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username  = (parsedUrl.query.username || '').trim().toLowerCase();
    const photoId  = parsedUrl.query.photoId;

    if (!username) { sendJson(res, 200, { success: true, records: [] }); return; }

    try {
        let sql   = 'SELECT * FROM modeling_records WHERE username = ?';
        let params = [username];

        if (photoId) {
            sql += ' AND photo_id = ?';
            params.push(photoId);
        }

        sql += ' ORDER BY created_at DESC LIMIT 50';

        const rows = await db.query(sql, params);
        const records = rows.map(row => ({
            id:          row.id,
            photo_id:    row.photo_id,
            username:    row.username,
            log_type:    row.log_type,
            log_content: row.log_content,
            created_at:  row.created_at ? row.created_at.toISOString() : new Date().toISOString()
        }));

        sendJson(res, 200, { success: true, records });
    } catch (e) {
        console.error('[ModelingLog] 读取失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * DELETE /api/modeling/log/:id?username=xxx
 * 删除指定建模动态记录
 */
async function handleDeleteModelingLog(req, res, logId, username) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'DELETE') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }
    if (!username) { sendJson(res, 400, { success: false, message: '缺少 username 参数' }); return; }

    try {
        await db.query(
            'DELETE FROM modeling_records WHERE id = ? AND username = ?',
            [logId, username.trim().toLowerCase()]
        );
        console.log(`[ModelingLog] 删除记录: ${logId} | 用户: ${username}`);
        sendJson(res, 200, { success: true });
    } catch (e) {
        console.error('[ModelingLog] 删除失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/* ============================================================
   AI 生成图片 API
============================================================ */

// AI 图片存储目录
const AI_IMAGES_DIR = path.join(__dirname, '..', 'images', 'doubaoAiMages');

// 确保目录存在
function ensureAiDir() {
    if (!fs.existsSync(AI_IMAGES_DIR)) fs.mkdirSync(AI_IMAGES_DIR, { recursive: true });
}

/**
 * POST /api/ai/images/save
 * 保存 AI 生成的图片（只存储URL，不存储图片数据）
 * body: { username, photoId, prompt, images: [{url}] }
 */
function handleSaveAiImages(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, photoId, prompt, images, selectedIndex } = JSON.parse(body);
            if (!username) { sendJson(res, 400, { success: false, message: '缺少用户名' }); return; }
            if (!images || !Array.isArray(images) || images.length === 0) { sendJson(res, 400, { success: false, message: '缺少图片数据' }); return; }

            // 检查用户 AI 权限是否被封禁（统一使用 checkAiBanned）
            const banInfo = await checkAiBanned(username.trim().toLowerCase());
            if (banInfo && banInfo.banned) {
                console.log(`[AI Images] 保存被拦截: 用户 ${username} 已被封禁 AI 功能`);
                sendJson(res, 403, {
                    success: false,
                    message: 'AI 生成功能已被封禁',
                    aiBanned: true,
                    reason: banInfo.reason,
                    bannedUntil: banInfo.bannedUntil
                });
                return;
            }

            const userId = await findUserIdByUsername(username);
            ensureAiDir();

            const savedImages = [];

            for (let i = 0; i < images.length; i++) {
                const img = images[i];
                const id = genId();
                const isSelected = (selectedIndex === i) ? 1 : 0;

                // 保存图片到本地文件夹（使用 http/https 模块下载）
                let localUrl = '';
                if (img.url) {
                    try {
                        const buf = await downloadBuffer(img.url);
                        if (buf) {
                            const urlPath = new URL(img.url).pathname;
                            const ext = urlPath.split('.').pop()?.split('?')[0] || 'png';
                            const validExts = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
                            const finalExt = validExts.includes(ext.toLowerCase()) ? ext : 'png';
                            const filename = `${id}.${finalExt}`;
                            const filepath = path.join(AI_IMAGES_DIR, filename);
                            fs.writeFileSync(filepath, buf);
                            localUrl = `images/doubaoAiMages/${filename}`;
                            console.log(`[AI Images] 已保存到本地: ${filepath}`);
                        }
                    } catch (e) {
                        console.warn(`[AI Images] 下载失败，使用远程URL: ${e.message}`);
                    }
                }

                // 数据库只存储URL（优先本地路径，否则远程URL）
                const imageUrl = localUrl || img.url || '';

                await db.query(
                    'INSERT INTO ai_generated_images (id, photo_id, user_id, username, prompt, image_url, status, is_selected) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [id, photoId || null, userId, username.trim().toLowerCase(), prompt || '', imageUrl, isSelected, isSelected]
                );

                savedImages.push({
                    id,
                    url: imageUrl,
                    isSelected: isSelected === 1
                });

                console.log(`[AI Images] 保存: ${id} | 用户: ${username} | URL: ${imageUrl.substring(0, 50)}...`);
            }

            sendJson(res, 200, { success: true, images: savedImages });
        } catch (e) {
            console.error('[AI Images] 保存失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * GET /api/ai/images?username=xxx
 * 获取用户的 AI 生成图片
 */
async function handleGetAiImages(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username = (parsedUrl.query.username || '').trim().toLowerCase();
    const status = parsedUrl.query.status; // 可选: 0=历史记录, 1=已选中

    if (!username) { sendJson(res, 200, { success: true, images: [] }); return; }

    try {
        let sql = 'SELECT * FROM ai_generated_images WHERE username = ?';
        const params = [username];

        if (status !== undefined) {
            sql += ' AND status = ?';
            params.push(parseInt(status));
        }

        sql += ' ORDER BY created_at DESC';

        const rows = await db.query(sql, params);
        console.log(`[AI Images] 获取 ${rows.length} 张图片，用户: ${username}`);

        const images = rows.map(row => ({
            id: row.id,
            photoId: row.photo_id,
            prompt: row.prompt,
            // 处理图片URL：区分 AI 图片和普通照片的路径
            url: row.image_url ? (
                row.image_url.startsWith('http')
                    ? row.image_url
                    : (row.image_url.startsWith('images/')
                        ? `/${row.image_url.replace(/^\/+/, '')}`
                        : `/images/socialUser/${row.image_url.replace(/^\/+/, '')}`)
            ) : '',
            status: row.status,
            isSelected: row.is_selected === 1,
            createdAt: row.created_at ? row.created_at.toISOString() : new Date().toISOString()
        }));

        console.log(`[AI Images] 返回图片列表:`, images.map(i => ({ id: i.id, url: i.url })));
        sendJson(res, 200, { success: true, images });
    } catch (e) {
        console.error('[AI Images] 获取失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * PUT /api/ai/images/select
 * 选择/取消选择 AI 图片
 * body: { username, imageId }
 */
async function handleSelectAiImage(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'PUT') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, imageId } = JSON.parse(body);
            if (!username || !imageId) { sendJson(res, 400, { success: false, message: '缺少必要参数' }); return; }

            // 先将该用户所有图片设为未选中
            await db.query('UPDATE ai_generated_images SET is_selected = 0, status = 0 WHERE username = ?', [username.trim().toLowerCase()]);

            // 再将指定的图片设为选中
            await db.query('UPDATE ai_generated_images SET is_selected = 1, status = 1 WHERE id = ? AND username = ?', [imageId, username.trim().toLowerCase()]);

            console.log(`[AI Images] 选择图片: ${imageId} | 用户: ${username}`);
            sendJson(res, 200, { success: true });
        } catch (e) {
            console.error('[AI Images] 选择失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误' });
        }
    });
}

/**
 * DELETE /api/ai/images/:id?username=xxx
 * 删除 AI 生成图片
 */
async function handleDeleteAiImage(req, res, imageId) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'DELETE') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username = (parsedUrl.query.username || '').trim().toLowerCase();

    if (!username) { sendJson(res, 400, { success: false, message: '缺少 username 参数' }); return; }

    try {
        // 获取图片信息
        const rows = await db.query('SELECT * FROM ai_generated_images WHERE id = ? AND username = ?', [imageId, username]);
        if (rows.length === 0) { sendJson(res, 404, { success: false, message: '图片不存在' }); return; }

        const row = rows[0];
        // 删除文件
        if (row.image_url) {
            const stored = row.image_url.replace(/^\/+/, '').replace(/^images\/socialUser\//, '').replace(/^socialUser\//, '');
            const filepath = path.join(SOCIAL_IMAGES_DIR, path.basename(stored));
            if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
        }

        // 删除数据库记录
        await db.query('DELETE FROM ai_generated_images WHERE id = ? AND username = ?', [imageId, username]);

        console.log(`[AI Images] 删除图片: ${imageId} | 用户: ${username}`);
        sendJson(res, 200, { success: true });
    } catch (e) {
        console.error('[AI Images] 删除失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

