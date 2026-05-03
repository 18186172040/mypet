/**
 * 注册 API 处理模块（异步版本）
 */

const userManager = require('./userManager');

async function handleRegister(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
        try {
            const { username, email, password, phone, petname } = JSON.parse(body);

            if (!username || !email || !password) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请填写所有必填字段' })); return;
            }
            if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请输入有效的手机号码' })); return;
            }
            if (username.length < 3 || username.length > 20) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '用户名长度应为3-20个字符' })); return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '请输入有效的邮箱地址' })); return;
            }
            if (password.length < 6) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '密码长度至少为6个字符' })); return;
            }

            const result = await userManager.createUser({ username, email, password, phone: phone || '', petname: petname || '' });

            if (result.success) {
                const token = userManager.generateToken(result.user);
                res.writeHead(201); res.end(JSON.stringify({ success: true, message: '注册成功', token, user: result.user }));
            } else {
                res.writeHead(409); res.end(JSON.stringify({ success: false, message: result.message }));
            }
        } catch (error) {
            console.error('[Register] 注册处理错误:', error);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器内部错误' }));
        }
    });
}

module.exports = { handleRegister };