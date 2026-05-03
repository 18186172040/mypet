/**
 * 用户数据管理模块
 * 基于 MySQL 数据库存储用户数据
 */

const db = require('./db');
const crypto = require('crypto');

// 密码加密
function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

// 验证密码
function verifyPassword(password, hashedPassword) {
    return hashPassword(password) === hashedPassword;
}

// 查询所有用户
async function getAllUsers() {
    const rows = await db.query(
        'SELECT id, username, email, password, phone, petname, avatar, role, status, created_at, last_login FROM users ORDER BY created_at DESC'
    );
    return rows.map(r => ({
        id: r.id,
        username: r.username,
        email: r.email,
        password: r.password,
        phone: r.phone || '',
        petname: r.petname || '',
        avatar: r.avatar || '',
        role: r.role || 'user',
        status: r.status !== 0,
        createdAt: r.created_at ? r.created_at.toISOString() : null,
        lastLogin: r.last_login ? r.last_login.toISOString() : null
    }));
}

// 保存所有用户（批量更新，用于密码修改等场景）
async function saveUsers(users) {
    // 单条更新入口，用 updateUserById 更高效；此方法保留给兼容性
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        for (const u of users) {
            await conn.execute(
                'UPDATE users SET email=?, phone=?, petname=?, avatar=?, last_login=? WHERE id=?',
                [u.email, u.phone || '', u.petname || '', u.avatar || '',
                 u.lastLogin ? new Date(u.lastLogin) : null, u.id]
            );
        }
        await conn.commit();
        return true;
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

// 根据用户名查找用户
async function findUserByUsername(username) {
    const rows = await db.query(
        'SELECT id, username, email, password, phone, petname, avatar, role, status, created_at, last_login FROM users WHERE username = ?',
        [username]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
        id: r.id,
        username: r.username,
        email: r.email,
        password: r.password,
        phone: r.phone || '',
        petname: r.petname || '',
        avatar: r.avatar || '',
        role: r.role || 'user',
        status: r.status !== 0,
        createdAt: r.created_at ? r.created_at.toISOString() : null,
        lastLogin: r.last_login ? r.last_login.toISOString() : null
    };
}

// 搜索用户（用于@提及功能）
async function searchUsers(keyword, limit = 10) {
    const rows = await db.query(
        'SELECT id, username, petname, avatar FROM users WHERE username LIKE ? AND status = 1 ORDER BY last_login DESC LIMIT ?',
        [`%${keyword}%`, limit]
    );
    return rows.map(r => ({
        id: r.id,
        username: r.username,
        petname: r.petname || '',
        avatar: r.avatar || ''
    }));
}

// 根据用户ID查找用户
async function findUserById(userId) {
    const rows = await db.query(
        'SELECT id, username, email, password, phone, petname, avatar, role, status, created_at, last_login FROM users WHERE id = ?',
        [userId]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
        id: r.id,
        username: r.username,
        email: r.email,
        password: r.password,
        phone: r.phone || '',
        petname: r.petname || '',
        avatar: r.avatar || '',
        role: r.role || 'user',
        status: r.status !== 0,
        createdAt: r.created_at ? r.created_at.toISOString() : null,
        lastLogin: r.last_login ? r.last_login.toISOString() : null
    };
}

// 根据邮箱查找用户
async function findUserByEmail(email) {
    const rows = await db.query(
        'SELECT id, username, email, password, phone, petname, avatar, role, status, created_at, last_login FROM users WHERE email = ?',
        [email]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
        id: r.id,
        username: r.username,
        email: r.email,
        password: r.password,
        phone: r.phone || '',
        petname: r.petname || '',
        avatar: r.avatar || '',
        role: r.role || 'user',
        status: r.status !== 0,
        createdAt: r.created_at ? r.created_at.toISOString() : null,
        lastLogin: r.last_login ? r.last_login.toISOString() : null
    };
}

// 创建新用户
async function createUser(userData) {
    // 检查用户名是否已存在
    const existingUser = await findUserByUsername(userData.username);
    if (existingUser) {
        return { success: false, message: '用户名已存在' };
    }

    // 检查邮箱是否已存在
    const existingEmail = await findUserByEmail(userData.email);
    if (existingEmail) {
        return { success: false, message: '邮箱已被注册' };
    }

    const id = Date.now().toString();
    await db.query(
        'INSERT INTO users (id, username, email, password, phone, petname) VALUES (?, ?, ?, ?, ?, ?)',
        [id, userData.username, userData.email, hashPassword(userData.password),
         userData.phone || '', userData.petname || '']
    );

    const newUser = {
        id,
        username: userData.username,
        email: userData.email,
        password: hashPassword(userData.password),
        phone: userData.phone || '',
        petname: userData.petname || '',
        avatar: '',
        createdAt: new Date().toISOString(),
        lastLogin: null
    };
    const { password: _, ...userWithoutPassword } = newUser;
    return { success: true, message: '注册成功', user: userWithoutPassword };
}

// 用户登录验证
async function loginUser(loginData) {
    const user = await findUserByUsername(loginData.username);

    if (!user) {
        return { success: false, message: '用户名或密码错误' };
    }

    if (!verifyPassword(loginData.password, user.password)) {
        return { success: false, message: '用户名或密码错误' };
    }

    // 检查用户是否被封禁
    if (user.status === false || user.status === 0) {
        return { success: false, message: '该账号已被封禁，请联系管理员' };
    }

    // 更新最后登录时间
    await db.query(
        'UPDATE users SET last_login = NOW() WHERE id = ?',
        [user.id]
    );
    user.lastLogin = new Date().toISOString();

    const { password, ...userWithoutPassword } = user;
    return { success: true, message: '登录成功', user: userWithoutPassword };
}

// 生成 Token（简单实现）
function generateToken(user) {
    const tokenData = {
        userId: user.id,
        username: user.username,
        role: user.role || 'user',
        exp: Date.now() + 24 * 60 * 60 * 1000
    };
    return Buffer.from(JSON.stringify(tokenData)).toString('base64');
}

// 验证 Token
function verifyToken(token) {
    try {
        const tokenData = JSON.parse(Buffer.from(token, 'base64').toString());
        if (tokenData.exp < Date.now()) {
            return { valid: false, message: 'Token已过期' };
        }
        // 检查用户是否被封禁
        const user = db.querySync ? null : null; // 避免同步调用，这里通过后续中间件检查
        return { valid: true, userId: tokenData.userId, username: tokenData.username, role: tokenData.role };
    } catch (error) {
        return { valid: false, message: '无效的Token' };
    }
}

// 异步验证 Token（同时检查用户封禁状态）
async function verifyTokenAsync(token) {
    try {
        const tokenData = JSON.parse(Buffer.from(token, 'base64').toString());
        if (tokenData.exp < Date.now()) {
            return { valid: false, message: 'Token已过期' };
        }
        // 检查用户是否被封禁
        const rows = await db.query('SELECT status FROM users WHERE id = ?', [tokenData.userId]);
        if (rows.length && rows[0].status === 0) {
            return { valid: false, message: '该账号已被封禁，请联系管理员' };
        }
        return { valid: true, userId: tokenData.userId, username: tokenData.username, role: tokenData.role };
    } catch (error) {
        return { valid: false, message: '无效的Token' };
    }
}

// 更新用户信息（按ID）
async function updateUserById(userId, fields) {
    const allowed = ['email', 'phone', 'petname', 'avatar'];
    const updates = [];
    const values = [];
    for (const key of allowed) {
        if (fields[key] !== undefined) {
            updates.push(`${key} = ?`);
            values.push(fields[key]);
        }
    }
    if (!updates.length) return false;
    values.push(userId);
    await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
    return true;
}

// 重置密码（忘记密码）
async function resetPasswordByThreeFactors(username, email, phone, newPassword) {
    const rows = await db.query(
        'SELECT id FROM users WHERE username = ? AND email = ? AND phone = ?',
        [username.trim(), email.trim().toLowerCase(), phone.trim()]
    );
    if (!rows.length) return false;
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashPassword(newPassword), rows[0].id]);
    return true;
}

module.exports = {
    getAllUsers,
    findUserByUsername,
    findUserById,
    findUserByEmail,
    createUser,
    loginUser,
    generateToken,
    verifyToken,
    verifyTokenAsync,
    hashPassword,
    verifyPassword,
    saveUsers,
    updateUserById,
    resetPasswordByThreeFactors,
    searchUsers
};
