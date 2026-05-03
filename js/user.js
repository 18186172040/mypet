/**
 * 用户信息 API 处理模块（异步版本）
 */

const userManager = require('./userManager');

function setHeaders(res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function handleGetUserInfo(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'GET') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.writeHead(401); res.end(JSON.stringify({ success: false, message: '缺少认证Token' })); return;
    }

    const token = authHeader.substring(7);
    const tokenResult = userManager.verifyToken(token);
    if (!tokenResult.valid) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: tokenResult.message })); return; }

    const user = await userManager.findUserById(tokenResult.userId);
    if (!user) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '用户不存在' })); return; }

    const { password, ...userWithoutPassword } = user;
    res.writeHead(200); res.end(JSON.stringify({ success: true, user: userWithoutPassword }));
}

async function handleUpdateUser(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'PUT') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '缺少认证Token' })); return; }

    const token = authHeader.substring(7);
    const tokenResult = userManager.verifyToken(token);
    if (!tokenResult.valid) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: tokenResult.message })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
        try {
            const data = JSON.parse(body);
            const allowedFields = ['petname', 'email', 'phone', 'avatar'];
            const updates = {};
            let hasUpdate = false;
            allowedFields.forEach(field => {
                if (data[field] !== undefined) { updates[field] = data[field]; hasUpdate = true; }
            });
            if (!hasUpdate) { res.writeHead(400); res.end(JSON.stringify({ success: false, message: '没有要更新的字段' })); return; }

            await userManager.updateUserById(tokenResult.userId, updates);
            const updated = await userManager.findUserById(tokenResult.userId);
            const { password, ...userWithoutPassword } = updated;
            res.writeHead(200); res.end(JSON.stringify({ success: true, message: '更新成功', user: userWithoutPassword }));
        } catch (error) {
            console.error('[User] 更新用户信息错误:', error);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器内部错误' }));
        }
    });
}

async function handleChangePassword(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不可用' })); return; }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '缺少认证Token' })); return; }

    const token = authHeader.substring(7);
    const tokenResult = userManager.verifyToken(token);
    if (!tokenResult.valid) { res.writeHead(401); res.end(JSON.stringify({ success: false, message: '登录已过期' })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
        try {
            const { oldPassword, newPassword } = JSON.parse(body);
            const user = await userManager.findUserById(tokenResult.userId);
            if (!user) { res.writeHead(404); res.end(JSON.stringify({ success: false, message: '用户不存在' })); return; }

            if (!userManager.verifyPassword(oldPassword, user.password)) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '旧密码输入错误' })); return;
            }
            await userManager.updateUserById(tokenResult.userId, { password: userManager.hashPassword(newPassword) });
            res.writeHead(200); res.end(JSON.stringify({ success: true, message: '密码修改成功' }));
        } catch (error) {
            console.error('[User] 修改密码错误:', error);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
        }
    });
}

async function handleLostPassword(req, res) {
    setHeaders(res);
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不可用' })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
        try {
            const { username, email, phone, newPassword } = JSON.parse(body);
            if (!username || !email || !phone || !newPassword) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请填写完整信息' })); return;
            }
            if (newPassword.length < 6) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '新密码至少6位' })); return;
            }

            const success = await userManager.resetPasswordByThreeFactors(username, email, phone, newPassword);
            if (success) {
                res.writeHead(200); res.end(JSON.stringify({ success: true, message: '密码重置成功，请使用新密码登录' }));
            } else {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '用户名、邮箱或手机号不匹配' }));
            }
        } catch (error) {
            console.error('[User] 忘记密码错误:', error);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
        }
    });
}

module.exports = {
    handleGetUserInfo, handleUpdateUser,
    handleChangePassword, handleLostPassword
};
