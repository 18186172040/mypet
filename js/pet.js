/**
 * 宠物档案 API 处理模块
 * 基于 MySQL 数据库处理宠物档案的增删改查请求
 */

const db = require('./db');
const userManager = require('./userManager');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PET_ICONS_DIR = path.join(__dirname, '..', 'images', 'pets_icon');

function genId() {
    return crypto.randomBytes(6).toString('hex');
}

function ensurePetIconsDir() {
    if (!fs.existsSync(PET_ICONS_DIR)) fs.mkdirSync(PET_ICONS_DIR, { recursive: true });
}

/**
 * 发送 JSON 响应
 */
function sendJson(res, code, data) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(data));
}

// 设置响应头
function setHeaders(res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// 验证 Token 并获取用户 ID
function verifyAndGetUserId(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.substring(7);
    const result = userManager.verifyToken(token);
    if (!result.valid) return null;
    return result.userId;
}

// 将数据库行映射为宠物对象
function mapPet(row) {
    return {
        id: row.id,
        userId: row.user_id,
        name: row.name,
        type: row.type,
        breed: row.breed || '',
        gender: row.gender || 'unknown',
        birthday: row.birthday ? row.birthday.toISOString().split('T')[0] : '',
        weight: row.weight || '',
        color: row.color || '',
        vaccine: row.vaccine || 'unknown',
        neutered: row.neutered || 'unknown',
        desc: row.desc || '',
        traits: (function() { try { return JSON.parse(row.traits); } catch(e) { return []; } })(),
        avatar: row.avatar || '',
        digitalAvatar: row.digital_avatar || '',
        healthRecords: (function() { try { return JSON.parse(row.health_records); } catch(e) { return []; } })(),
        isPrimary: row.is_primary === 1,
        createdAt: row.created_at ? row.created_at.toISOString() : null,
        updatedAt: row.updated_at ? row.updated_at.toISOString() : null
    };
}

// 获取用户的宠物列表
async function handleGetPets(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'GET') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    try {
        const rows = await db.query(
            'SELECT * FROM pets WHERE user_id = ? ORDER BY created_at DESC', [userId]
        );
        const pets = rows.map(mapPet);
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, pets }));
    } catch (err) {
        console.error('[Pet] 获取宠物列表失败:', err);
        res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
    }
}

// 获取单个宠物详情
async function handleGetPetById(req, res, petId) {
    setHeaders(res);
    if (req.method !== 'GET') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    try {
        const rows = await db.query('SELECT * FROM pets WHERE id = ?', [petId]);
        if (!rows.length) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '宠物不存在' })); return; }
        if (rows[0].user_id !== userId) { res.writeHead(403); res.end(JSON.stringify({ success: false, message: '无权访问该宠物' })); return; }
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, pet: mapPet(rows[0]) }));
    } catch (err) {
        console.error('[Pet] 获取宠物详情失败:', err);
        res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
    }
}

// 创建新宠物
async function handleCreatePet(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async function() {
        try {
            const data = JSON.parse(body);
            if (!data.name || !data.type) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请填写宠物名称和类型' })); return;
            }

            // 检查用户是否已有主档案
            const existing = await db.query(
                'SELECT COUNT(*) as cnt FROM pets WHERE user_id = ? AND is_primary = 1', [userId]
            );
            const isPrimary = existing[0].cnt === 0 ? 1 : 0;

            const id = 'pet_' + Date.now();
            await db.query(
                'INSERT INTO pets (id, user_id, name, type, breed, gender, birthday, weight, color, vaccine, neutered, `desc`, traits, avatar, digital_avatar, is_primary) ' +
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [id, userId, data.name, data.type, data.breed || '', data.gender || 'unknown',
                 data.birthday || null, data.weight || '', data.color || '',
                 data.vaccine || 'unknown', data.neutered || 'unknown', data.desc || '',
                 JSON.stringify(data.traits || []), data.avatar || '', data.digitalAvatar || '', isPrimary]
            );

            const rows = await db.query('SELECT * FROM pets WHERE id = ?', [id]);
            res.writeHead(200);
            res.end(JSON.stringify({ success: true, message: '宠物创建成功', pet: mapPet(rows[0]) }));
        } catch (err) {
            console.error('[Pet] 创建宠物失败:', err);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
        }
    });
}

// 更新宠物信息
async function handleUpdatePet(req, res, petId) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'PUT') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    try {
        const rows = await db.query('SELECT user_id FROM pets WHERE id = ?', [petId]);
        if (!rows.length) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '宠物不存在' })); return; }
        if (rows[0].user_id !== userId) { res.writeHead(403); res.end(JSON.stringify({ success: false, message: '无权修改该宠物' })); return; }

        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', async function() {
            try {
                const data = JSON.parse(body);
                const allowedFields = {
                    name: 'name', type: 'type', breed: 'breed', gender: 'gender',
                    birthday: 'birthday', weight: 'weight', color: 'color',
                    vaccine: 'vaccine', neutered: 'neutered', 'desc': '`desc`',
                    avatar: 'avatar', digitalAvatar: 'digital_avatar', isPrimary: 'is_primary'
                };
                const updates = [];
                const values = [];
                for (const key in allowedFields) {
                    if (data[key] !== undefined) {
                        updates.push(allowedFields[key] + ' = ?');
                        values.push(key === 'traits' ? JSON.stringify(data[key]) : data[key]);
                    }
                }
                if (data.traits !== undefined) {
                    const tIdx = updates.indexOf('traits = ?');
                    if (tIdx !== -1) { updates.splice(tIdx, 1); values.splice(tIdx, 1); }
                    updates.push('traits = ?');
                    values.push(JSON.stringify(data.traits));
                }

                if (!updates.length) {
                    res.writeHead(400); res.end(JSON.stringify({ success: false, message: '没有要更新的字段' })); return;
                }
                values.push(petId);
                await db.query('UPDATE pets SET ' + updates.join(', ') + ' WHERE id = ?', values);
                const updated = await db.query('SELECT * FROM pets WHERE id = ?', [petId]);
                res.writeHead(200);
                res.end(JSON.stringify({ success: true, message: '更新成功', pet: mapPet(updated[0]) }));
            } catch (err) {
                console.error('[Pet] 更新宠物失败:', err);
                console.error('[Pet] SQL:', 'UPDATE pets SET ' + updates.join(', ') + ' WHERE id = ?');
                console.error('[Pet] Values:', values);
                res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误: ' + err.message }));
            }
        });
    } catch (err) {
        console.error('[Pet] 更新宠物失败:', err);
        res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
    }
}

// 删除宠物
async function handleDeletePet(req, res, petId) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'DELETE') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    try {
        const rows = await db.query('SELECT user_id FROM pets WHERE id = ?', [petId]);
        if (!rows.length) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '宠物不存在' })); return; }
        if (rows[0].user_id !== userId) { res.writeHead(403); res.end(JSON.stringify({ success: false, message: '无权删除该宠物' })); return; }
        await db.query('DELETE FROM pets WHERE id = ?', [petId]);
        res.writeHead(200);
        res.end(JSON.stringify({ success: true, message: '删除成功' }));
    } catch (err) {
        console.error('[Pet] 删除宠物失败:', err);
        res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
    }
}

// 添加健康记录
async function handleAddHealthRecord(req, res, petId) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    try {
        const rows = await db.query('SELECT * FROM pets WHERE id = ?', [petId]);
        if (!rows.length) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '宠物不存在' })); return; }
        if (rows[0].user_id !== userId) { res.writeHead(403); res.end(JSON.stringify({ success: false, message: '无权操作该宠物' })); return; }

        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', async function() {
            try {
                const data = JSON.parse(body);
                if (!data.title) {
                    res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请填写记录标题' })); return;
                }

                let healthRecords;
                try { healthRecords = JSON.parse(rows[0].health_records || '[]'); } catch(e) { healthRecords = []; }

                const record = {
                    id: 'health_' + Date.now(),
                    type: data.type || 'other',
                    icon: data.icon || 'fa-heart',
                    title: data.title,
                    date: data.date || new Date().toISOString().split('T')[0],
                    notes: data.notes || ''
                };
                healthRecords.push(record);
                await db.query('UPDATE pets SET health_records = ? WHERE id = ?', [JSON.stringify(healthRecords), petId]);
                res.writeHead(200);
                res.end(JSON.stringify({ success: true, message: '健康记录添加成功', healthRecord: record }));
            } catch (err) {
                console.error('[Pet] 添加健康记录失败:', err);
                res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
            }
        });
    } catch (err) {
        console.error('[Pet] 添加健康记录失败:', err);
        res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
    }
}

/**
 * POST /api/pet/avatar/upload
 * 上传宠物头像到 images/pets_icon/ 目录
 * body: { imageBase64 }
 * 返回: { success, filename, url }
 */
function handlePetAvatarUpload(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { imageBase64 } = JSON.parse(body);
            if (!imageBase64) { sendJson(res, 400, { success: false, message: '缺少图片数据' }); return; }

            const match = imageBase64.match(/^data:image\/(\w+);base64,(.+)$/);
            if (!match) { sendJson(res, 400, { success: false, message: '图片格式不支持' }); return; }

            ensurePetIconsDir();
            const ext = match[1] || 'jpg';
            const buf = Buffer.from(match[2], 'base64');
            const id = genId();
            const filename = `${id}.${ext}`;
            const filepath = path.join(PET_ICONS_DIR, filename);

            fs.writeFileSync(filepath, buf);

            const url = `images/pets_icon/${filename}`;
            console.log(`[PetAvatar] 上传: ${filename} | 路径: ${url}`);
            sendJson(res, 200, { success: true, filename, url });
        } catch (e) {
            console.error('[PetAvatar] 上传失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

// 设置主要档案
async function handleSetPrimaryPet(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'PUT') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const userId = verifyAndGetUserId(req);
    if (!userId) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '请先登录' })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async function() {
        try {
            const data = JSON.parse(body);
            if (!data.petId) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '缺少宠物ID' })); return;
            }

            // 验证宠物属于当前用户
            const rows = await db.query('SELECT user_id FROM pets WHERE id = ?', [data.petId]);
            if (!rows.length) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '宠物不存在' })); return; }
            if (rows[0].user_id !== userId) { res.writeHead(403); res.end(JSON.stringify({ success: false, message: '无权操作' })); return; }

            // 取消该用户所有主档案
            await db.query('UPDATE pets SET is_primary = 0 WHERE user_id = ?', [userId]);
            // 设置新的主档案
            await db.query('UPDATE pets SET is_primary = 1 WHERE id = ?', [data.petId]);

            const updated = await db.query('SELECT * FROM pets WHERE id = ?', [data.petId]);
            res.writeHead(200);
            res.end(JSON.stringify({ success: true, message: '已设为主档案', pet: mapPet(updated[0]) }));
        } catch (err) {
            console.error('[Pet] 设置主档案失败:', err);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
        }
    });
}

module.exports = {
    handleGetPets, handleGetPetById, handleCreatePet,
    handleUpdatePet, handleDeletePet, handleAddHealthRecord,
    handlePetAvatarUpload, handleSetPrimaryPet
};
