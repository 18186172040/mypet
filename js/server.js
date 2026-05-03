/**
 * PetDigital 后端服务器（MySQL 版）
 * 提供用户登录、注册、宠物管理、订单等 API 服务
 * 整合宠物大富翁游戏服务
 *
 * 重构版本：统一管理所有服务（MySQL + Redis + Socket.io）
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ==================== 环境配置加载 ====================
function loadEnv() {
    const envPath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(envPath)) return {};
    const content = fs.readFileSync(envPath, 'utf8');
    const env = {};
    content.split('\n').forEach(line => {
        const [key, ...vals] = line.split('=');
        if (key && key.trim() && !key.trim().startsWith('#')) {
            env[key.trim()] = vals.join('=').trim();
        }
    });
    return env;
}

const env = loadEnv();
const PORT = parseInt(env.PORT) || 3001;

// ==================== API 模块 ====================
const { handleRegister } = require('./register');
const { handleLogin, handleLogout, verifyToken } = require('./login');
const { handleGetUserInfo, handleUpdateUser, handleChangePassword, handleLostPassword } = require('./user');
const { handleGetPets, handleGetPetById, handleCreatePet, handleUpdatePet, handleDeletePet, handleAddHealthRecord, handlePetAvatarUpload, handleSetPrimaryPet } = require('./pet');
const { handlePhotoUpload, handleGetPhotos, handleDeletePhoto, handleAnalyzePhoto, handleAiCaption, handleModelingLog, handleGetModelingLogs, handleDeleteModelingLog, handleSaveAiImages, handleGetAiImages, handleSelectAiImage, handleDeleteAiImage, handleCheckAiBan, handleDoubaoGenerate } = require('./photo');
const userManager = require('./userManager');
const orderManager = require('./orderManager');
const { handleGetProducts, handleGetProduct, handleCreateProduct, handleUpdateProduct, handleDeleteProduct, handleGetCategories, handleGetMerchantProducts, handleGetMerchants, handleGetMerchantById, handleApplyMerchant } = require('./products');
const { handleDashboard, handleAdminUsers, handleAdminUploadImage, handleAdminProducts, handleAdminMerchants, handleAdminOrders, handleAdminPets, handleAdminPhotos, handleAdminAiImages, handleAdminUserAiBan, handleAdminGameHistory, handleAdminGameHistoryDetail, handleAdminSocial } = require('./admin');
const socialApi = require('./social-api');

// ==================== 订单处理 ====================
const { BOARD, getCell, getRandomChanceCard } = require('../Game/server/config/boardData');
const GAME_CONFIG = require('../Game/server/config/gameConfig');
const gameDatabase = require('../Game/server/services/database');
const redisService = require('../Game/server/services/redisService');
const roomService = require('../Game/server/services/roomService');
const gameEngine = require('../Game/server/services/gameEngine');
const socketService = require('../Game/server/services/socketService');

// ==================== 辅助函数 ====================
const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf'
};

function corsMiddleware(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return true;
    }
    return false;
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
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => {
            try { resolve(body ? JSON.parse(body) : {}); }
            catch (e) { reject(new Error('Invalid JSON')); }
        });
        req.on('error', reject);
    });
}

function serveStaticFile(req, res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404);
                res.end('文件未找到');
            } else {
                res.writeHead(500);
                res.end('服务器内部错误');
            }
        } else {
            res.setHeader('Content-Type', contentType);
            res.writeHead(200);
            res.end(content);
        }
    });
}

// ==================== 订单处理 ====================
function handleCreateOrder(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '方法不允许' })); return; }

    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', async () => {
        try {
            const data = JSON.parse(body);
            const { username, phone, items, subtotal, discount, total } = data;
            if (!username || !items || !items.length) {
                res.writeHead(400); res.end(JSON.stringify({ success: false, message: '订单数据不完整' })); return;
            }
            const result = await orderManager.createOrder({ username, phone, items, subtotal: subtotal || 0, discount: discount || 0, total: total || 0 });
            const now = new Date();
            const timeStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')} ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
            console.log(`[下单] 订单号: ${result.orderId} | 用户: ${username} | 金额: ¥${total}`);
            res.writeHead(200); res.end(JSON.stringify({ success: true, orderId: result.orderId, time: timeStr }));
        } catch (e) {
            console.error('[Order] 创建订单失败:', e);
            res.writeHead(500); res.end(JSON.stringify({ success: false, message: '服务器错误' }));
        }
    });
}

// ==================== HTTP 服务器 ====================
const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    console.log(`${new Date().toISOString()} - ${method} ${pathname}`);

    // CORS 中间件（游戏API需要）
    if (pathname.startsWith('/monopoly') || pathname.startsWith('/api/')) {
        if (corsMiddleware(req, res)) return;
    }

    // ==================== 大富翁游戏 API ====================
    // 房间列表
    if (pathname === '/monopoly/rooms' && method === 'GET') {
        try {
            const rooms = await roomService.getRoomList();
            sendJson(res, 200, { success: true, data: rooms });
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 房间详情
    const roomDetailMatch = pathname.match(/^\/monopoly\/rooms\/([\w-]+)$/);
    if (roomDetailMatch && method === 'GET') {
        try {
            const room = await roomService.getRoom(roomDetailMatch[1]);
            if (!room) return sendJson(res, 404, { success: false, error: 'ROOM_NOT_FOUND' });
            sendJson(res, 200, { success: true, data: room });
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 创建房间
    if (pathname === '/monopoly/rooms' && method === 'POST') {
        try {
            const body = await parseBody(req);
            const result = await roomService.createRoom({
                hostId: body.hostId || 'anonymous',
                hostName: body.hostName || '匿名玩家',
                roomName: body.roomName,
                maxPlayers: body.maxPlayers || 4,
                petInfo: body.petInfo
            });
            sendJson(res, 200, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 加入房间
    const roomJoinMatch = pathname.match(/^\/monopoly\/rooms\/([A-Z0-9]+)\/join$/i);
    if (roomJoinMatch && method === 'POST') {
        try {
            const body = await parseBody(req);
            const result = await roomService.joinRoom(roomJoinMatch[1], {
                id: body.playerId || body.petInfo?.userId || 'anonymous',
                name: body.playerName || body.petInfo?.petName || '匿名玩家',
                petInfo: body.petInfo
            });
            sendJson(res, result.success ? 200 : 400, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 离开房间
    const roomLeaveMatch = pathname.match(/^\/monopoly\/rooms\/([\w-]+)\/leave$/);
    if (roomLeaveMatch && method === 'POST') {
        try {
            const body = await parseBody(req);
            const result = await roomService.leaveRoom(roomLeaveMatch[1], body.playerId || '');
            sendJson(res, 200, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 解散房间
    if (pathname === '/monopoly/rooms' && method === 'DELETE') {
        try {
            const body = await parseBody(req);
            const result = await roomService.dissolveRoom(body.roomId, body.requesterId);
            sendJson(res, result.success ? 200 : 403, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 获取游戏状态
    const gameMatch = pathname.match(/^\/monopoly\/games\/([\w-]+)$/);
    if (gameMatch && method === 'GET') {
        try {
            const state = await gameEngine.getGameState(gameMatch[1]);
            if (!state) return sendJson(res, 404, { success: false, error: 'GAME_NOT_FOUND' });
            sendJson(res, 200, { success: true, data: state });
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 掷骰子
    const gameRollMatch = pathname.match(/^\/monopoly\/games\/([\w-]+)\/roll$/);
    if (gameRollMatch && method === 'POST') {
        try {
            const body = await parseBody(req);
            const result = await gameEngine.rollDice(gameRollMatch[1], body.playerId);
            sendJson(res, result.success ? 200 : 400, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 购买地产
    const gameBuyMatch = pathname.match(/^\/monopoly\/games\/([\w-]+)\/buy$/);
    if (gameBuyMatch && method === 'POST') {
        try {
            const body = await parseBody(req);
            const result = await gameEngine.buyProperty(gameBuyMatch[1], body.playerId, body.cellId);
            sendJson(res, result.success ? 200 : 400, result);
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 游戏状态检查
    if (pathname === '/monopoly/status' && method === 'GET') {
        try {
            const rooms = await roomService.getRoomList();
            sendJson(res, 200, { success: true, data: { online: true, waitingRooms: rooms.length } });
        } catch (err) {
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // ==================== 大富翁游戏历史 API ====================
    // 获取游戏历史列表
    if (pathname === '/monopoly/history' && method === 'GET') {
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

            const rows = await gameDatabase.query(sql, params);
            const history = rows.map(r => {
                let players = [];
                try {
                    players = typeof r.players === 'string' ? JSON.parse(r.players || '[]') : (Array.isArray(r.players) ? r.players : []);
                } catch (e) {
                    players = [];
                }
                
                let finalAssets = {};
                try {
                    finalAssets = typeof r.final_assets === 'string' ? JSON.parse(r.final_assets || '{}') : (typeof r.final_assets === 'object' ? r.final_assets : {});
                } catch (e) {
                    finalAssets = {};
                }
                
                return {
                    id: r.id,
                    room_code: r.room_code,
                    winner_id: r.winner_id,
                    winner_name: r.winner_username || r.winner_name || '未知',
                    total_turns: r.total_turns || 0,
                    players: players,
                    final_assets: finalAssets,
                    duration: r.duration || 0,
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                };
            });
            sendJson(res, 200, { success: true, history });
        } catch (err) {
            console.error('[Server] 获取游戏历史失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 删除游戏历史记录
    const historyDetailMatch = pathname.match(/^\/monopoly\/history\/([\w-]+)$/);
    if (historyDetailMatch && method === 'DELETE') {
        try {
            const historyId = historyDetailMatch[1];
            await gameDatabase.query('DELETE FROM game_history WHERE id = ?', [historyId]);
            console.log(`[Server] 删除游戏历史记录 ${historyId}`);
            sendJson(res, 200, { success: true, message: '游戏历史已删除' });
        } catch (err) {
            console.error('[Server] 删除游戏历史失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // ==================== 管理后台游戏历史 API（兼容 /api 前缀） ====================
    // 获取游戏历史列表（兼容 admin.html 的调用）
    if (pathname === '/api/monopoly/history' && method === 'GET') {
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

            const rows = await gameDatabase.query(sql, params);
            const history = rows.map(r => {
                let players = [];
                try {
                    players = typeof r.players === 'string' ? JSON.parse(r.players || '[]') : (Array.isArray(r.players) ? r.players : []);
                } catch (e) {
                    players = [];
                }
                
                let finalAssets = {};
                try {
                    finalAssets = typeof r.final_assets === 'string' ? JSON.parse(r.final_assets || '{}') : (typeof r.final_assets === 'object' ? r.final_assets : {});
                } catch (e) {
                    finalAssets = {};
                }
                
                return {
                    id: r.id,
                    room_code: r.room_code,
                    winner_id: r.winner_id,
                    winner_name: r.winner_username || r.winner_name || '未知',
                    total_turns: r.total_turns || 0,
                    players: players,
                    final_assets: finalAssets,
                    duration: r.duration || 0,
                    created_at: r.created_at ? (typeof r.created_at === 'string' ? r.created_at : r.created_at.toISOString()) : new Date().toISOString()
                };
            });
            sendJson(res, 200, { success: true, history });
        } catch (err) {
            console.error('[Server] 获取游戏历史失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 删除游戏历史记录（兼容 admin.html 的调用）
    const apiHistoryDetailMatch = pathname.match(/^\/api\/monopoly\/history\/([\w-]+)$/);
    if (apiHistoryDetailMatch && method === 'DELETE') {
        try {
            const historyId = apiHistoryDetailMatch[1];
            await gameDatabase.query('DELETE FROM game_history WHERE id = ?', [historyId]);
            console.log(`[Server] 删除游戏历史记录 ${historyId}`);
            sendJson(res, 200, { success: true, message: '游戏历史已删除' });
        } catch (err) {
            console.error('[Server] 删除游戏历史失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 游戏历史查询
    const historyMatch = pathname.match(/^\/api\/game\/history$/);
    if (historyMatch && method === 'GET') {
        try {
            const userId = parsedUrl.query.userId || 'guest';
            const limit = parseInt(parsedUrl.query.limit) || 20;
            const offset = parseInt(parsedUrl.query.offset) || 0;
            const history = await gameDatabase.getGameHistoryByUserId(userId, limit, offset);
            sendJson(res, 200, { success: true, data: history });
        } catch (err) {
            console.error('[Server] 获取游戏历史失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // 游戏历史详情
    const gameHistoryDetailMatch = pathname.match(/^\/api\/game\/history\/([\w-]+)$/);
    if (gameHistoryDetailMatch && method === 'GET') {
        try {
            const historyId = gameHistoryDetailMatch[1];
            const record = await gameDatabase.getGameHistoryById(historyId);
            if (!record) {
                sendJson(res, 404, { success: false, error: 'HISTORY_NOT_FOUND' });
            } else {
                sendJson(res, 200, { success: true, data: record });
            }
        } catch (err) {
            console.error('[Server] 获取游戏历史详情失败:', err);
            sendJson(res, 500, { success: false, error: err.message });
        }
        return;
    }

    // ==================== 认证 API ====================
    if (pathname === '/api/register') { await handleRegister(req, res); return; }
    if (pathname === '/api/login') { await handleLogin(req, res); return; }
    if (pathname === '/api/logout') { await handleLogout(req, res); return; }
    if (pathname === '/api/verify') { await verifyToken(req, res); return; }

    // ==================== 用户 API ====================
    if (pathname === '/api/user') { await handleGetUserInfo(req, res); return; }
    if (pathname === '/api/user/update') { await handleUpdateUser(req, res); return; }
    if (pathname === '/api/user/password') { await handleChangePassword(req, res); return; }
    if (pathname === '/api/lost-password') { await handleLostPassword(req, res); return; }

    // ==================== 宠物 API ====================
    if (pathname === '/api/pets') { await handleGetPets(req, res); return; }
    if (pathname === '/api/pet/avatar/upload') { await handlePetAvatarUpload(req, res); return; }
    if (pathname === '/api/pet/create') { await handleCreatePet(req, res); return; }
    if (pathname === '/api/pet/set-primary' && method === 'PUT') { await handleSetPrimaryPet(req, res); return; }

    // 注意：特定路由必须在正则路由之前
    const petMatch = pathname.match(/^\/api\/pet\/(\w+)$/);
    if (petMatch) {
        const petId = petMatch[1];
        const action = parsedUrl.query.action;
        if (action === 'update') { await handleUpdatePet(req, res, petId); }
        else if (action === 'delete') { await handleDeletePet(req, res, petId); }
        else if (action === 'health') { await handleAddHealthRecord(req, res, petId); }
        else { await handleGetPetById(req, res, petId); }
        return;
    }

    // ==================== 订单 API ====================
    if (pathname === '/api/orders') {
        if (method === 'GET') {
            const username = parsedUrl.query.username;
            const orders = await orderManager.getOrdersByUsername(username);
            sendJson(res, 200, { success: true, orders }); return;
        }
        if (method === 'POST') { await handleCreateOrder(req, res); return; }
    }

    if (pathname === '/api/merchant/orders' && method === 'GET') {
        const username = String(parsedUrl.query.username || '').trim().toLowerCase();
        if (!username) { sendJson(res, 400, { success: false, message: '缺少 username' }); return; }
        try {
            const result = await orderManager.getOrdersByMerchantUsername(username);
            if (!result.merchant) { sendJson(res, 404, { success: false, message: '未找到商家信息，请先申请入驻' }); return; }
            sendJson(res, 200, { success: true, merchant: result.merchant, orders: result.orders }); return;
        } catch (err) {
            console.error('[Server] 获取商家订单失败:', err);
            sendJson(res, 500, { success: false, message: '服务器错误' }); return;
        }
    }

    const merchantOrderStatusMatch = pathname.match(/^\/api\/merchant\/orders\/(.+)\/status$/);
    if (merchantOrderStatusMatch && method === 'PUT') {
        const orderId = merchantOrderStatusMatch[1];
        const username = String(parsedUrl.query.username || '').trim().toLowerCase();
        if (!username) { sendJson(res, 400, { success: false, message: '缺少 username' }); return; }
        try {
            const body = await parseBody(req);
            const newStatus = body.status;
            const validStatuses = ['shipped', 'completed', 'refund'];
            if (!newStatus || !validStatuses.includes(newStatus)) { sendJson(res, 400, { success: false, message: '无效的订单状态' }); return; }
            const result = await orderManager.updateOrderStatusByMerchant(orderId, username, newStatus);
            if (!result.success) { sendJson(res, 403, { success: false, message: result.message }); return; }
            sendJson(res, 200, { success: true, message: '订单状态已更新' }); return;
        } catch (err) {
            console.error('[Server] 商家更新订单状态失败:', err);
            sendJson(res, 500, { success: false, message: '服务器错误' }); return;
        }
    }

    // ==================== 管理后台 API ====================
    if (pathname === '/api/all-orders' && method === 'GET') {
        const content = await orderManager.getAllOrdersText();
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(content); return;
    }

    if (pathname === '/api/users' && method === 'GET') {
        try {
            const searchKeyword = parsedUrl.query.search;
            if (searchKeyword) {
                const users = await userManager.searchUsers(searchKeyword, 20);
                sendJson(res, 200, { success: true, users }); return;
            }
            const allUsers = await userManager.getAllUsers();
            const safeUsers = allUsers.map(u => ({
                username: u.username, phone: u.phone, petname: u.petname,
                createdAt: u.createdAt, lastLogin: u.lastLogin,
                role: u.role, status: u.status
            }));
            sendJson(res, 200, { success: true, users: safeUsers }); return;
        } catch (err) {
            console.error('[Server] 获取用户列表失败:', err);
            sendJson(res, 500, { success: false, message: '服务器错误' }); return;
        }
    }

    // ==================== 健康检查 ====================
    if (pathname === '/api/health' && method === 'GET') {
        try {
            const db = require('./db');
            await db.query('SELECT 1');
            const users = await userManager.getAllUsers();
            sendJson(res, 200, {
                success: true,
                message: '服务器运行正常',
                time: new Date().toLocaleString('zh-CN'),
                database: 'MySQL',
                usersCount: users.length,
                redis: redisService.isConnected() ? '已连接' : '内存模式'
            }); return;
        } catch (err) {
            sendJson(res, 200, { success: false, message: '数据库连接异常', error: err.message }); return;
        }
    }

    // ==================== 照片 API ====================
    if (pathname === '/api/photo/upload') { await handlePhotoUpload(req, res); return; }
    if (pathname === '/api/photos') { await handleGetPhotos(req, res); return; }
    if (pathname === '/api/photo/analyze') { await handleAnalyzePhoto(req, res); return; }
    if (pathname === '/api/photo/caption') { await handleAiCaption(req, res); return; }
    if (pathname === '/api/social/images/upload' && method === 'POST') { await handleSocialImageUpload(req, res); return; }
    if (pathname === '/api/ai/check-ban') { await handleCheckAiBan(req, res); return; }

    const photoDeleteMatch = pathname.match(/^\/api\/photo\/([\w-]+)$/);
    if (photoDeleteMatch) {
        const photoId = photoDeleteMatch[1];
        const u = parsedUrl.query.username || '';
        await handleDeletePhoto(req, res, photoId, u); return;
    }

    // ==================== 社交圈 API ====================
    // 帖子
    if (pathname === '/api/social/posts' && method === 'GET') {
        await socialApi.handleGetPosts(req, res); return;
    }
    if (pathname === '/api/social/posts' && method === 'POST') {
        await socialApi.handleCreatePost(req, res); return;
    }
    const socialPostMatch = pathname.match(/^\/api\/social\/posts\/([\w-]+)$/);
    if (socialPostMatch) {
        const postId = socialPostMatch[1];
        if (method === 'GET') { await socialApi.handleGetPost(req, res, postId); return; }
        if (method === 'PUT') { await socialApi.handleUpdatePost(req, res, postId); return; }
        if (method === 'DELETE') { await socialApi.handleDeletePost(req, res, postId); return; }
    }
    // 用户帖子
    if (pathname === '/api/social/user/posts' && method === 'GET') {
        await socialApi.handleGetUserPosts(req, res); return;
    }
    // 点赞
    if (pathname === '/api/social/like' && method === 'POST') {
        await socialApi.handleToggleLike(req, res); return;
    }
    if (pathname === '/api/social/like/check' && method === 'GET') {
        await socialApi.handleCheckLike(req, res); return;
    }
    if (pathname === '/api/social/likes' && method === 'GET') {
        await socialApi.handleGetLikes(req, res); return;
    }
    // 用户点赞的帖子
    if (pathname === '/api/social/user/likes' && method === 'GET') {
        await socialApi.handleGetUserLikedPosts(req, res); return;
    }
    // 用户评论列表
    if (pathname === '/api/social/user/comments' && method === 'GET') {
        await socialApi.handleGetUserComments(req, res); return;
    }
    // 收藏
    if (pathname === '/api/social/collect' && method === 'POST') {
        await socialApi.handleToggleCollect(req, res); return;
    }
    if (pathname === '/api/social/bookmarks' && method === 'GET') {
        await socialApi.handleGetBookmarks(req, res); return;
    }
    // 评论
    if (pathname === '/api/social/comments' && method === 'POST') {
        await socialApi.handleAddComment(req, res); return;
    }
    if (pathname === '/api/social/comments' && method === 'GET') {
        await socialApi.handleGetComments(req, res); return;
    }
    const commentDeleteMatch = pathname.match(/^\/api\/social\/comments\/([\w-]+)$/);
    if (commentDeleteMatch && method === 'DELETE') {
        await socialApi.handleDeleteComment(req, res, commentDeleteMatch[1]); return;
    }
    // 评论点赞
    if (pathname === '/api/social/comment/like' && method === 'POST') {
        await socialApi.handleToggleCommentLike(req, res); return;
    }
    if (pathname === '/api/social/comment/like/check' && method === 'GET') {
        await socialApi.handleCheckCommentLike(req, res); return;
    }
    // 关注
    if (pathname === '/api/social/follow' && method === 'POST') {
        await socialApi.handleToggleFollow(req, res); return;
    }
    if (pathname === '/api/social/follow/check' && method === 'GET') {
        await socialApi.handleCheckFollow(req, res); return;
    }
    if (pathname === '/api/social/following' && method === 'GET') {
        await socialApi.handleGetFollowing(req, res); return;
    }
    if (pathname === '/api/social/followers' && method === 'GET') {
        await socialApi.handleGetFollowers(req, res); return;
    }
    // 私信
    if (pathname === '/api/social/messages/send' && method === 'POST') {
        await socialApi.handleSendMessage(req, res); return;
    }
    if (pathname === '/api/social/conversations' && method === 'GET') {
        await socialApi.handleGetConversations(req, res); return;
    }
    if (pathname === '/api/social/messages' && method === 'GET') {
        await socialApi.handleGetMessages(req, res); return;
    }
    // 通知
    if (pathname === '/api/social/notifications' && method === 'GET') {
        await socialApi.handleGetNotifications(req, res); return;
    }
    if (pathname === '/api/social/notifications/read' && method === 'PUT') {
        await socialApi.handleReadNotification(req, res); return;
    }
    if (pathname === '/api/social/notifications/read-all' && method === 'PUT') {
        await socialApi.handleReadAllNotifications(req, res); return;
    }
    // 用户资料
    if (pathname === '/api/social/profile' && method === 'GET') {
        await socialApi.handleGetUserProfile(req, res); return;
    }
    // 搜索用户
    if (pathname === '/api/social/users/search' && method === 'GET') {
        await socialApi.handleSearchUsers(req, res); return;
    }
    // 话题
    if (pathname === '/api/social/hashtags' && method === 'GET') {
        await socialApi.handleGetHotHashtags(req, res); return;
    }
    if (pathname === '/api/social/hashtag/posts' && method === 'GET') {
        await socialApi.handleGetHashtagPosts(req, res); return;
    }

    // ==================== 建模动态记录 API ====================
    if (pathname === '/api/modeling/log' && method === 'POST') { await handleModelingLog(req, res); return; }
    if (pathname === '/api/modeling/logs') { await handleGetModelingLogs(req, res); return; }

    const modelingLogDeleteMatch = pathname.match(/^\/api\/modeling\/log\/([\w-]+)$/);
    if (modelingLogDeleteMatch) {
        const logId = modelingLogDeleteMatch[1];
        const u = parsedUrl.query.username || '';
        await handleDeleteModelingLog(req, res, logId, u); return;
    }

    // ==================== AI 图片 API ====================
    if (pathname === '/api/ai/images/save' && method === 'POST') { await handleSaveAiImages(req, res); return; }
    if (pathname === '/api/ai/images/select' && method === 'PUT') { await handleSelectAiImage(req, res); return; }
    if (pathname === '/api/ai/images' && method === 'GET') { await handleGetAiImages(req, res); return; }
    if (pathname === '/api/ai/doubao-generate' && method === 'POST') { await handleDoubaoGenerate(req, res); return; }

    const aiImageDeleteMatch = pathname.match(/^\/api\/ai\/images\/([\w-]+)$/);
    if (aiImageDeleteMatch && method === 'DELETE') {
        const imageId = aiImageDeleteMatch[1];
        const u = parsedUrl.query.username || '';
        await handleDeleteAiImage(req, res, imageId, u); return;
    }

    // ==================== 商品管理 API ====================
    if (pathname === '/api/products' && method === 'GET') { await handleGetProducts(req, res); return; }
    if (pathname === '/api/products' && method === 'POST') {
        const username = String(parsedUrl.query.username || '').trim().toLowerCase();
        await handleCreateProduct(req, res, username); return;
    }
    if (pathname === '/api/products/categories/list') { await handleGetCategories(req, res); return; }
    if (pathname === '/api/merchant/products' && method === 'GET') { await handleGetMerchantProducts(req, res); return; }

    const productMatch = pathname.match(/^\/api\/products\/([\w-]+)$/);
    if (productMatch) {
        const pid = productMatch[1];
        const username = String(parsedUrl.query.username || '').trim().toLowerCase();
        if (method === 'GET') { await handleGetProduct(req, res, pid); }
        else if (method === 'PUT') { await handleUpdateProduct(req, res, pid, username); }
        else if (method === 'DELETE') { await handleDeleteProduct(req, res, pid, username); }
        else { res.writeHead(405); res.end(JSON.stringify({ success: false, message: '方法不允许' })); }
        return;
    }

    // ==================== 商家管理 API ====================
    if (pathname === '/api/merchants' && method === 'GET') { await handleGetMerchants(req, res); return; }
    if (pathname === '/api/merchants/apply' && method === 'POST') { await handleApplyMerchant(req, res); return; }

    const merchantMatch = pathname.match(/^\/api\/merchants\/([\w-]+)$/);
    if (merchantMatch && method === 'GET') {
        await handleGetMerchantById(req, res, merchantMatch[1]); return;
    }

    // ==================== 管理员 API ====================
    if (pathname === '/api/admin/dashboard' && method === 'GET') { await handleDashboard(req, res); return; }
    if (pathname === '/api/admin/upload-image') { await handleAdminUploadImage(req, res); return; }
    if (pathname.startsWith('/api/admin/users')) {
        const userAiBanMatch = pathname.match(/^\/api\/admin\/users\/([\w-]+)\/(ban-ai|unban-ai)$/);
        if (userAiBanMatch) { await handleAdminUserAiBan(req, res); return; }
        await handleAdminUsers(req, res); return;
    }
    if (pathname.startsWith('/api/admin/products')) { await handleAdminProducts(req, res); return; }
    if (pathname.startsWith('/api/admin/merchants')) { await handleAdminMerchants(req, res); return; }
    if (pathname.startsWith('/api/admin/orders')) { await handleAdminOrders(req, res); return; }
    if (pathname.startsWith('/api/admin/pets')) { await handleAdminPets(req, res); return; }
    if (pathname.startsWith('/api/admin/photos')) { await handleAdminPhotos(req, res); return; }
    if (pathname.startsWith('/api/admin/ai-images') || pathname === '/api/admin/ai-bans') { await handleAdminAiImages(req, res); return; }
    if (pathname.startsWith('/api/admin/monopoly/history')) { await handleAdminGameHistory(req, res); return; }
    if (pathname.startsWith('/api/admin/social')) { await handleAdminSocial(req, res); return; }

    // ==================== 静态文件服务 ====================
    let filePath = pathname === '/' ? '/index.html' : pathname;
    filePath = path.join(__dirname, '..', filePath);
    const rootPath = path.join(__dirname, '..');

    // 大富翁游戏页面
    if (pathname === '/monopoly' || pathname === '/monopoly.html') {
        serveStaticFile(req, res, path.join(__dirname, '..', 'Game', 'monopoly.html'));
        return;
    }

    if (!filePath.startsWith(rootPath)) {
        res.writeHead(403); res.end('禁止访问'); return;
    }
    serveStaticFile(req, res, filePath);
});

// ==================== Socket.io 服务 ====================
const { Server } = require('socket.io');

let io = null;
function getIO() {
    if (!io) {
        io = new Server(server, {
            cors: { origin: '*', methods: ['GET', 'POST'], credentials: true },
            pingTimeout: 60000,
            pingInterval: 25000,
            transports: ['websocket', 'polling']
        });
    }
    return io;
}

// ==================== 服务器启动 ====================
async function startServer() {
    console.log('╔═══════════════════════════════════════════════════════════════════════╗');
    console.log('║                        PetDigital 服务器启动中                          ║');
    console.log('╚═══════════════════════════════════════════════════════════════════════╝');

    // 1. 初始化 MySQL 数据库
    console.log('\n[1/5] 初始化 MySQL 数据库...');
    try {
        const db = require('./db');
        const connected = await db.testConnection();
        if (!connected) throw new Error('无法连接到 MySQL 数据库');
        console.log('       ✅ MySQL 连接成功');
    } catch (error) {
        console.error('       ❌ MySQL 连接失败:', error.message);
        console.error('       提示: 请检查 .env 配置和数据库服务状态');
    }

    // 2. 初始化宠物大富翁游戏数据库
    console.log('\n[2/5] 初始化大富翁游戏数据库...');
    try {
        await gameDatabase.init();
        console.log('       ✅ 游戏数据库初始化成功');
    } catch (error) {
        console.warn('       ⚠️ 游戏数据库连接失败:', error.message);
    }

    // 3. 初始化 Redis（关键步骤）
    console.log('\n[3/5] 初始化 Redis 缓存服务...');
    try {
        await redisService.init();
        if (redisService.isConnected()) {
            console.log('       ✅ Redis 连接成功');
        } else {
            console.warn('       ⚠️ Redis 未配置或连接失败');
            console.warn('       ⚠️ 服务器将以内存模式运行（无状态持久化）');
        }
    } catch (error) {
        console.warn('       ⚠️ Redis 连接失败:', error.message);
        console.warn('       ⚠️ 服务器将以内存模式运行');
    }

    // 4. 初始化 Socket.io 服务
    console.log('\n[4/6] 初始化 Socket.io 实时通信服务...');
    try {
        io = getIO();
        socketService.init(io);
        console.log('       ✅ Socket.io 服务初始化成功');
    } catch (error) {
        console.error('       ❌ Socket.io 初始化失败:', error.message);
    }

    // 5. 设置游戏引擎的 Socket.io 引用
    console.log('\n[5/6] 初始化游戏引擎...');
    try {
        gameEngine.setSocketIO(io);
        console.log('       ✅ 游戏引擎初始化成功');
    } catch (error) {
        console.error('       ❌ 游戏引擎初始化失败:', error.message);
    }

    // 6. 启动房间定期清理任务
    console.log('\n[6/6] 启动房间清理任务...');
    try {
        roomService.startPeriodicCleanup();
        console.log('       ✅ 房间清理任务已启动');
    } catch (error) {
        console.error('       ❌ 房间清理任务启动失败:', error.message);
    }

    // 启动服务器
    server.listen(PORT, '0.0.0.0', () => {
        console.log('\n╔═══════════════════════════════════════════════════════════════════════╗');
        console.log('║                                                                       ║');
        console.log('║              空间识宠 · 数字试衣 · 宠物大富翁  后端服务已启动        ║');
        console.log('║                                                                       ║');
        console.log(`║              服务地址: http://0.0.0.0:${PORT}                              ║`);
        console.log(`║              大富翁游戏: http://localhost:${PORT}/monopoly                ║`);
        console.log('║                                                                       ║');
        console.log('╠═══════════════════════════════════════════════════════════════════════╣');
        console.log('║  认证API:                                                               ║');
        console.log('║    POST /api/register         - 用户注册                              ║');
        console.log('║    POST /api/login            - 用户登录                              ║');
        console.log('║    POST /api/logout           - 用户登出                              ║');
        console.log('║    GET  /api/verify           - 验证Token                             ║');
        console.log('║                                                                       ║');
        console.log('║  用户API:                                                              ║');
        console.log('║    GET  /api/user             - 获取用户信息                          ║');
        console.log('║    PUT  /api/user/update      - 更新用户信息                          ║');
        console.log('║    PUT  /api/user/password    - 修改密码                              ║');
        console.log('║                                                                       ║');
        console.log('║  宠物API:                                                              ║');
        console.log('║    GET  /api/pets              - 获取宠物列表                         ║');
        console.log('║    POST /api/pet/create        - 创建宠物                             ║');
        console.log('║    GET  /api/pet/:id           - 获取宠物详情                         ║');
        console.log('║    PUT  /api/pet/:id?action=update  - 更新宠物                        ║');
        console.log('║    DEL  /api/pet/:id?action=delete  - 删除宠物                        ║');
        console.log('║    POST /api/pet/:id?action=health   - 添加健康记录                   ║');
        console.log('║                                                                       ║');
        console.log('║  订单API:                                                              ║');
        console.log('║    POST /api/orders           - 创建订单                              ║');
        console.log('║    GET  /api/orders           - 获取用户订单                          ║');
        console.log('║    GET  /api/all-orders       - 获取所有订单(文本)                    ║');
        console.log('║                                                                       ║');
        console.log('║  大富翁游戏API (HTTP):                                                ║');
        console.log('║    GET  /monopoly/rooms       - 获取房间列表                          ║');
        console.log('║    POST /monopoly/rooms       - 创建房间                             ║');
        console.log('║    GET  /monopoly/rooms/:id   - 获取房间详情                         ║');
        console.log('║    POST /monopoly/rooms/:code/join - 加入房间                        ║');
        console.log('║    POST /monopoly/rooms/:id/leave - 离开房间                        ║');
        console.log('║    DEL  /monopoly/rooms       - 解散房间                             ║');
        console.log('║    GET  /monopoly/games/:id   - 获取游戏状态                         ║');
        console.log('║    POST /monopoly/games/:id/roll - 掷骰子                           ║');
        console.log('║    POST /monopoly/games/:id/buy - 购买地产                           ║');
        console.log('║    GET  /monopoly/status      - 游戏服务状态                         ║');
        console.log('║                                                                       ║');
        console.log('║  大富翁游戏API (WebSocket):                                           ║');
        console.log('║    room:create              - 创建房间                               ║');
        console.log('║    room:join                - 加入房间                               ║');
        console.log('║    room:ready               - 准备/取消准备                         ║');
        console.log('║    room:start               - 房主开始游戏                         ║');
        console.log('║    game:roll-dice           - 掷骰子                               ║');
        console.log('║    game:buy-property        - 购买地产                             ║');
        console.log('║    trade:offer/accept/reject - 交易                                 ║');
        console.log('║    chat:send                - 聊天                                 ║');
        console.log('║                                                                       ║');
        console.log('║  管理API:                                                              ║');
        console.log('║    GET  /api/users             - 获取所有用户                           ║');
        console.log('║    GET  /api/health           - 健康检查                              ║');
        console.log('║                                                                       ║');
        console.log('╚═══════════════════════════════════════════════════════════════════════╝');
    });
}

// ==================== 优雅关闭 ====================
process.on('SIGTERM', async () => {
    console.log('\n正在关闭服务器...');
    try {
        const db = require('./db');
        await db.closePool();
        await gameDatabase.close();
        await redisService.close();
        if (io) { io.close(); }
        server.close(() => { console.log('服务器已关闭'); process.exit(0); });
    } catch (e) {
        console.error('关闭时出错:', e);
        process.exit(1);
    }
});

process.on('SIGINT', async () => {
    console.log('\n正在关闭服务器...');
    try {
        const db = require('./db');
        await db.closePool();
        await gameDatabase.close();
        await redisService.close();
        if (io) { io.close(); }
        server.close(() => { console.log('服务器已关闭'); process.exit(0); });
    } catch (e) {
        console.error('关闭时出错:', e);
        process.exit(1);
    }
});

process.on('uncaughtException', (err) => {
    console.error('未捕获的异常:', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('未处理的 Promise 拒绝:', reason);
});

// 启动服务器
startServer().catch(err => {
    console.error('服务器启动失败:', err);
    process.exit(1);
});