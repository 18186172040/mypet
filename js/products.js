/**
 * Products API - 商品管理
 * 商品数据存储于 MySQL products 表，商品图片存于 mallimages/ 目录
 */

const fs    = require('fs');
const path  = require('path');
const crypto = require('crypto');
const db    = require('./db');

const MALL_IMAGES_DIR = path.join(__dirname, '..', 'mallimages');
const THUMB_MAX_SIZE = 800;   // 缩略图最大尺寸（像素）
const PREVIEW_MAX_SIZE = 1200; // 预览图最大尺寸（像素）

// 确保目录存在
function ensureMallDir() {
    if (!fs.existsSync(MALL_IMAGES_DIR)) fs.mkdirSync(MALL_IMAGES_DIR, { recursive: true });
}

function genId() {
    return crypto.randomBytes(6).toString('hex');
}

function sendJson(res, code, data) {
    res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify(data));
}

/**
 * 映射数据库行 -> 前端商品对象
 */
function mapProduct(row) {
    let detailImages = [];
    try { detailImages = JSON.parse(row.detail_images || '[]'); } catch {}

    const basePrice = parseFloat(row.price) || 0;
    const oldPrice = parseFloat(row.old_price) || 0;
    const discountRate = parseFloat(row.discount_rate);
    const discountStart = row.discount_start ? new Date(row.discount_start) : null;
    const discountEnd = row.discount_end ? new Date(row.discount_end) : null;
    const now = new Date();
    const discountActive = !!(
        discountRate > 0 && discountRate < 1 &&
        discountStart && discountEnd &&
        now >= discountStart && now <= discountEnd
    );
    const finalPrice = discountActive
        ? Math.round(basePrice * discountRate * 100) / 100
        : basePrice;

    return {
        id:               row.id,
        merchantId:       row.merchant_id || null,
        name:            row.name || '',
        desc:            row.desc || '',
        detail:          row.detail || '',
        price:           finalPrice,
        oldPrice:        discountActive ? basePrice : (oldPrice || 0),
        basePrice,
        discountRate:    discountRate > 0 && discountRate < 1 ? discountRate : null,
        discountStart:   discountStart ? discountStart.toISOString() : null,
        discountEnd:     discountEnd ? discountEnd.toISOString() : null,
        discountActive,
        thumb:           row.thumb || '',
        preview:         row.preview || '',
        detailImages:    detailImages,
        category:        row.category || 'toy',
        slot:            row.slot || '',
        tag:             row.tag || '',
        hot:             parseInt(row.hot) || 0,
        stock:           parseInt(row.stock) || 0,
        salesCount:      parseInt(row.sales_count) || 0,
        views:           parseInt(row.views) || 0,
        releaseDate:     row.release_date || null,
        merchantName:    row.merchant_name || '平台自营',
        merchantLevel:   parseInt(row.merchant_level) || 1,
        merchantVerified: !!row.merchant_verified,
        enabled:         !!row.enabled,
        createdAt:       row.created_at ? row.created_at.toISOString() : new Date().toISOString()
    };
}

/* ============================================================
   路由处理器
============================================================ */

/**
 * GET /api/products
 * 获取商品列表（支持筛选、排序、分页）
 * query: category, tag, keyword, sort, page, limit
 */
async function handleGetProducts(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const category  = parsedUrl.query.category  || '';
    const tag       = parsedUrl.query.tag       || '';
    const keyword   = parsedUrl.query.keyword   || '';
    const sort      = parsedUrl.query.sort      || 'default';
    const page      = Math.max(1, parseInt(parsedUrl.query.page) || 1);
    const limit     = Math.min(100, Math.max(1, parseInt(parsedUrl.query.limit) || 100));
    const offset    = (page - 1) * limit;

    try {
        let sql      = 'SELECT * FROM products WHERE enabled = 1';
        let countSql = 'SELECT COUNT(*) AS total FROM products WHERE enabled = 1';
        const params = [];
        const countParams = [];

        if (category && category !== 'all') {
            sql += ' AND category = ?';
            countSql += ' AND category = ?';
            params.push(category); countParams.push(category);
        }
        if (tag) {
            sql += ' AND tag = ?';
            countSql += ' AND tag = ?';
            params.push(tag); countParams.push(tag);
        }
        if (keyword) {
            sql += ' AND (name LIKE ? OR `desc` LIKE ?)';
            countSql += ' AND (name LIKE ? OR `desc` LIKE ?)';
            const kw = `%${keyword}%`;
            params.push(kw, kw); countParams.push(kw, kw);
        }

        // 排序
        if (sort === 'price-asc') sql += ' ORDER BY price ASC';
        else if (sort === 'price-desc') sql += ' ORDER BY price DESC';
        else if (sort === 'hot') sql += ' ORDER BY hot DESC';
        else sql += ' ORDER BY hot DESC';

        sql += ` LIMIT ${limit} OFFSET ${offset}`;

        const [rows, countRows] = await Promise.all([
            db.query(sql, params),
            db.query(countSql, countParams)
        ]);

        const total = countRows[0]?.total || 0;
        const products = rows.map(mapProduct);

        console.log(`[Products] 获取列表: 分类=${category || '全部'} | 关键词=${keyword || '无'} | 条目=${rows.length}/${total}`);
        sendJson(res, 200, { success: true, products, total, page, limit });
    } catch (e) {
        console.error('[Products] 获取列表失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * GET /api/products/:id
 * 获取单个商品详情（同时浏览量+1）
 */
async function handleGetProduct(req, res, productId) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const rows = await db.query('SELECT * FROM products WHERE id = ?', [productId]);
        if (!rows.length) { sendJson(res, 404, { success: false, message: '商品不存在' }); return; }

        // 浏览量 +1（非阻塞）
        db.query('UPDATE products SET views = views + 1 WHERE id = ?', [productId]).catch(() => {});

        sendJson(res, 200, { success: true, product: mapProduct(rows[0]) });
    } catch (e) {
        console.error('[Products] 获取详情失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * POST /api/products
 * 新增商品（含图片上传）
 * body: { name, desc, price, oldPrice, category, slot, tag, hot, thumbBase64, previewBase64 }
 */
function handleCreateProduct(req, res, currentUsername = '') {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const {
                name, desc, price, oldPrice, category, slot, tag, hot,
                stock, merchantId, thumb, preview, thumbBase64, previewBase64,
                discountRate, discountStart, discountEnd
            } = JSON.parse(body);

            if (!name || !price || !category) {
                sendJson(res, 400, { success: false, message: '缺少必填字段（name / price / category）' });
                return;
            }

            // 商家身份校验：只能操作自己商家
            let merchantRow = null;
            if (merchantId) {
                const rows = await db.query('SELECT * FROM merchants WHERE id = ? LIMIT 1', [merchantId]);
                merchantRow = rows[0] || null;
            } else if (currentUsername) {
                const rows = await db.query('SELECT * FROM merchants WHERE username = ? LIMIT 1', [String(currentUsername).trim().toLowerCase()]);
                merchantRow = rows[0] || null;
            }

            if (!merchantRow) {
                sendJson(res, 403, { success: false, message: '请先以商家身份登录后再发布商品' });
                return;
            }

            const ownerName = String(merchantRow.username || '').trim().toLowerCase();
            if (ownerName !== String(currentUsername || '').trim().toLowerCase()) {
                sendJson(res, 403, { success: false, message: '只能发布自己店铺的商品' });
                return;
            }

            const dr = parseFloat(discountRate);
            const discountRateVal = (dr > 0 && dr < 1) ? dr : null;
            const discountStartVal = discountStart ? new Date(discountStart) : null;
            const discountEndVal = discountEnd ? new Date(discountEnd) : null;
            if (discountRateVal && (!discountStartVal || !discountEndVal || discountEndVal <= discountStartVal)) {
                sendJson(res, 400, { success: false, message: '折扣时间设置无效：结束时间必须晚于开始时间' });
                return;
            }

            ensureMallDir();
            const id = genId();
            // 保存缩略图
            let thumbPath = (typeof thumb === 'string' ? thumb.trim() : '') || '';
            let previewPath = (typeof preview === 'string' ? preview.trim() : '') || '';
            if (thumbBase64) {
                const match = thumbBase64.match(/^data:image\/(\w+);base64,(.+)$/);
                if (match) {
                    const buf      = Buffer.from(match[2], 'base64');
                    const filename = `${id}-thumb.${match[1]}`;
                    const filepath = path.join(MALL_IMAGES_DIR, filename);
                    fs.writeFileSync(filepath, buf);
                    thumbPath = `mallimages/${filename}`;
                }
            }
            if (previewBase64) {
                const match = previewBase64.match(/^data:image\/(\w+);base64,(.+)$/);
                if (match) {
                    const buf      = Buffer.from(match[2], 'base64');
                    const filename = `${id}-preview.${match[1]}`;
                    const filepath = path.join(MALL_IMAGES_DIR, filename);
                    fs.writeFileSync(filepath, buf);
                    previewPath = `mallimages/${filename}`;
                }
            }

            await db.query(
                'INSERT INTO products (id, merchant_id, name, `desc`, price, old_price, thumb, preview, category, slot, tag, hot, stock, merchant_name, merchant_level, merchant_verified, discount_rate, discount_start, discount_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    id,
                    merchantRow.id,
                    name.trim(),
                    desc || '',
                    parseFloat(price) || 0,
                    parseFloat(oldPrice) || 0,
                    thumbPath,
                    previewPath,
                    category,
                    slot || '',
                    tag || '',
                    parseInt(hot) || 0,
                    parseInt(stock) || 999,
                    merchantRow.shop_name || '平台自营',
                    parseInt(merchantRow.level) || 1,
                    merchantRow.verified ? 1 : 0,
                    discountRateVal,
                    discountStartVal,
                    discountEndVal
                ]
            );

            const row = (await db.query('SELECT * FROM products WHERE id = ?', [id]))[0];
            console.log(`[Products] 新增商品: ${name} | ID: ${id}`);
            sendJson(res, 200, { success: true, product: mapProduct(row) });
        } catch (e) {
            console.error('[Products] 新增失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * PUT /api/products/:id
 * 更新商品信息（含图片替换）
 */
function handleUpdateProduct(req, res, productId, currentUsername = '') {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'PUT') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const existing = await db.query('SELECT * FROM products WHERE id = ?', [productId]);
            if (!existing.length) { sendJson(res, 404, { success: false, message: '商品不存在' }); return; }

            if (existing[0].merchant_id) {
                const merchantRows = await db.query('SELECT username FROM merchants WHERE id = ? LIMIT 1', [existing[0].merchant_id]);
                const ownerName = String(merchantRows[0]?.username || '').trim().toLowerCase();
                if (ownerName && ownerName !== String(currentUsername || '').trim().toLowerCase()) {
                    sendJson(res, 403, { success: false, message: '只能修改自己店铺的商品' });
                    return;
                }
            }

            const {
                name, desc, price, oldPrice, category, slot, tag, hot, stock, enabled,
                thumb, preview, thumbBase64, previewBase64, discountRate, discountStart, discountEnd
            } = JSON.parse(body);

            let thumbPath = existing[0].thumb;
            let previewPath = existing[0].preview;

            if (typeof thumb === 'string' && thumb.trim()) thumbPath = thumb.trim();
            if (typeof preview === 'string') previewPath = preview.trim();

            ensureMallDir();

            if (thumbBase64 && thumbBase64.startsWith('data:')) {
                const match = thumbBase64.match(/^data:image\/(\w+);base64,(.+)$/);
                if (match) {
                    // 删除旧图
                    const oldFile = path.join(__dirname, '..', existing[0].thumb);
                    if (existing[0].thumb && fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
                    const buf      = Buffer.from(match[2], 'base64');
                    const filename = `${productId}-thumb.${match[1]}`;
                    fs.writeFileSync(path.join(MALL_IMAGES_DIR, filename), buf);
                    thumbPath = `mallimages/${filename}`;
                }
            }
            if (previewBase64 && previewBase64.startsWith('data:')) {
                const match = previewBase64.match(/^data:image\/(\w+);base64,(.+)$/);
                if (match) {
                    const oldFile = path.join(__dirname, '..', existing[0].preview);
                    if (existing[0].preview && fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
                    const buf      = Buffer.from(match[2], 'base64');
                    const filename = `${productId}-preview.${match[1]}`;
                    fs.writeFileSync(path.join(MALL_IMAGES_DIR, filename), buf);
                    previewPath = `mallimages/${filename}`;
                }
            }

            const dr = parseFloat(discountRate);
            const discountRateVal = (dr > 0 && dr < 1) ? dr : null;
            const discountStartVal = discountStart ? new Date(discountStart) : null;
            const discountEndVal = discountEnd ? new Date(discountEnd) : null;
            if (discountRateVal && (!discountStartVal || !discountEndVal || discountEndVal <= discountStartVal)) {
                sendJson(res, 400, { success: false, message: '折扣时间设置无效：结束时间必须晚于开始时间' });
                return;
            }

            await db.query(
                'UPDATE products SET name=?, `desc`=?, price=?, old_price=?, thumb=?, preview=?, category=?, slot=?, tag=?, hot=?, stock=?, enabled=?, discount_rate=?, discount_start=?, discount_end=? WHERE id=?',
                [
                    name         ?? existing[0].name,
                    desc         ?? existing[0].desc,
                    parseFloat(price) || existing[0].price,
                    parseFloat(oldPrice) || existing[0].old_price,
                    thumbPath, previewPath,
                    category     ?? existing[0].category,
                    slot         ?? existing[0].slot,
                    tag          ?? existing[0].tag,
                    parseInt(hot)    || existing[0].hot,
                    parseInt(stock)  || existing[0].stock,
                    enabled !== undefined ? (enabled ? 1 : 0) : existing[0].enabled,
                    discountRateVal !== null ? discountRateVal : existing[0].discount_rate,
                    discountStartVal || existing[0].discount_start,
                    discountEndVal || existing[0].discount_end,
                    productId
                ]
            );

            const updated = (await db.query('SELECT * FROM products WHERE id = ?', [productId]))[0];
            console.log(`[Products] 更新商品: ${productId} | ${updated.name}`);
            sendJson(res, 200, { success: true, product: mapProduct(updated) });
        } catch (e) {
            console.error('[Products] 更新失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}

/**
 * DELETE /api/products/:id
 * 删除商品（同时删除图片文件）
 */
async function handleDeleteProduct(req, res, productId, currentUsername = '') {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'DELETE') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const rows = await db.query('SELECT * FROM products WHERE id = ?', [productId]);
        if (!rows.length) { sendJson(res, 404, { success: false, message: '商品不存在' }); return; }

        if (rows[0].merchant_id) {
            const merchantRows = await db.query('SELECT username FROM merchants WHERE id = ? LIMIT 1', [rows[0].merchant_id]);
            const ownerName = String(merchantRows[0]?.username || '').trim().toLowerCase();
            if (ownerName && ownerName !== String(currentUsername || '').trim().toLowerCase()) {
                sendJson(res, 403, { success: false, message: '只能删除自己店铺的商品' });
                return;
            }
        }

        // 删除图片文件
        [rows[0].thumb, rows[0].preview].forEach(f => {
            if (f) {
                const file = path.join(__dirname, '..', f);
                if (fs.existsSync(file)) fs.unlinkSync(file);
            }
        });

        await db.query('DELETE FROM products WHERE id = ?', [productId]);
        console.log(`[Products] 删除商品: ${productId} | ${rows[0].name}`);
        sendJson(res, 200, { success: true });
    } catch (e) {
        console.error('[Products] 删除失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * GET /api/products/categories/list
 * 获取所有分类及其商品数量
 */
async function handleGetCategories(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const rows = await db.query(
            'SELECT category, COUNT(*) AS count FROM products WHERE enabled=1 GROUP BY category ORDER BY count DESC'
        );
        sendJson(res, 200, { success: true, categories: rows });
    } catch (e) {
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * GET /api/merchant/products?username=xxx
 * 获取商家自己的全部商品（含下架）
 */
async function handleGetMerchantProducts(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const username = String(parsedUrl.query.username || '').trim().toLowerCase();
    if (!username) {
        sendJson(res, 400, { success: false, message: '缺少 username' });
        return;
    }

    try {
        const merchants = await db.query('SELECT * FROM merchants WHERE username = ? LIMIT 1', [username]);
        if (!merchants.length) {
            sendJson(res, 404, { success: false, message: '未找到对应商家，请先申请入驻' });
            return;
        }
        const merchant = merchants[0];
        const rows = await db.query('SELECT * FROM products WHERE merchant_id = ? ORDER BY created_at DESC', [merchant.id]);
        sendJson(res, 200, {
            success: true,
            merchant: mapMerchant(merchant),
            products: rows.map(mapProduct)
        });
    } catch (e) {
        sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
    }
}

module.exports = {
    handleGetProducts,
    handleGetProduct,
    handleCreateProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleGetCategories,
    handleGetMerchantProducts,
    handleGetMerchants,
    handleGetMerchantById,
    handleApplyMerchant
};

/* ============================================================
   商家管理 API（商户入驻）
============================================================ */

/**
 * 映射商家行 -> 前端商家对象
 */
function mapMerchant(row) {
    return {
        id:              row.id,
        username:        row.username,
        shopName:       row.shop_name || '',
        shopAvatar:     row.shop_avatar || '',
        shopBanner:     row.shop_banner || '',
        shopDesc:       row.shop_desc || '',
        level:          parseInt(row.level) || 1,
        creditScore:    parseFloat(row.credit_score) || 5.0,
        totalSales:     parseInt(row.total_sales) || 0,
        contactPhone:   row.contact_phone || '',
        contactQq:      row.contact_qq || '',
        verified:       !!row.verified,
        status:         !!row.status,
        createdAt:      row.created_at ? row.created_at.toISOString() : new Date().toISOString()
    };
}

/**
 * GET /api/merchants
 * 获取商家列表（支持分页和关键词）
 */
async function handleGetMerchants(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    const parsedUrl = require('url').parse(req.url, true);
    const keyword  = parsedUrl.query.keyword || '';
    const page     = Math.max(1, parseInt(parsedUrl.query.page) || 1);
    const limit    = Math.min(50, Math.max(1, parseInt(parsedUrl.query.limit) || 20));
    const offset   = (page - 1) * limit;

    try {
        let sql      = 'SELECT * FROM merchants WHERE status = 1';
        let countSql = 'SELECT COUNT(*) AS total FROM merchants WHERE status = 1';
        const params = [];
        const countParams = [];

        if (keyword) {
            sql += ' AND shop_name LIKE ?';
            countSql += ' AND shop_name LIKE ?';
            const kw = `%${keyword}%`;
            params.push(kw); countParams.push(kw);
        }
        sql += ' ORDER BY level DESC, total_sales DESC LIMIT ? OFFSET ?';

        const [rows, countRows] = await Promise.all([
            db.query(sql, [...params, limit, offset]),
            db.query(countSql, countParams)
        ]);

        const total = countRows[0]?.total || 0;
        sendJson(res, 200, {
            success: true,
            merchants: rows.map(mapMerchant),
            total, page, limit
        });
    } catch (e) {
        console.error('[Merchants] 获取列表失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * GET /api/merchants/:id
 * 获取单个商家详情
 */
async function handleGetMerchantById(req, res, merchantId) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'GET') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    try {
        const rows = await db.query('SELECT * FROM merchants WHERE id = ? AND status = 1', [merchantId]);
        if (!rows.length) { sendJson(res, 404, { success: false, message: '商家不存在' }); return; }

        // 获取该商家所有商品
        const products = await db.query(
            'SELECT * FROM products WHERE merchant_id = ? AND enabled = 1 ORDER BY hot DESC',
            [merchantId]
        );
        sendJson(res, 200, {
            success: true,
            merchant: mapMerchant(rows[0]),
            products: products.map(mapProduct)
        });
    } catch (e) {
        console.error('[Merchants] 获取详情失败:', e.message);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

/**
 * POST /api/merchants/apply
 * 商家入驻申请（待后台审核后自动生效，生产环境建议加审核流程）
 * body: { username, shopName, shopDesc, contactPhone, contactQq }
 */
async function handleApplyMerchant(req, res) {
    if (req.method === 'OPTIONS') { res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(); return; }
    if (req.method !== 'POST') { sendJson(res, 405, { success: false, message: '方法不允许' }); return; }

    let body = '';
    req.on('data', c => body += c.toString());
    req.on('end', async () => {
        try {
            const { username, shopName, shopDesc, contactPhone, contactQq } = JSON.parse(body);
            if (!username || !shopName) {
                sendJson(res, 400, { success: false, message: '缺少必填字段（username / shopName）' });
                return;
            }

            // 检查是否已有商家账号
            const existing = await db.query('SELECT id FROM merchants WHERE username = ?', [username.trim().toLowerCase()]);
            if (existing.length) {
                sendJson(res, 409, { success: false, message: '该用户已是商家，请勿重复申请' });
                return;
            }

            const id = 'merch_' + genId();
            await db.query(
                'INSERT INTO merchants (id, username, shop_name, shop_desc, contact_phone, contact_qq, level, credit_score, total_sales, verified, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [id, username.trim().toLowerCase(), shopName.trim(), shopDesc || '', contactPhone || '', contactQq || '', 1, 5.0, 0, 0, 1]
            );

            const row = (await db.query('SELECT * FROM merchants WHERE id = ?', [id]))[0];
            console.log(`[Merchants] 新商家入驻: ${shopName} | 用户: ${username}`);
            sendJson(res, 200, { success: true, merchant: mapMerchant(row) });
        } catch (e) {
            console.error('[Merchants] 入驻申请失败:', e.message);
            sendJson(res, 500, { success: false, message: '服务器错误: ' + e.message });
        }
    });
}
