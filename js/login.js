/**
 * 登录 API 处理模块（异步版本）
 */

const userManager = require('./userManager');

function handleLogin(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }

    let body = '';
    req.on('data', chunk => {
        body += chunk.toString();
        // 限制请求体大小，避免异常大包占用内存
        if (body.length > 1e6) {
            res.writeHead(413);
            res.end(JSON.stringify({ success: false, message: '请求体过大' }));
            req.destroy();
        }
    });

    req.on('end', async () => {
        try {
            if (!body || !body.trim()) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, message: '请求体不能为空' }));
                return;
            }

            let parsed;
            try {
                parsed = JSON.parse(body);
            } catch (e) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, message: '请求数据格式错误' }));
                return;
            }

            const username = typeof parsed.username === 'string' ? parsed.username.trim() : '';
            const password = typeof parsed.password === 'string' ? parsed.password : '';

            if (!username || !password) {
                res.writeHead(400);
                res.end(JSON.stringify({ success: false, message: '请填写用户名和密码' }));
                return;
            }

            const result = await userManager.loginUser({ username, password });

            if (result.success) {
                const token = userManager.generateToken(result.user);
                res.writeHead(200);
                res.end(JSON.stringify({
                    success: true,
                    message: '登录成功',
                    token,
                    expiresIn: 24 * 60 * 60,
                    user: result.user
                }));
            } else {
                res.writeHead(401);
                res.end(JSON.stringify({ success: false, message: result.message || '用户名或密码错误' }));
            }
        } catch (error) {
            console.error('[Login] 登录处理错误:', error);
            res.writeHead(500);
            res.end(JSON.stringify({ success: false, message: '服务器内部错误' }));
        }
    });
}

function verifyToken(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.writeHead(401); res.end(JSON.stringify({ success: false, message: '缺少认证Token' })); return;
    }

    const token = authHeader.substring(7);
    userManager.verifyTokenAsync(token).then(result => {
        if (result.valid) {
            res.writeHead(200); res.end(JSON.stringify({ success: true, message: 'Token有效', userId: result.userId }));
        } else {
            res.writeHead(401); res.end(JSON.stringify({ success: false, message: result.message }));
        }
    }).catch(error => {
        res.writeHead(401); res.end(JSON.stringify({ success: false, message: 'Token验证失败' }));
    });
}

function handleLogout(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '请求方法不允许' })); return; }
    res.writeHead(200); res.end(JSON.stringify({ success: true, message: '登出成功' }));
}

module.exports = { handleLogin, verifyToken, handleLogout };
