/**
 * 管理员后台 API 处理模块
 * 提供用户管理、商家管理、商品管理、订单管理等全套数据操作接口
 */

const fs = require('fs');
const path = require('path');
const db = require('./db');
const userManager = require('./userManager');

function setHeaders(res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify(data));
}

function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', c => body += c.toString());
        req.on('end', () => {
            try { resolve(body ? JSON.parse(body) : {}); }
            catch (e) { reject(e); }
        });
        req.on('error', reject);
    });
}

function ensureAdminUploadDir() {
    const uploadDir = path.join(__dirname, '..', 'images', 'products');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    return uploadDir;
}

function saveBase64ImageToProducts(base64, originalName = '') {
    const m = String(base64 || '').match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i);
    if (!m) throw new Error('图片格式不支持，仅支持 png/jpg/jpeg/webp/gif');

    const extRaw = m[1].toLowerCase();
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
    const data = m[2];
    const buf = Buffer.from(data, 'base64');
    if (!buf.length) throw new Error('图片数据为空');

    const uploadDir = ensureAdminUploadDir();
    const safeBase = (originalName || 'product').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'product';
    const filename = `${safeBase}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const abs = path.join(uploadDir, filename);
    fs.writeFileSync(abs, buf);

    return `images/products/${filename}`;
}

// ============================================================
// 仪表盘概览
// GET /api/admin/dashboard
// ============================================================
async function handleDashboard(req, res) {
    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const [
            userRows,
            productRows,
            orderRows,
            merchantRows,
            photoRows
        ] = await Promise.all([
            db.query('SELECT COUNT(*) AS cnt FROM users'),
            db.query('SELECT COUNT(*) AS cnt FROM products'),
            db.query('SELECT COUNT(*) AS cnt FROM orders'),
            db.query('SELECT COUNT(*) AS cnt FROM merchants'),
            db.query('SELECT COUNT(*) AS cnt FROM photos')
        ]);

        const revenueRows = await db.query(
            'SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)'
        );
        const newUserRows = await db.query(
            'SELECT COUNT(*) AS cnt FROM users WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
        );
        const newOrderRows = await db.query(
            'SELECT COUNT(*) AS cnt FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
        );

        sendJson(res, 200, {
            success: true,
            stats: {
                totalUsers:    userRows[0]?.cnt || 0,
                totalProducts: productRows[0]?.cnt || 0,
                totalOrders:   orderRows[0]?.cnt || 0,
                totalMerchants: merchantRows[0]?.cnt || 0,
                totalPhotos:   photoRows[0]?.cnt || 0,
                monthRevenue:  parseFloat(revenueRows?.total || 0),
                newUsers:      newUserRows[0]?.cnt || 0,
                newOrders:     newOrderRows[0]?.cnt || 0
            }
        });
    } catch (e) {
        console.error('[Admin] Dashboard 失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
    }
}

// ============================================================
// 用户管理
// GET    /api/admin/users    - 用户列表
// POST   /api/admin/users/:id/set-admin    - 设为管理员
// POST   /api/admin/users/:id/revoke-admin - 撤销管理员
// POST   /api/admin/users/:id/ban          - 封禁用户
// POST   /api/admin/users/:id/unban        - 解封用户
// DELETE /api/admin/users/:id             - 删除用户
// PUT    /api/admin/users/:id             - 编辑用户
// ============================================================
async function handleAdminUsers(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    // 提取用户 ID（路径: /api/admin/users/:id/...）
    const userMatch = pathname.match(/^\/api\/admin\/users(?:\/([\w-]+))?(\/.*)?$/);
    if (!userMatch) { sendJson(res, 404, { success: false, message: '路由不匹配' }); return; }
    const userId = userMatch[1]; // undefined 表示 /api/admin/users（列表）
    const subAction = userMatch[2] ? userMatch[2].replace(/^\//, '') : null;

    // GET - 用户列表（支持 /api/admin/users 和 /api/admin/users/）
    if (req.method === 'GET' && !userId) {
        try {
            const keyword = parsedUrl.query.keyword || '';
            const status   = parsedUrl.query.status;
            let sql = `SELECT id, username, email, phone, petname, avatar, role, status, ai_ban_expires, created_at, last_login FROM users WHERE 1=1`;
            const params = [];
            if (keyword) { sql += ' AND (username LIKE ? OR petname LIKE ? OR email LIKE ?)'; const k = `%${keyword}%`; params.push(k, k, k); }
            if (status !== undefined && status !== '') { sql += ' AND status = ?'; params.push(parseInt(status)); }
            sql += ' ORDER BY created_at DESC';

            const rows = await db.query(sql, params);
            sendJson(res, 200, {
                success: true,
                users: rows.map(r => ({
                    id: r.id, username: r.username, email: r.email,
                    phone: r.phone || '', petname: r.petname || '',
                    avatar: r.avatar || '',
                    role: r.role || 'user',
                    status: !!r.status,
                    aiBanExpires: r.ai_ban_expires ? r.ai_ban_expires.toISOString() : null,
                    createdAt: r.created_at ? r.created_at.toISOString() : null,
                    lastLogin: r.last_login ? r.last_login.toISOString() : null
                }))
            });
        } catch (e) {
            console.error('[Admin] 获取用户列表失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误' });
        }
        return;
    }

    if (subAction === 'set-admin' && req.method === 'POST') {
        try {
            await db.query('UPDATE users SET role = ? WHERE id = ?', ['admin', userId]);
            console.log(`[Admin] 用户 ${userId} 被设为管理员`);
            sendJson(res, 200, { success: true, message: '已设为管理员' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    if (subAction === 'revoke-admin' && req.method === 'POST') {
        try {
            await db.query('UPDATE users SET role = ? WHERE id = ?', ['user', userId]);
            sendJson(res, 200, { success: true, message: '已撤销管理员权限' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    if (subAction === 'ban' && req.method === 'POST') {
        try {
            await db.query('UPDATE users SET status = 0 WHERE id = ?', [userId]);
            sendJson(res, 200, { success: true, message: '用户已封禁' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    if (subAction === 'unban' && req.method === 'POST') {
        try {
            await db.query('UPDATE users SET status = 1 WHERE id = ?', [userId]);
            sendJson(res, 200, { success: true, message: '用户已解封' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    if (subAction === 'ban-ai' && req.method === 'POST') {
        try {
            let body = '';
            req.on('data', c => body += c.toString());
            req.on('end', async () => {
                try {
                    const { hours } = JSON.parse(body || '{}');
                    const banExpires = hours && hours > 0
                        ? new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
                        : null;
                    await db.query('UPDATE users SET ai_ban_expires = ? WHERE id = ?', [banExpires, userId]);
                    const msg = banExpires
                        ? `AI 生成权限已封禁 ${hours} 小时`
                        : 'AI 生成权限已永久封禁';
                    console.log(`[Admin] 用户 ${userId} ${msg}`);
                    sendJson(res, 200, { success: true, message: msg });
                } catch (e) {
                    sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
                }
            });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    if (subAction === 'unban-ai' && req.method === 'POST') {
        try {
            await db.query('UPDATE users SET ai_ban_expires = NULL WHERE id = ?', [userId]);
            console.log(`[Admin] 用户 ${userId} AI 生成权限已解禁`);
            sendJson(res, 200, { success: true, message: 'AI 生成权限已解禁' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    if (req.method === 'DELETE' && !subAction) {
        try {
            await db.query('DELETE FROM users WHERE id = ?', [userId]);
            console.log(`[Admin] 删除用户 ${userId}`);
            sendJson(res, 200, { success: true, message: '用户已删除' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    if (req.method === 'PUT' && !subAction) {
        try {
            const body = await parseBody(req);
            const allowed = ['petname', 'phone', 'email', 'role', 'status'];
            const updates = [];
            const values  = [];
            for (const key of allowed) {
                if (body[key] !== undefined) {
                    updates.push(`${key} = ?`);
                    values.push(key === 'status' ? (body[key] ? 1 : 0) : body[key]);
                }
            }
            if (!updates.length) { sendJson(res, 400, { success: false, message: '没有要更新的字段' }); return; }
            values.push(userId);
            await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
            sendJson(res, 200, { success: true, message: '用户信息已更新' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 商品图片上传
// POST /api/admin/upload-image
// body: { imageBase64, filename }
// ============================================================
async function handleAdminUploadImage(req, res) {
    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const body = await parseBody(req);
        if (!body.imageBase64) {
            sendJson(res, 400, { success: false, message: '缺少图片数据 imageBase64' });
            return;
        }
        const relativePath = saveBase64ImageToProducts(body.imageBase64, body.filename || 'product');
        sendJson(res, 200, { success: true, url: relativePath, message: '图片上传成功' });
    } catch (e) {
        sendJson(res, 500, { success: false, message: '上传失败: ' + e.message });
    }
}

// ============================================================
// 商品管理
// GET    /api/admin/products   - 商品列表
// POST   /api/admin/products   - 新增商品
// PUT    /api/admin/products/:id - 更新商品
// DELETE /api/admin/products/:id - 删除商品
// ============================================================
async function handleAdminProducts(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const prodMatch = pathname.match(/^\/api\/admin\/products(?:\/([\w-]+))?$/);
    if (!prodMatch) { sendJson(res, 404, { success: false }); return; }
    const productId = prodMatch[1];

    // 列表
    if (!productId && req.method === 'GET') {
        try {
            const rows = await db.query(
                'SELECT * FROM products ORDER BY created_at DESC'
            );
            sendJson(res, 200, { success: true, products: rows });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    // 单个商品
    if (productId && req.method === 'GET') {
        try {
            const rows = await db.query('SELECT * FROM products WHERE id = ?', [productId]);
            if (!rows.length) { sendJson(res, 404, { success: false, message: '商品不存在' }); return; }
            sendJson(res, 200, { success: true, product: rows[0] });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    // 新增
    if (!productId && req.method === 'POST') {
        try {
            const body = await parseBody(req);
            const id = body.id || 'prod_' + Date.now();
            const fields = ['id', 'merchant_id', 'name', 'desc', 'detail', 'price', 'old_price',
                'thumb', 'preview', 'detail_images', 'category', 'slot', 'tag', 'hot',
                'stock', 'sales_count', 'views', 'release_date', 'merchant_name',
                'merchant_level', 'merchant_verified', 'discount_rate', 'discount_start', 'discount_end', 'enabled'];
            const cols = []; const phs = []; const vals = [];
            for (const f of fields) {
                if (body[f] !== undefined) { cols.push(f); phs.push('?'); vals.push(body[f]); }
            }
            if (!cols.length) { sendJson(res, 400, { success: false, message: '缺少商品数据' }); return; }
            await db.query(`INSERT INTO products (${cols.join(',')}) VALUES (${phs.join(',')})`, vals);
            sendJson(res, 200, { success: true, id, message: '商品已创建' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    // 更新
    if (productId && req.method === 'PUT') {
        try {
            const body = await parseBody(req);
            const allowed = ['name', 'desc', 'detail', 'price', 'old_price', 'thumb', 'preview',
                'detail_images', 'category', 'slot', 'tag', 'hot', 'stock', 'sales_count',
                'views', 'release_date', 'merchant_name', 'merchant_level',
                'merchant_verified', 'discount_rate', 'discount_start', 'discount_end', 'enabled', 'merchant_id'];
            const updates = []; const vals = [];
            for (const key of allowed) {
                if (body[key] !== undefined) { updates.push(`${key} = ?`); vals.push(body[key]); }
            }
            if (!updates.length) { sendJson(res, 400, { success: false, message: '没有要更新的字段' }); return; }
            vals.push(productId);
            await db.query(`UPDATE products SET ${updates.join(',')} WHERE id = ?`, vals);
            sendJson(res, 200, { success: true, message: '商品已更新' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    // 删除
    if (productId && req.method === 'DELETE') {
        try {
            await db.query('DELETE FROM products WHERE id = ?', [productId]);
            sendJson(res, 200, { success: true, message: '商品已删除' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 商家管理
// GET    /api/admin/merchants     - 商家列表
// PUT    /api/admin/merchants/:id - 更新商家
// DELETE /api/admin/merchants/:id - 删除商家
// ============================================================
async function handleAdminMerchants(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const merchMatch = pathname.match(/^\/api\/admin\/merchants(?:\/([\w-]+))?$/);
    if (!merchMatch) { sendJson(res, 404, { success: false }); return; }
    const merchantId = merchMatch[1];

    if (!merchantId && req.method === 'GET') {
        try {
            const rows = await db.query('SELECT * FROM merchants ORDER BY created_at DESC');
            sendJson(res, 200, { success: true, merchants: rows });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误' }); }
        return;
    }

    if (merchantId && req.method === 'PUT') {
        try {
            const body = await parseBody(req);
            const allowed = ['shop_name', 'shop_desc', 'level', 'credit_score', 'total_sales',
                'contact_phone', 'contact_qq', 'verified', 'status'];
            const updates = []; const vals = [];
            for (const key of allowed) {
                if (body[key] !== undefined) { updates.push(`${key} = ?`); vals.push(body[key]); }
            }
            if (!updates.length) { sendJson(res, 400, { success: false, message: '没有要更新的字段' }); return; }
            vals.push(merchantId);
            await db.query(`UPDATE merchants SET ${updates.join(',')} WHERE id = ?`, vals);
            sendJson(res, 200, { success: true, message: '商家信息已更新' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    if (merchantId && req.method === 'DELETE') {
        try {
            await db.query('DELETE FROM merchants WHERE id = ?', [merchantId]);
            sendJson(res, 200, { success: true, message: '商家已删除' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 订单管理
// GET    /api/admin/orders         - 订单列表
// GET    /api/admin/orders/:id     - 订单详情（含明细）
// PUT    /api/admin/orders/:id/status - 更新订单状态
// DELETE /api/admin/orders/:id     - 删除订单
// GET    /api/admin/orders-stats   - 订单统计数据（用于可视化）
// ============================================================
async function handleAdminOrders(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    // 获取订单统计数据（用于可视化）
    if (pathname === '/api/admin/orders-stats' && req.method === 'GET') {
        try {
            // 状态分布统计
            const statusRows = await db.query(
                `SELECT status, COUNT(*) as count, COALESCE(SUM(total), 0) as total_amount
                 FROM orders GROUP BY status`
            );

            // 每日订单统计（最近30天）
            const dailyRows = await db.query(
                `SELECT DATE(created_at) as date, COUNT(*) as order_count,
                        COALESCE(SUM(total), 0) as daily_amount
                 FROM orders
                 WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
                 GROUP BY DATE(created_at)
                 ORDER BY date ASC`
            );

            // 商品销量排行（top 10）
            const salesRows = await db.query(
                `SELECT oi.name, SUM(oi.qty) as total_qty, COALESCE(SUM(oi.subtotal), 0) as total_amount
                 FROM order_items oi
                 JOIN orders o ON oi.order_id = o.id
                 GROUP BY oi.name
                 ORDER BY total_amount DESC
                 LIMIT 10`
            );

            // 月度营收统计
            const monthlyRows = await db.query(
                `SELECT DATE_FORMAT(created_at, '%Y-%m') as month,
                        COALESCE(SUM(total), 0) as revenue, COUNT(*) as order_count
                 FROM orders
                 GROUP BY DATE_FORMAT(created_at, '%Y-%m')
                 ORDER BY month ASC
                 LIMIT 12`
            );

            // 订单状态分布饼图数据
            const statusMap = {
                'pending': '待发货',
                'shipped': '已发货',
                'completed': '已完成',
                'refund': '退款'
            };

            sendJson(res, 200, {
                success: true,
                stats: {
                    statusDistribution: statusRows.map(r => ({
                        name: statusMap[r.status] || r.status,
                        value: r.count,
                        amount: parseFloat(r.total_amount)
                    })),
                    dailyOrders: dailyRows.map(r => ({
                        date: r.date,
                        count: r.order_count,
                        amount: parseFloat(r.daily_amount)
                    })),
                    topProducts: salesRows.map(r => ({
                        name: r.name,
                        qty: r.total_qty,
                        amount: parseFloat(r.total_amount)
                    })),
                    monthlyRevenue: monthlyRows.map(r => ({
                        month: r.month,
                        revenue: parseFloat(r.revenue),
                        count: r.order_count
                    }))
                }
            });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    // 更新订单状态（/api/admin/orders/:id/status）
    const statusMatch = pathname.match(/^\/api\/admin\/orders\/([\w-]+)\/status$/);
    if (statusMatch && req.method === 'PUT') {
        const orderId = statusMatch[1];
        try {
            const body = await parseBody(req);
            const newStatus = body.status;
            const validStatuses = ['pending', 'shipped', 'completed', 'refund'];
            if (!newStatus || !validStatuses.includes(newStatus)) {
                sendJson(res, 400, { success: false, message: '无效的订单状态' }); return;
            }

            let updateSql = 'UPDATE orders SET status = ?';
            const params = [newStatus];

            if (newStatus === 'shipped') {
                updateSql += ', shipping_time = NOW()';
            } else if (newStatus === 'completed') {
                updateSql += ', completed_time = NOW()';
            } else if (newStatus === 'refund') {
                updateSql += ', refund_time = NOW()';
            }

            updateSql += ' WHERE id = ?';
            params.push(orderId);

            const result = await db.query(updateSql, params);
            if (!result || result.affectedRows === 0) {
                sendJson(res, 404, { success: false, message: '订单不存在' }); return;
            }

            console.log(`[Admin] 订单 ${orderId} 状态更新为 ${newStatus}`);
            sendJson(res, 200, { success: true, message: '订单状态已更新' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    const orderMatch = pathname.match(/^\/api\/admin\/orders(?:\/([\w-]+))?$/);
    if (!orderMatch) { sendJson(res, 404, { success: false }); return; }
    const orderId = orderMatch[1];

    // 列表
    if (!orderId && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            const statusFilter = parsedUrl.query.status || '';
            let sql = 'SELECT o.*, (SELECT GROUP_CONCAT(CONCAT(oi.name, \'×\', oi.qty) SEPARATOR \', \') FROM order_items oi WHERE oi.order_id = o.id) AS items_summary FROM orders o WHERE 1=1';
            const params = [];
            if (keyword) { sql += ' AND (o.username LIKE ? OR o.id LIKE ?)'; const k = `%${keyword}%`; params.push(k, k); }
            if (statusFilter) { sql += ' AND o.status = ?'; params.push(statusFilter); }
            sql += ' ORDER BY o.created_at DESC LIMIT 200';
            const rows = await db.query(sql, params);
            sendJson(res, 200, { success: true, orders: rows });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    // 订单详情（含明细）
    if (orderId && req.method === 'GET') {
        try {
            const orderRows = await db.query('SELECT * FROM orders WHERE id = ?', [orderId]);
            if (!orderRows.length) { sendJson(res, 404, { success: false, message: '订单不存在' }); return; }
            const order = orderRows[0];

            const itemRows = await db.query(
                'SELECT name, price, qty, subtotal FROM order_items WHERE order_id = ?',
                [orderId]
            );

            sendJson(res, 200, {
                success: true,
                order: {
                    id: order.id,
                    username: order.username,
                    phone: order.phone || '',
                    status: order.status || 'pending',
                    subtotal: parseFloat(order.subtotal),
                    discount: parseFloat(order.discount),
                    total: parseFloat(order.total),
                    shippingTime: order.shipping_time ? order.shipping_time.toISOString() : null,
                    completedTime: order.completed_time ? order.completed_time.toISOString() : null,
                    refundTime: order.refund_time ? order.refund_time.toISOString() : null,
                    createdAt: order.created_at ? order.created_at.toISOString() : null,
                    items: itemRows.map(i => ({
                        name: i.name,
                        price: parseFloat(i.price),
                        qty: i.qty,
                        subtotal: parseFloat(i.subtotal)
                    }))
                }
            });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    // 删除订单
    if (orderId && req.method === 'DELETE') {
        try {
            await db.query('DELETE FROM order_items WHERE order_id = ?', [orderId]);
            await db.query('DELETE FROM orders WHERE id = ?', [orderId]);
            sendJson(res, 200, { success: true, message: '订单已删除' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 宠物管理
// GET    /api/admin/pets      - 宠物列表
// DELETE /api/admin/pets/:id - 删除宠物
// ============================================================
async function handleAdminPets(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const petMatch = pathname.match(/^\/api\/admin\/pets(?:\/([\w-]+))?$/);
    if (!petMatch) { sendJson(res, 404, { success: false }); return; }
    const petId = petMatch[1];

    if (!petId && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            let sql = 'SELECT p.*, u.username FROM pets p LEFT JOIN users u ON p.user_id = u.id WHERE 1=1';
            const params = [];
            if (keyword) { sql += ' AND (p.name LIKE ? OR u.username LIKE ?)'; const k = `%${keyword}%`; params.push(k, k); }
            sql += ' ORDER BY p.created_at DESC';
            const rows = await db.query(sql, params);
            sendJson(res, 200, { success: true, pets: rows });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    if (petId && req.method === 'DELETE') {
        try {
            await db.query('DELETE FROM pets WHERE id = ?', [petId]);
            sendJson(res, 200, { success: true, message: '宠物档案已删除' });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// AI 图片管理
// GET    /api/admin/ai-images       - AI 图片列表
// DELETE /api/admin/ai-images/:id    - 删除 AI 图片
// GET    /api/admin/ai-images/users  - 获取所有有 AI 生成记录的用户列表
// POST   /api/admin/ai-images/:username/ban     - 封禁用户 AI 生成权限（小时）
// POST   /api/admin/ai-images/:username/unban   - 解封用户 AI 生成权限
// GET    /api/admin/ai-bans          - 获取被封禁的用户列表
// ============================================================
async function handleAdminAiImages(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    // 获取所有有 AI 生成记录的用户列表
    if (pathname === '/api/admin/ai-images/users' && req.method === 'GET') {
        try {
            const rows = await db.query(`
                SELECT username, COUNT(*) as total_count,
                       COUNT(CASE WHEN status = 1 THEN 1 END) as selected_count,
                       MAX(created_at) as last_generate_time
                FROM ai_generated_images
                GROUP BY username
                ORDER BY total_count DESC
            `);
            sendJson(res, 200, { success: true, users: rows });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    // 获取被封禁的用户列表
    if (pathname === '/api/admin/ai-bans' && req.method === 'GET') {
        try {
            const rows = await db.query(`
                SELECT * FROM ai_bans
                ORDER BY banned_at DESC
            `);
            sendJson(res, 200, { success: true, bans: rows });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    // 封禁用户 AI 生成权限
    const banMatch = pathname.match(/^\/api\/admin\/ai-images\/([\w-]+)\/ban$/);
    if (banMatch && req.method === 'POST') {
        const username = banMatch[1];
        try {
            const body = await parseBody(req);
            const hours = parseInt(body.hours) || 24;
            const reason = body.reason || '管理员操作';

            // 检查是否已存在封禁记录
            const existing = await db.query('SELECT * FROM ai_bans WHERE username = ? AND unbanned_at IS NULL', [username]);

            if (existing && existing.length > 0) {
                // 更新现有封禁的结束时间
                const existingBan = existing[0];
                const newEndTime = new Date(new Date(existingBan.banned_at).getTime() + hours * 60 * 60 * 1000);
                await db.query('UPDATE ai_bans SET banned_until = ?, reason = ? WHERE id = ?', [newEndTime, reason, existingBan.id]);
                console.log(`[Admin] 用户 ${username} AI 生成权限封禁延长至 ${newEndTime}`);
            } else {
                const bannedUntil = new Date(Date.now() + hours * 60 * 60 * 1000);
                await db.query('INSERT INTO ai_bans (username, banned_until, reason) VALUES (?, ?, ?)', [username, bannedUntil, reason]);
                console.log(`[Admin] 用户 ${username} AI 生成权限封禁 ${hours} 小时，到 ${bannedUntil}`);
            }

            sendJson(res, 200, { success: true, message: `用户 ${username} AI 生成权限已封禁 ${hours} 小时` });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    // 解封用户 AI 生成权限
    const unbanMatch = pathname.match(/^\/api\/admin\/ai-images\/([\w-]+)\/unban$/);
    if (unbanMatch && req.method === 'POST') {
        const username = unbanMatch[1];
        try {
            await db.query('UPDATE ai_bans SET unbanned_at = NOW() WHERE username = ? AND unbanned_at IS NULL', [username]);
            console.log(`[Admin] 用户 ${username} AI 生成权限已解封`);
            sendJson(res, 200, { success: true, message: `用户 ${username} AI 生成权限已解封` });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    // AI 图片列表
    const aiImgMatch = pathname.match(/^\/api\/admin\/ai-images(?:\/([\w-]+))?$/);
    if (!aiImgMatch) { sendJson(res, 404, { success: false }); return; }
    const imageId = aiImgMatch[1];

    if (!imageId && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            const usernameFilter = parsedUrl.query.username || '';
            let sql = `
                SELECT ai.*, u.username as user_name
                FROM ai_generated_images ai
                LEFT JOIN users u ON ai.user_id = u.id
                WHERE 1=1
            `;
            const params = [];
            if (keyword) { sql += ' AND (ai.username LIKE ? OR ai.prompt LIKE ?)'; const k = `%${keyword}%`; params.push(k, k); }
            if (usernameFilter) { sql += ' AND ai.username = ?'; params.push(usernameFilter); }
            sql += ' ORDER BY ai.created_at DESC LIMIT 500';
            const rows = await db.query(sql, params);
            // 转换为前端期望的字段名
            const images = rows.map(row => ({
                id: row.id,
                username: row.username || row.user_name || '',
                prompt: row.prompt || '',
                url: row.image_url ? (
                    row.image_url.startsWith('http')
                        ? row.image_url
                        : (row.image_url.startsWith('images/')
                            ? `/${row.image_url.replace(/^\/+/, '')}`
                            : `/images/${row.image_url.replace(/^\/+/, '')}`)
                ) : '',
                status: row.status,
                createdAt: row.created_at ? (typeof row.created_at === 'string' ? row.created_at : row.created_at.toISOString()) : new Date().toISOString()
            }));
            sendJson(res, 200, { success: true, images });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    if (imageId && req.method === 'DELETE') {
        try {
            const rows = await db.query('SELECT image_url FROM ai_generated_images WHERE id = ?', [imageId]);
            if (rows && rows.image_url && !rows.image_url.startsWith('http')) {
                const filePath = require('path').join(__dirname, '..', rows.image_url);
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            }
            await db.query('DELETE FROM ai_generated_images WHERE id = ?', [imageId]);
            sendJson(res, 200, { success: true, message: 'AI 图片已删除' });
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}
// ============================================================
// 用户 AI 权限管理
// POST /api/admin/users/:id/ban-ai    - 封禁用户 AI 生成权限
// POST /api/admin/users/:id/unban-ai  - 解禁用户 AI 生成权限
// body: { hours: 封禁小时数（可选，默认永久） }
// ============================================================
async function handleAdminUserAiBan(req, res) {
    const url = require('url');
    const pathname = url.parse(req.url, true).pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const banMatch = pathname.match(/^\/api\/admin\/users\/([\w-]+)\/(ban-ai|unban-ai)$/);
    if (!banMatch) { sendJson(res, 404, { success: false, message: '路由不匹配' }); return; }
    const userId = banMatch[1];
    const action = banMatch[2];

    try {
        if (action === 'ban-ai') {
            const body = await parseBody(req);
            const hours = body.hours;
            const banExpires = hours && hours > 0
                ? new Date(Date.now() + hours * 60 * 60 * 1000)
                : null;
            await db.query('UPDATE users SET ai_ban_expires = ? WHERE id = ?', [banExpires, userId]);
            const msg = banExpires
                ? `AI 生成权限已封禁 ${hours} 小时`
                : 'AI 生成权限已永久封禁';
            console.log(`[Admin] 用户 ${userId} ${msg}`);
            sendJson(res, 200, { success: true, message: msg });
            return;
        }

        if (action === 'unban-ai') {
            await db.query('UPDATE users SET ai_ban_expires = NULL WHERE id = ?', [userId]);
            console.log(`[Admin] 用户 ${userId} AI 生成权限已解禁`);
            sendJson(res, 200, { success: true, message: 'AI 生成权限已解禁' });
            return;
        }
    } catch (e) {
        sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
    }
}

// ============================================================
// 大富翁游戏历史管理
// GET    /api/admin/monopoly/history       - 获取游戏历史列表
// DELETE /api/admin/monopoly/history/:id   - 删除游戏历史记录
// GET    /api/admin/monopoly/stats         - 获取玩家统计数据
// ============================================================
async function handleAdminGameHistory(req, res) {
    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const url = require('url');
    const parsedUrl = url.parse(req.url, true);

    if (req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            let sql = `
                SELECT gh.*,
                       u.username as winner_username
                FROM game_history gh
                LEFT JOIN users u ON gh.winner_id = u.id
                WHERE 1=1
            `;
            const params = [];
            if (keyword) {
                sql += ' AND (gh.room_code LIKE ? OR u.username LIKE ? OR gh.winner_name LIKE ?)';
                const k = `%${keyword}%`;
                params.push(k, k, k);
            }
            sql += ' ORDER BY gh.created_at DESC LIMIT 500';

            const rows = await db.query(sql, params);
            sendJson(res, 200, {
                success: true,
                history: rows.map(r => ({
                    id: r.id,
                    room_code: r.room_code,
                    winner_id: r.winner_id,
                    winner_name: r.winner_username || r.winner_name || '未知',
                    total_turns: r.total_turns || 0,
                    players: JSON.parse(r.players || '[]'),
                    final_assets: r.final_assets ? JSON.parse(r.final_assets) : {},
                    duration: r.duration || 0,
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                }))
            });
        } catch (e) {
            console.error('[Admin] 获取游戏历史失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

async function handleAdminGameHistoryDetail(req, res) {
    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const historyMatch = pathname.match(/^\/api\/admin\/monopoly\/history\/([\w-]+)$/);
    if (!historyMatch) { sendJson(res, 404, { success: false }); return; }
    const historyId = historyMatch[1];

    if (req.method === 'DELETE') {
        try {
            await db.query('DELETE FROM game_history WHERE id = ?', [historyId]);
            console.log(`[Admin] 删除游戏历史记录 ${historyId}`);
            sendJson(res, 200, { success: true, message: '游戏历史已删除' });
        } catch (e) {
            console.error('[Admin] 删除游戏历史失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 照片管理
// GET    /api/admin/photos     - 照片列表
// DELETE /api/admin/photos/:id - 删除照片
// ============================================================
async function handleAdminPhotos(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    const photoMatch = pathname.match(/^\/api\/admin\/photos(?:\/([\w-]+))?$/);
    if (!photoMatch) { sendJson(res, 404, { success: false }); return; }
    const photoId = photoMatch[1];

    if (!photoId && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            let sql = 'SELECT * FROM photos WHERE 1=1';
            const params = [];
            if (keyword) { sql += ' AND (username LIKE ? OR caption LIKE ?)'; const k = `%${keyword}%`; params.push(k, k); }
            sql += ' ORDER BY created_at DESC LIMIT 200';
            const rows = await db.query(sql, params);
            sendJson(res, 200, { success: true, photos: rows });
        } catch (e) { sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    if (photoId && req.method === 'DELETE') {
        try {
            const rows = await db.query('SELECT filename FROM photos WHERE id = ?', [photoId]);
            if (rows && rows.length > 0 && rows[0].filename) {
                const fs = require('fs');
                const filePath = require('path').join(__dirname, '..', 'uploads', rows[0].filename);
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            }
            await db.query('DELETE FROM photos WHERE id = ?', [photoId]);
            sendJson(res, 200, { success: true, message: '照片已删除' });
        } catch (e) {             sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message }); }
        return;
    }

    sendJson(res, 405, { success: false, message: '方法不允许' });
}

// ============================================================
// 社交圈管理
// GET    /api/admin/social/posts          - 帖子列表
// GET    /api/admin/social/posts/:id      - 帖子详情
// PUT    /api/admin/social/posts/:id      - 编辑帖子
// DELETE /api/admin/social/posts/:id      - 删除帖子
// GET    /api/admin/social/comments        - 评论列表
// DELETE /api/admin/social/comments/:id   - 删除评论
// GET    /api/admin/social/hashtags       - 话题列表
// POST   /api/admin/social/hashtags       - 新增话题
// PUT    /api/admin/social/hashtags/:id   - 编辑话题
// DELETE /api/admin/social/hashtags/:id   - 删除话题
// GET    /api/admin/social/follows         - 关注列表
// GET    /api/admin/social/messages        - 私信列表
// GET    /api/admin/social/notifications   - 通知列表
// DELETE /api/admin/social/notifications/:id - 删除通知
// ============================================================
function safeParse(value, fallback) {
    if (value == null || value === '') return fallback;
    if (typeof value === 'object') return value;
    if (typeof value !== 'string') return fallback;
    try { return JSON.parse(value); } catch { return fallback; }
}

async function handleAdminSocial(req, res) {
    const url = require('url');
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') { setHeaders(res); res.writeHead(200); res.end(); return; }

    // ---- 帖子路由 ----
    const postsMatch = pathname.match(/^\/api\/admin\/social\/posts(?:\/([\w-]+))?$/);
    if (postsMatch) {
        const postId = postsMatch[1];

        // 帖子列表
        if (!postId && req.method === 'GET') {
            try {
                const keyword = parsedUrl.query.keyword || '';
                const statusFilter = parsedUrl.query.status;
                let sql = `SELECT p.*, u.username as owner_username
                           FROM social_posts p
                           LEFT JOIN users u ON p.user_id = u.id
                           WHERE 1=1`;
                const params = [];
                if (keyword) {
                    sql += ' AND (p.username LIKE ? OR p.content LIKE ?)';
                    const k = `%${keyword}%`;
                    params.push(k, k);
                }
                if (statusFilter !== undefined && statusFilter !== '') {
                    sql += ' AND p.status = ?';
                    params.push(parseInt(statusFilter));
                }
                sql += ' ORDER BY p.created_at DESC LIMIT 500';

                const rows = await db.query(sql, params);
                const posts = rows.map(r => ({
                    id: r.id,
                    user_id: r.user_id,
                    username: r.username || r.owner_username || '',
                    pet_id: r.pet_id,
                    content: r.content || '',
                    images: safeParse(r.images, []),
                    visibility: r.visibility || 'public',
                    location: r.location || '',
                    likes_count: r.likes_count || 0,
                    comments_count: r.comments_count || 0,
                    shares_count: r.shares_count || 0,
                    collects_count: r.collects_count || 0,
                    is_top: !!r.is_top,
                    is_hot: !!r.is_hot,
                    status: r.status,
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString(),
                    updated_at: r.updated_at ? (typeof r.updated_at === 'string' ? r.updated_at : r.updated_at.toISOString()) : new Date().toISOString()
                }));
                sendJson(res, 200, { success: true, posts });
                return;
            } catch (e) {
                console.error('[Admin] 获取帖子列表失败:', e.message);
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 帖子详情
        if (postId && req.method === 'GET') {
            try {
                const rows = await db.query('SELECT * FROM social_posts WHERE id = ?', [postId]);
                if (!rows.length) { sendJson(res, 404, { success: false, message: '帖子不存在' }); return; }
                const r = rows[0];
                sendJson(res, 200, {
                    success: true,
                    post: {
                        id: r.id,
                        user_id: r.user_id,
                        username: r.username || '',
                        pet_id: r.pet_id,
                        content: r.content || '',
                        images: safeParse(r.images, []),
                        visibility: r.visibility || 'public',
                        location: r.location || '',
                        likes_count: r.likes_count || 0,
                        comments_count: r.comments_count || 0,
                        is_top: !!r.is_top,
                        is_hot: !!r.is_hot,
                        status: r.status,
                        created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : null,
                        updated_at: r.updated_at ? (typeof r.updated_at === 'string' ? r.updated_at : r.updated_at.toISOString()) : null
                    }
                });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 编辑帖子
        if (postId && req.method === 'PUT') {
            try {
                const body = await parseBody(req);
                const allowed = ['content', 'visibility', 'location', 'is_top', 'is_hot', 'status'];
                const updates = [];
                const vals = [];
                for (const key of allowed) {
                    if (body[key] !== undefined) {
                        updates.push(`${key} = ?`);
                        if (key === 'is_top' || key === 'is_hot' || key === 'status') {
                            vals.push(body[key] ? 1 : 0);
                        } else {
                            vals.push(body[key]);
                        }
                    }
                }
                if (!updates.length) { sendJson(res, 400, { success: false, message: '没有要更新的字段' }); return; }
                vals.push(postId);
                await db.query(`UPDATE social_posts SET ${updates.join(', ')} WHERE id = ?`, vals);
                sendJson(res, 200, { success: true, message: '帖子已更新' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 删除帖子
        if (postId && req.method === 'DELETE') {
            try {
                await db.query('DELETE FROM social_likes WHERE post_id = ?', [postId]);
                await db.query('DELETE FROM social_comments WHERE post_id = ?', [postId]);
                await db.query('DELETE FROM social_bookmarks WHERE post_id = ?', [postId]);
                await db.query('DELETE FROM social_post_tags WHERE post_id = ?', [postId]);
                await db.query('DELETE FROM social_notifications WHERE post_id = ?', [postId]);
                await db.query('DELETE FROM social_posts WHERE id = ?', [postId]);
                sendJson(res, 200, { success: true, message: '帖子已删除' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        sendJson(res, 405, { success: false, message: '方法不允许' });
        return;
    }

    // ---- 评论路由 ----
    const commentsMatch = pathname.match(/^\/api\/admin\/social\/comments(?:\/([\w-]+))?$/);
    if (commentsMatch) {
        const commentId = commentsMatch[1];

        // 评论列表
        if (!commentId && req.method === 'GET') {
            try {
                const keyword = parsedUrl.query.keyword || '';
                let sql = `SELECT c.*, p.content as post_content
                           FROM social_comments c
                           LEFT JOIN social_posts p ON c.post_id = p.id
                           WHERE c.status = 1`;
                const params = [];
                if (keyword) {
                    sql += ' AND (c.username LIKE ? OR c.content LIKE ?)';
                    const k = `%${keyword}%`;
                    params.push(k, k);
                }
                sql += ' ORDER BY c.created_at DESC LIMIT 500';

                const rows = await db.query(sql, params);
                sendJson(res, 200, {
                    success: true,
                    comments: rows.map(r => ({
                        id: r.id,
                        post_id: r.post_id,
                        post_content: r.post_content ? (r.post_content.length > 30 ? r.post_content.slice(0, 30) + '…' : r.post_content) : '（已删除）',
                        parent_id: r.parent_id,
                        user_id: r.user_id,
                        username: r.username || '',
                        reply_to_username: r.reply_to_username || '',
                        content: r.content || '',
                        likes_count: r.likes_count || 0,
                        reply_count: r.reply_count || 0,
                        status: r.status,
                        created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                    }))
                });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 删除评论
        if (commentId && req.method === 'DELETE') {
            try {
                await db.query('DELETE FROM social_comment_likes WHERE comment_id = ?', [commentId]);
                await db.query('DELETE FROM social_notifications WHERE comment_id = ?', [commentId]);
                await db.query('DELETE FROM social_comments WHERE id = ?', [commentId]);
                sendJson(res, 200, { success: true, message: '评论已删除' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        sendJson(res, 405, { success: false, message: '方法不允许' });
        return;
    }

    // ---- 话题路由 ----
    const hashtagsMatch = pathname.match(/^\/api\/admin\/social\/hashtags(?:\/(\d+))?$/);
    if (hashtagsMatch) {
        const hashtagId = hashtagsMatch[1];

        // 话题列表
        if (!hashtagId && req.method === 'GET') {
            try {
                const rows = await db.query('SELECT * FROM social_hashtags ORDER BY posts_count DESC, created_at DESC');
                sendJson(res, 200, {
                    success: true,
                    hashtags: rows.map(r => ({
                        id: r.id,
                        name: r.name || '',
                        description: r.description || '',
                        posts_count: r.posts_count || 0,
                        followers_count: r.followers_count || 0,
                        is_hot: !!r.is_hot,
                        status: r.status,
                        created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                    }))
                });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 新增话题
        if (!hashtagId && req.method === 'POST') {
            try {
                const body = await parseBody(req);
                if (!body.name || !body.name.trim()) {
                    sendJson(res, 400, { success: false, message: '话题名称不能为空' });
                    return;
                }
                const name = body.name.trim().replace(/^#+/, '');
                const existing = await db.query('SELECT * FROM social_hashtags WHERE name = ?', [name]);
                if (existing && existing.length > 0) {
                    sendJson(res, 400, { success: false, message: '话题已存在' });
                    return;
                }
                await db.query(
                    'INSERT INTO social_hashtags (name, description, is_hot, status) VALUES (?, ?, ?, ?)',
                    [name, body.description || '', body.is_hot ? 1 : 0, body.status !== undefined ? (body.status ? 1 : 0) : 1]
                );
                sendJson(res, 200, { success: true, message: '话题已创建' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 编辑话题
        if (hashtagId && req.method === 'PUT') {
            try {
                const body = await parseBody(req);
                const allowed = ['name', 'description', 'is_hot', 'status'];
                const updates = [];
                const vals = [];
                for (const key of allowed) {
                    if (body[key] !== undefined) {
                        updates.push(`${key} = ?`);
                        if (key === 'is_hot' || key === 'status') {
                            vals.push(body[key] ? 1 : 0);
                        } else {
                            vals.push(body[key]);
                        }
                    }
                }
                if (!updates.length) { sendJson(res, 400, { success: false, message: '没有要更新的字段' }); return; }
                vals.push(parseInt(hashtagId));
                await db.query(`UPDATE social_hashtags SET ${updates.join(', ')} WHERE id = ?`, vals);
                sendJson(res, 200, { success: true, message: '话题已更新' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        // 删除话题
        if (hashtagId && req.method === 'DELETE') {
            try {
                await db.query('DELETE FROM social_hashtags WHERE id = ?', [parseInt(hashtagId)]);
                sendJson(res, 200, { success: true, message: '话题已删除' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        sendJson(res, 405, { success: false, message: '方法不允许' });
        return;
    }

    // ---- 关注列表路由 ----
    if (pathname === '/api/admin/social/follows' && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            let sql = 'SELECT * FROM social_follows WHERE status = 1';
            const params = [];
            if (keyword) {
                sql += ' AND (follower_name LIKE ? OR following_name LIKE ?)';
                const k = `%${keyword}%`;
                params.push(k, k);
            }
            sql += ' ORDER BY created_at DESC LIMIT 500';

            const rows = await db.query(sql, params);
            sendJson(res, 200, {
                success: true,
                follows: rows.map(r => ({
                    id: r.id,
                    follower_id: r.follower_id,
                    follower_name: r.follower_name || '',
                    following_id: r.following_id,
                    following_name: r.following_name || '',
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                }))
            });
            return;
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误' });
            return;
        }
    }

    // ---- 私信列表路由 ----
    if (pathname === '/api/admin/social/messages' && req.method === 'GET') {
        try {
            const keyword = parsedUrl.query.keyword || '';
            let sql = 'SELECT * FROM social_messages WHERE 1=1';
            const params = [];
            if (keyword) {
                sql += ' AND (sender_name LIKE ? OR receiver_name LIKE ? OR content LIKE ?)';
                const k = `%${keyword}%`;
                params.push(k, k, k);
            }
            sql += ' ORDER BY created_at DESC LIMIT 500';

            const rows = await db.query(sql, params);
            sendJson(res, 200, {
                success: true,
                messages: rows.map(r => ({
                    id: r.id,
                    conversation_id: r.conversation_id || '',
                    sender_id: r.sender_id,
                    sender_name: r.sender_name || '',
                    receiver_id: r.receiver_id,
                    receiver_name: r.receiver_name || '',
                    content: r.content || '',
                    type: r.type || 'text',
                    is_read: !!r.is_read,
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                }))
            });
            return;
        } catch (e) {
            sendJson(res, 500, { success: false, message: '服务器错误' });
            return;
        }
    }

    // ---- 通知列表路由 ----
    const notifMatch = pathname.match(/^\/api\/admin\/social\/notifications(?:\/([\w-]+))?$/);
    if (notifMatch) {
        const notifId = notifMatch[1];

        if (!notifId && req.method === 'GET') {
            try {
                const keyword = parsedUrl.query.keyword || '';
                let sql = 'SELECT n.*, u.username as from_username FROM social_notifications n LEFT JOIN users u ON n.from_user_id = u.id WHERE 1=1';
                const params = [];
                if (keyword) {
                    sql += ' AND (n.content LIKE ? OR n.title LIKE ?)';
                    const k = `%${keyword}%`;
                    params.push(k, k);
                }
                sql += ' ORDER BY n.created_at DESC LIMIT 500';

                const rows = await db.query(sql, params);
                sendJson(res, 200, {
                    success: true,
                    notifications: rows.map(r => ({
                        id: r.id,
                        user_id: r.user_id,
                        type: r.type || '',
                        title: r.title || '',
                        content: r.content || '',
                        link: r.link || '',
                        from_user_id: r.from_user_id,
                        from_username: r.from_username || '',
                        post_id: r.post_id,
                        comment_id: r.comment_id,
                        is_read: !!r.is_read,
                        created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                    }))
                });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        if (notifId && req.method === 'DELETE') {
            try {
                await db.query('DELETE FROM social_notifications WHERE id = ?', [notifId]);
                sendJson(res, 200, { success: true, message: '通知已删除' });
                return;
            } catch (e) {
                sendJson(res, 500, { success: false, message: '服务器错误' });
                return;
            }
        }

        sendJson(res, 405, { success: false, message: '方法不允许' });
        return;
    }

    sendJson(res, 404, { success: false, message: '路由不存在' });
}

module.exports = {
    handleDashboard,
    handleAdminUsers,
    handleAdminUploadImage,
    handleAdminProducts,
    handleAdminMerchants,
    handleAdminOrders,
    handleAdminPets,
    handleAdminPhotos,
    handleAdminAiImages,
    handleAdminUserAiBan,
    handleAdminGameHistory,
    handleAdminGameHistoryDetail,
    handleAdminSocial
};
