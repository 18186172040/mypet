/**
 * 订单数据管理模块
 * 基于 MySQL 数据库存储订单数据
 */

const db = require('./db');

// 创建订单
async function createOrder(orderData) {
    const { username, phone, items, subtotal, discount, total } = orderData;
    const orderId = 'PD' + Date.now();
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        // 插入订单主表
        await conn.execute(
            'INSERT INTO orders (id, username, phone, subtotal, discount, total, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [orderId, username, phone || '', subtotal, discount, total, 'pending']
        );

        // 插入订单明细
        for (const item of items) {
            await conn.execute(
                'INSERT INTO order_items (order_id, name, price, qty, subtotal) VALUES (?, ?, ?, ?, ?)',
                [orderId, item.name, item.price, item.qty, item.price * item.qty]
            );
        }

        await conn.commit();
        return { success: true, orderId };
    } catch (err) {
        await conn.rollback();
        console.error('[Order] 创建订单失败:', err);
        throw err;
    } finally {
        conn.release();
    }
}

// 根据用户名获取订单列表
async function getOrdersByUsername(username) {
    const orders = await db.query(
        `SELECT o.*, u.id as user_id FROM orders o
         LEFT JOIN users u ON o.username = u.username
         WHERE o.username = ?
         ORDER BY o.created_at DESC`,
        [username]
    );

    const result = [];
    for (const o of orders) {
        const items = await db.query(
            'SELECT name, price, qty, subtotal FROM order_items WHERE order_id = ?',
            [o.id]
        );
        result.push({
            orderId: o.id,
            userId: o.user_id || null,
            username: o.username,
            phone: o.phone || '',
            status: o.status || 'pending',
            time: o.created_at ? o.created_at.toLocaleString('zh-CN') : '',
            total: parseFloat(o.total),
            items: items.map(i => ({
                name: i.name,
                price: parseFloat(i.price),
                qty: i.qty
            }))
        });
    }
    return result;
}

// 获取所有订单（文本格式，用于管理后台）
async function getAllOrdersText() {
    const orders = await db.query(
        'SELECT o.*, u.id as user_id FROM orders o LEFT JOIN users u ON o.username = u.username ORDER BY o.created_at DESC'
    );

    const lines = [
        '================================================================================',
        '              空间识宠 · 数字试衣 商城订单记录',
        '================================================================================',
        `初始化时间: ${new Date().toLocaleString('zh-CN')}`,
        '================================================================================',
        ''
    ];

    for (const o of orders) {
        const items = await db.query(
            'SELECT name, price, qty, subtotal FROM order_items WHERE order_id = ?',
            [o.id]
        );
        const itemsStr = items.map(i =>
            `    - ${i.name}  |  单价: ¥${parseFloat(i.price).toFixed(2)}  |  数量: ${i.qty}  |  小计: ¥${parseFloat(i.subtotal).toFixed(2)}`
        ).join('\n');
        lines.push(`--------------------------------------------------------------------------------`);
        lines.push(`  订单号: ${o.id}`);
        lines.push(`  用户名: ${o.username}`);
        lines.push(`  手机号: ${o.phone || ''}`);
        lines.push(`  时  间: ${o.created_at ? o.created_at.toLocaleString('zh-CN') : ''}`);
        lines.push(`  商品明细:`);
        lines.push(itemsStr);
        lines.push(`  商品小计: ¥${parseFloat(o.subtotal).toFixed(2)}`);
        lines.push(`  优惠折扣: -¥${parseFloat(o.discount).toFixed(2)}`);
        lines.push(`  实付金额: ¥${parseFloat(o.total).toFixed(2)}`);
        lines.push(`--------------------------------------------------------------------------------`);
        lines.push('');
    }
    return lines.join('\n');
}

// 获取商家订单（通过商家商品名匹配订单项）
async function getOrdersByMerchantUsername(username) {
    const merchantRows = await db.query(
        'SELECT id, shop_name FROM merchants WHERE username = ? LIMIT 1',
        [String(username || '').trim().toLowerCase()]
    );
    if (!merchantRows.length) {
        return { merchant: null, orders: [] };
    }

    const merchant = merchantRows[0];
    const productRows = await db.query(
        'SELECT id, name FROM products WHERE merchant_id = ?',
        [merchant.id]
    );

    const nameSet = new Set(productRows.map(p => String(p.name || '').trim()).filter(Boolean));
    if (!nameSet.size) {
        return {
            merchant: { id: merchant.id, shopName: merchant.shop_name || '' },
            orders: []
        };
    }

    const orders = await db.query('SELECT * FROM orders ORDER BY created_at DESC');
    const result = [];

    for (const o of orders) {
        const items = await db.query(
            'SELECT name, price, qty, subtotal FROM order_items WHERE order_id = ?',
            [o.id]
        );

        const merchantItems = items.filter(i => nameSet.has(String(i.name || '').trim()));
        if (!merchantItems.length) continue;

        const merchantSubtotal = merchantItems.reduce((sum, i) => sum + parseFloat(i.subtotal || 0), 0);
        const total = parseFloat(o.total || 0);
        const orderSubtotal = parseFloat(o.subtotal || 0);
        const discountRatio = orderSubtotal > 0 ? Math.max(0, Math.min(1, total / orderSubtotal)) : 1;
        const merchantTotal = Math.round(merchantSubtotal * discountRatio * 100) / 100;

        result.push({
            orderId: o.id,
            status: o.status || 'pending',
            username: o.username,
            phone: o.phone || '',
            createdAt: o.created_at ? o.created_at.toISOString() : null,
            shippedAt: o.shipping_time ? o.shipping_time.toISOString() : null,
            completedAt: o.completed_time ? o.completed_time.toISOString() : null,
            refundAt: o.refund_time ? o.refund_time.toISOString() : null,
            itemsSummary: merchantItems.map(i => `${i.name} x${i.qty}`).join('，'),
            itemCount: merchantItems.reduce((sum, i) => sum + Number(i.qty || 0), 0),
            merchantSubtotal,
            merchantTotal,
            discountAllocated: Math.max(0, merchantSubtotal - merchantTotal)
        });
    }

    return {
        merchant: { id: merchant.id, shopName: merchant.shop_name || '' },
        orders: result
    };
}

// 获取订单详情（包含明细）
async function getOrderDetail(orderId) {
    const orders = await db.query(
        `SELECT o.*, u.id as user_id FROM orders o
         LEFT JOIN users u ON o.username = u.username
         WHERE o.id = ?`,
        [orderId]
    );

    if (!orders.length) return null;

    const o = orders[0];
    const items = await db.query(
        'SELECT name, price, qty, subtotal FROM order_items WHERE order_id = ?',
        [orderId]
    );

    return {
        orderId: o.id,
        userId: o.user_id || null,
        username: o.username,
        phone: o.phone || '',
        status: o.status || 'pending',
        subtotal: parseFloat(o.subtotal),
        discount: parseFloat(o.discount),
        total: parseFloat(o.total),
        shippingTime: o.shipping_time ? o.shipping_time.toISOString() : null,
        completedTime: o.completed_time ? o.completed_time.toISOString() : null,
        refundTime: o.refund_time ? o.refund_time.toISOString() : null,
        time: o.created_at ? o.created_at.toLocaleString('zh-CN') : '',
        createdAt: o.created_at ? o.created_at.toISOString() : null,
        items: items.map(i => ({
            name: i.name,
            price: parseFloat(i.price),
            qty: i.qty,
            subtotal: parseFloat(i.subtotal)
        }))
    };
}

// 更新订单状态
async function updateOrderStatus(orderId, newStatus) {
    const now = new Date();
    let updateField = '';
    const statusTimes = {
        'shipped': 'shipping_time',
        'completed': 'completed_time',
        'refund': 'refund_time'
    };

    if (statusTimes[newStatus]) {
        updateField = `, ${statusTimes[newStatus]} = NOW()`;
    }

    const [result] = await db.getPool().query(
        `UPDATE orders SET status = ?${updateField} WHERE id = ?`,
        [newStatus, orderId]
    );

    return { success: result.affectedRows > 0 };
}

// 获取订单统计数据（用于可视化）
async function getOrderStats() {
    const stats = {};

    // 状态分布统计
    const statusCounts = await db.query(
        `SELECT status, COUNT(*) as count, SUM(total) as total_amount
         FROM orders
         GROUP BY status`
    );
    stats.statusDistribution = statusCounts;

    // 每日订单统计（最近30天）
    const dailyOrders = await db.query(
        `SELECT DATE(created_at) as date, COUNT(*) as order_count,
                SUM(total) as daily_amount
         FROM orders
         WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         GROUP BY DATE(created_at)
         ORDER BY date ASC`
    );
    stats.dailyOrders = dailyOrders;

    // 分类销量统计
    const categoryStats = await db.query(
        `SELECT oi.name, SUM(oi.qty) as total_qty, SUM(oi.subtotal) as total_amount
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         GROUP BY oi.name
         ORDER BY total_amount DESC
         LIMIT 10`
    );
    stats.categorySales = categoryStats;

    // 月度营收统计
    const monthlyRevenue = await db.query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') as month,
                SUM(total) as revenue, COUNT(*) as order_count
         FROM orders
         GROUP BY DATE_FORMAT(created_at, '%Y-%m')
         ORDER BY month ASC
         LIMIT 12`
    );
    stats.monthlyRevenue = monthlyRevenue;

    return stats;
}

// 商家更新订单状态（只能操作属于自己的订单）
async function updateOrderStatusByMerchant(orderId, merchantUsername, newStatus) {
    // 验证商家身份
    const merchantRows = await db.query(
        'SELECT id, shop_name FROM merchants WHERE username = ? LIMIT 1',
        [String(merchantUsername || '').trim().toLowerCase()]
    );
    if (!merchantRows.length) {
        return { success: false, message: '未找到商家信息，请先申请入驻' };
    }

    const merchant = merchantRows[0];

    // 获取该商家的商品名称集合
    const productRows = await db.query(
        'SELECT id, name FROM products WHERE merchant_id = ?',
        [merchant.id]
    );
    const nameSet = new Set(productRows.map(p => String(p.name || '').trim()).filter(Boolean));

    if (!nameSet.size) {
        return { success: false, message: '该商家暂无商品，无法操作订单' };
    }

    // 验证订单中是否包含该商家的商品
    const orderItems = await db.query(
        'SELECT name FROM order_items WHERE order_id = ?',
        [orderId]
    );
    const hasMerchantItems = orderItems.some(i => nameSet.has(String(i.name || '').trim()));
    if (!hasMerchantItems) {
        return { success: false, message: '该订单不包含您的商品，无权操作' };
    }

    // 检查订单是否存在
    const orderRows = await db.query('SELECT status FROM orders WHERE id = ?', [orderId]);
    if (!orderRows || !orderRows.length) {
        return { success: false, message: '订单不存在' };
    }

    const currentStatus = orderRows[0].status || 'pending';

    // 状态流转规则限制
    if (currentStatus === 'refund' || currentStatus === 'completed') {
        return { success: false, message: '该订单已' + (currentStatus === 'refund' ? '退款' : '完成') + '，无法再操作' };
    }

    // 待发货只能变为已发货或退款
    if (currentStatus === 'paid') {
        if (newStatus !== 'shipped' && newStatus !== 'refund') {
            return { success: false, message: '待发货订单只能发货或退款' };
        }
    }

    // 已发货只能变为已完成或退款
    if (currentStatus === 'shipped') {
        if (newStatus !== 'completed' && newStatus !== 'refund') {
            return { success: false, message: '已发货订单只能完成或退款' };
        }
    }

    // 执行状态更新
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
        return { success: false, message: '订单不存在' };
    }

    console.log(`[Merchant] 商家 ${merchantUsername} 将订单 ${orderId} 状态更新为 ${newStatus}`);
    return { success: true };
}

module.exports = {
    createOrder,
    getOrdersByUsername,
    getAllOrdersText,
    getOrdersByMerchantUsername,
    getOrderDetail,
    updateOrderStatus,
    updateOrderStatusByMerchant
};
