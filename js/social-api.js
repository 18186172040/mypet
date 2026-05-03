/**
 * PetDigital 社交圈 API 模块
 * 提供帖子、评论、点赞、关注、私信、通知等功能
 */

const db = require('./db');

// 生成唯一ID
function generateId(prefix = '') {
    return prefix + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// 获取会话ID（两个用户之间唯一的会话标识）
function getConversationId(userId1, userId2) {
    return [userId1, userId2].sort().join('_');
}

// ==================== 帖子 API ====================

function safeJsonParse(value, fallback) {
    if (value == null || value === '') return fallback;
    if (typeof value === 'object') return value;
    if (typeof value !== 'string') return fallback;
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

// 创建帖子
async function handleCreatePost(req, res) {
    try {
        const body = await parseBody(req);
        const { userId, username, petId, content, images, visibility, location, tags, layout, textStyle, mentions, latitude, longitude } = body;

        // 验证：userId 和 username 是必填的
        if (!userId || !username) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        // content 可以为空字符串，但如果有值则不能完全是空白
        const normalizedContent = (content || '').trim();
        if (content !== undefined && content !== null && content !== '' && normalizedContent === '') {
            return sendJson(res, 400, { success: false, message: '内容不能全是空白字符' });
        }

        // 检查是否有图片
        const normalizedImages = Array.isArray(images) ? images.filter(Boolean) : [];
        // 如果没有文字也没有图片，返回错误
        if (!normalizedContent && normalizedImages.length === 0) {
            return sendJson(res, 400, { success: false, message: '请输入内容或上传图片' });
        }

        const postId = generateId('post_');
        const imagesJson = JSON.stringify(normalizedImages);
        const tagsJson = JSON.stringify(tags || []);
        const textStyleJson = JSON.stringify(textStyle || {});

        await db.query(
            `INSERT INTO social_posts (id, user_id, username, pet_id, content, images, visibility, location, layout, text_style, latitude, longitude) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [postId, userId, username, petId || null, normalizedContent, imagesJson, visibility || 'public', location || '', layout || 'default', textStyleJson, latitude || null, longitude || null]
        );

        // 保存标签
        if (tags && tags.length > 0) {
            for (const tag of tags) {
                await db.query(
                    'INSERT INTO social_post_tags (post_id, tag) VALUES (?, ?)',
                    [postId, tag]
                );
                await db.query(
                    'UPDATE social_hashtags SET posts_count = posts_count + 1 WHERE name = ?',
                    [tag]
                );
            }
        }

        // 保存@提及通知
        if (mentions && mentions.length > 0) {
            for (const mention of mentions) {
                if (mention.id !== userId) {
                    await db.query(
                        `INSERT INTO social_notifications (id, user_id, type, title, content, from_user_id, from_username) 
                         VALUES (?, ?, 'mention', '有人@你', CONCAT(?, ' 在动态中提到了你'), ?, ?)`,
                        [generateId('notif_'), mention.id, username, userId, username]
                    );
                }
            }
        }

        // 创建系统通知（发到自己的通知）
        await db.query(
            `INSERT INTO social_notifications (id, user_id, type, title, content, post_id, from_username) 
             VALUES (?, ?, 'system', '发布成功', '您的动态已发布', ?, ?)`,
            [generateId('notif_'), userId, postId, username]
        );

        sendJson(res, 200, { success: true, postId, message: '发布成功' });
    } catch (err) {
        console.error('[Social] 创建帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取帖子列表
async function handleGetPosts(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { type = 'latest', userId, tag, page = 1, limit = 20 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;

        let sql = `
            SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                   pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                   (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags
                   ${userId ? `, (SELECT COUNT(*) FROM social_likes WHERE post_id = p.id AND user_id = '${userId}') as is_liked` : ''}
                   ${userId ? `, (SELECT COUNT(*) FROM social_bookmarks WHERE post_id = p.id AND user_id = '${userId}') as is_collected` : ''}
            FROM social_posts p
            LEFT JOIN users u ON p.user_id = u.id
            LEFT JOIN pets pr ON p.pet_id = pr.id
            WHERE p.status = 1
        `;
        const params = [];

        // 根据类型筛选 - following 类型需要特殊处理
        if (type === 'following' && userId) {
            // 关注的人发的帖子
            sql += ` AND p.user_id IN (
                SELECT following_id FROM social_follows WHERE follower_id = ? AND status = 1
            ) AND p.visibility = 'public'`;
            params.push(userId);
            sql += ' ORDER BY p.created_at DESC';
        } else {
            // 根据可见性过滤帖子
            if (userId) {
                sql += ` AND (
                    p.visibility = 'public'
                    OR p.user_id = ?
                    OR (p.visibility = 'followers' AND EXISTS (
                        SELECT 1 FROM social_follows f
                        WHERE f.follower_id = ? AND f.following_id = p.user_id AND f.status = 1
                    ))
                )`;
                params.push(userId, userId);
            } else {
                sql += ` AND p.visibility = 'public'`;
            }

            // 根据类型筛选排序
            if (type === 'hot') {
                // 热门排序：点赞*1 + 评论*2 + 分享*3，新帖子有轻微时间衰减优势
                sql += ' ORDER BY (p.likes_count * 1 + p.comments_count * 2 + p.shares_count * 3) * POW(0.995, TIMESTAMPDIFF(HOUR, p.created_at, NOW())) DESC, p.created_at DESC';
            } else {
                sql += ' ORDER BY p.is_top DESC, p.created_at DESC';
            }
        }

        sql += ' LIMIT ? OFFSET ?';
        params.push(limitNum, offset);

        const posts = await db.query(sql, params);

        // 格式化帖子数据
        const formattedPosts = posts.map(post => ({
            ...post,
            images: safeJsonParse(post.images, []),
            tags: Array.isArray(post.tags) ? post.tags : (post.tags ? post.tags.split(',').filter(Boolean) : []),
            text_style: safeJsonParse(post.text_style, {}),
            user: {
                id: post.user_id,
                username: post.username,
                avatar: post.user_avatar || '',
                petname: post.user_petname || ''
            },
            pet: post.pet_id ? {
                id: post.pet_id,
                name: post.pet_name || '',
                avatar: post.pet_avatar || '',
                type: post.pet_type || ''
            } : null,
            location: post.location || '',
            latitude: post.latitude || null,
            longitude: post.longitude || null,
            is_liked: userId ? (post.is_liked > 0) : false,
            is_collected: userId ? (post.is_collected > 0) : false
        }));

        // 获取总数（与可见性过滤保持一致）
        let countSql = 'SELECT COUNT(*) as total FROM social_posts WHERE status = 1';
        if (type === 'following' && userId) {
            countSql += ` AND user_id IN (
                SELECT following_id FROM social_follows WHERE follower_id = ? AND status = 1
            )`;
            const countResult = await db.query(countSql, [userId]);
            total = countResult[0]?.total || 0;
        } else if (userId) {
            countSql += ` AND (
                visibility = 'public'
                OR user_id = ?
                OR (visibility = 'followers' AND EXISTS (
                    SELECT 1 FROM social_follows f
                    WHERE f.follower_id = ? AND f.following_id = user_id AND f.status = 1
                ))
            )`;
            const countResult = await db.query(countSql, [userId, userId]);
            total = countResult[0]?.total || 0;
        } else {
            countSql += ` AND visibility = 'public'`;
            const countResult = await db.query(countSql);
            total = countResult[0]?.total || 0;
        }

        sendJson(res, 200, { success: true, posts: formattedPosts, total, page: parseInt(page), limit: parseInt(limit) });
    } catch (err) {
        console.error('[Social] 获取帖子列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取用户帖子
async function handleGetUserPosts(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, username, currentUserId, page = 1, limit = 20 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;

        if (!userId && !username) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        let sql = `
            SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                   pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                   (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags
            FROM social_posts p
            LEFT JOIN users u ON p.user_id = u.id
            LEFT JOIN pets pr ON p.pet_id = pr.id
            WHERE p.status = 1 AND p.user_id = ?
        `;
        const params = [userId];

        // 如果不是查看自己的页面，只能看到公开帖子
        // 如果是查看自己的页面，可以看到所有帖子
        if (!currentUserId || String(currentUserId) !== String(userId)) {
            sql += ` AND p.visibility = 'public'`;
        } else {
            // 查看自己的帖子，可以看到所有帖子（包括私密和仅粉丝可见的）
            sql += ` AND (p.visibility = 'public' OR p.visibility = 'followers' OR p.visibility = 'private')`;
        }

        sql += ` ORDER BY p.created_at DESC LIMIT ? OFFSET ?`;
        params.push(limitNum, offset);

        const posts = await db.query(sql, params);

        const formattedPosts = posts.map(post => ({
            ...post,
            images: post.images ? JSON.parse(post.images) : [],
            tags: post.tags ? post.tags.split(',') : [],
            text_style: safeJsonParse(post.text_style, {}),
            user: {
                id: post.user_id,
                username: post.username,
                avatar: post.user_avatar || '',
                petname: post.user_petname || ''
            },
            pet: post.pet_id ? {
                id: post.pet_id,
                name: post.pet_name || '',
                avatar: post.pet_avatar || '',
                type: post.pet_type || ''
            } : null
        }));

        sendJson(res, 200, { success: true, posts: formattedPosts });
    } catch (err) {
        console.error('[Social] 获取用户帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取单个帖子
async function handleGetPost(req, res, postId) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId: currentUserId } = query;

        const sql = `
            SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                   pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                   (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags
            FROM social_posts p
            LEFT JOIN users u ON p.user_id = u.id
            LEFT JOIN pets pr ON p.pet_id = pr.id
            WHERE p.id = ? AND p.status = 1
        `;

        const posts = await db.query(sql, [postId]);
        if (posts.length === 0) {
            return sendJson(res, 404, { success: false, message: '帖子不存在' });
        }

        const post = posts[0];

        // 检查可见性
        if (post.visibility === 'private') {
            // 私密帖子：只有作者本人可见
            if (!currentUserId || String(currentUserId) !== String(post.user_id)) {
                return sendJson(res, 404, { success: false, message: '帖子不存在' });
            }
        } else if (post.visibility === 'followers') {
            // 仅粉丝可见：作者本人或关注作者的用户可见
            if (!currentUserId || String(currentUserId) === String(post.user_id)) {
                // 作者本人，可以查看
            } else {
                // 检查是否关注了作者
                const follow = await db.query(
                    'SELECT id FROM social_follows WHERE follower_id = ? AND following_id = ? AND status = 1',
                    [currentUserId, post.user_id]
                );
                if (follow.length === 0) {
                    return sendJson(res, 404, { success: false, message: '帖子不存在' });
                }
            }
        }

        const formattedPost = {
            ...post,
            images: post.images ? JSON.parse(post.images) : [],
            tags: post.tags ? post.tags.split(',') : [],
            text_style: post.text_style ? JSON.parse(post.text_style) : {},
            user: {
                id: post.user_id,
                username: post.username,
                avatar: post.user_avatar || '',
                petname: post.user_petname || ''
            },
            pet: post.pet_id ? {
                id: post.pet_id,
                name: post.pet_name || '',
                avatar: post.pet_avatar || '',
                type: post.pet_type || ''
            } : null
        };

        sendJson(res, 200, { success: true, post: formattedPost });
    } catch (err) {
        console.error('[Social] 获取帖子详情失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 更新帖子
async function handleUpdatePost(req, res, postId) {
    try {
        const body = await parseBody(req);
        const { userId, content, visibility, location } = body;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        const posts = await db.query('SELECT user_id FROM social_posts WHERE id = ?', [postId]);
        if (posts.length === 0) {
            return sendJson(res, 404, { success: false, message: '帖子不存在' });
        }
        if (posts[0].user_id !== userId) {
            return sendJson(res, 403, { success: false, message: '无权限修改' });
        }

        const updates = [];
        const params = [];
        if (typeof content === 'string') { updates.push('content = ?'); params.push(content); }
        if (typeof visibility === 'string') {
            const allowed = ['public', 'private', 'followers'];
            if (!allowed.includes(visibility)) {
                return sendJson(res, 400, { success: false, message: '可见性参数无效' });
            }
            updates.push('visibility = ?');
            params.push(visibility);
        }
        if (typeof location === 'string') { updates.push('location = ?'); params.push(location); }

        if (updates.length === 0) {
            return sendJson(res, 400, { success: false, message: '没有可更新的内容' });
        }

        params.push(postId);
        await db.query(`UPDATE social_posts SET ${updates.join(', ')} WHERE id = ?`, params);
        sendJson(res, 200, { success: true, message: '修改成功' });
    } catch (err) {
        console.error('[Social] 更新帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 删除帖子
async function handleDeletePost(req, res, postId) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        // 检查帖子是否存在且属于该用户
        const posts = await db.query('SELECT user_id FROM social_posts WHERE id = ?', [postId]);
        if (posts.length === 0) {
            return sendJson(res, 404, { success: false, message: '帖子不存在' });
        }
        if (posts[0].user_id !== userId) {
            return sendJson(res, 403, { success: false, message: '无权限删除' });
        }

        // 软删除
        await db.query('UPDATE social_posts SET status = 0 WHERE id = ?', [postId]);

        sendJson(res, 200, { success: true, message: '删除成功' });
    } catch (err) {
        console.error('[Social] 删除帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 点赞 API ====================

// 点赞/取消点赞
async function handleToggleLike(req, res) {
    try {
        const body = await parseBody(req);
        const { postId, userId, username } = body;

        if (!postId || !userId || !username) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        // 检查是否已点赞
        const existing = await db.query(
            'SELECT id FROM social_likes WHERE post_id = ? AND user_id = ?',
            [postId, userId]
        );

        let liked = false;

        if (existing.length > 0) {
            // 取消点赞
            await db.query('DELETE FROM social_likes WHERE post_id = ? AND user_id = ?', [postId, userId]);
            await db.query('UPDATE social_posts SET likes_count = likes_count - 1 WHERE id = ?', [postId]);
            liked = false;
        } else {
            // 点赞
            const likeId = generateId('like_');
            await db.query(
                'INSERT INTO social_likes (id, post_id, user_id, username) VALUES (?, ?, ?, ?)',
                [likeId, postId, userId, username]
            );
            await db.query('UPDATE social_posts SET likes_count = likes_count + 1 WHERE id = ?', [postId]);

            // 发送通知
            const posts = await db.query('SELECT user_id, username FROM social_posts WHERE id = ?', [postId]);
            if (posts.length > 0 && posts[0].user_id !== userId) {
                await db.query(
                    `INSERT INTO social_notifications (id, user_id, type, title, content, post_id, from_user_id, from_username)
                     VALUES (?, ?, 'like', '收到点赞', CONCAT(?, ' 赞了你的动态'), ?, ?, ?)`,
                    [generateId('notif_'), posts[0].user_id, username, postId, userId, username]
                );
            }
            liked = true;
        }

        const countResult = await db.query('SELECT likes_count FROM social_posts WHERE id = ?', [postId]);
        const likesCount = countResult[0]?.likes_count || 0;

        sendJson(res, 200, { success: true, liked, likesCount });
    } catch (err) {
        console.error('[Social] 点赞失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 检查用户是否点赞
// 收藏/书签
async function handleToggleCollect(req, res) {
    try {
        const body = await parseBody(req);
        const { postId, userId, username } = body;
        if (!postId || !userId || !username) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }
        const existing = await db.query(
            'SELECT id FROM social_bookmarks WHERE post_id = ? AND user_id = ?',
            [postId, userId]
        );
        let collected = false;
        if (existing.length > 0) {
            await db.query('DELETE FROM social_bookmarks WHERE post_id = ? AND user_id = ?', [postId, userId]);
            await db.query('UPDATE social_posts SET collects_count = collects_count - 1 WHERE id = ?', [postId]);
            collected = false;
        } else {
            const bookmarkId = generateId('bm_');
            await db.query(
                'INSERT INTO social_bookmarks (id, post_id, user_id, username) VALUES (?, ?, ?, ?)',
                [bookmarkId, postId, userId, username]
            );
            await db.query('UPDATE social_posts SET collects_count = collects_count + 1 WHERE id = ?', [postId]);
            collected = true;
        }
        const countResult = await db.query('SELECT collects_count FROM social_posts WHERE id = ?', [postId]);
        sendJson(res, 200, { success: true, collected, count: countResult[0]?.collects_count || 0 });
    } catch (err) {
        console.error('[Social] 收藏操作失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

async function handleGetBookmarks(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 20 } = query;
        if (!userId) return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;
        const posts = await db.query(
            `SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                    pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                    (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags,
                    1 as is_collected
             FROM social_bookmarks b
             JOIN social_posts p ON b.post_id = p.id
             LEFT JOIN users u ON p.user_id = u.id
             LEFT JOIN pets pr ON p.pet_id = pr.id
             WHERE b.user_id = ? AND p.status = 1
             ORDER BY b.created_at DESC
             LIMIT ? OFFSET ?`,
            [userId, limitNum, offset]
        );
        const formattedPosts = posts.map(post => ({
            ...post,
            images: safeJsonParse(post.images, []),
            tags: Array.isArray(post.tags) ? post.tags : (post.tags ? post.tags.split(',').filter(Boolean) : []),
            text_style: safeJsonParse(post.text_style, {}),
            user: { id: post.user_id, username: post.username, avatar: post.user_avatar || '', petname: post.user_petname || '' },
            pet: post.pet_id ? { id: post.pet_id, name: post.pet_name || '', avatar: post.pet_avatar || '', type: post.pet_type || '' } : null,
            location: post.location || '',
            is_collected: true
        }));
        sendJson(res, 200, { success: true, posts: formattedPosts });
    } catch (err) {
        console.error('[Social] 获取收藏列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

async function handleCheckLike(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { postId, userId } = query;

        if (!postId || !userId) {
            return sendJson(res, 400, { success: false, message: '缺少参数' });
        }

        const existing = await db.query(
            'SELECT id FROM social_likes WHERE post_id = ? AND user_id = ?',
            [postId, userId]
        );

        sendJson(res, 200, { success: true, liked: existing.length > 0 });
    } catch (err) {
        console.error('[Social] 检查点赞失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取帖子点赞列表
async function handleGetLikes(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { postId, page = 1, limit = 50 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        const likes = await db.query(
            `SELECT l.*, u.avatar as user_avatar 
             FROM social_likes l 
             LEFT JOIN users u ON l.user_id = u.id 
             WHERE l.post_id = ? 
             ORDER BY l.created_at DESC 
             LIMIT ? OFFSET ?`,
            [postId, limitNum, offset]
        );

        sendJson(res, 200, { success: true, likes });
    } catch (err) {
        console.error('[Social] 获取点赞列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取用户点赞的帖子列表
async function handleGetUserLikedPosts(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 20 } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;

        const posts = await db.query(`
            SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                   pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                   (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags,
                   1 as is_liked, 0 as is_collected,
                   l.created_at as liked_at
            FROM social_likes l
            INNER JOIN social_posts p ON l.post_id = p.id
            LEFT JOIN users u ON p.user_id = u.id
            LEFT JOIN pets pr ON p.pet_id = pr.id
            WHERE l.user_id = ? AND p.status = 1 AND p.visibility = 'public'
            ORDER BY l.created_at DESC
            LIMIT ? OFFSET ?
        `, [userId, limitNum, offset]);

        const formattedPosts = posts.map(post => ({
            ...post,
            images: safeJsonParse(post.images, []),
            tags: Array.isArray(post.tags) ? post.tags : (post.tags ? post.tags.split(',').filter(Boolean) : []),
            text_style: safeJsonParse(post.text_style, {}),
            user: {
                id: post.user_id,
                username: post.username,
                avatar: post.user_avatar || '',
                petname: post.user_petname || ''
            },
            pet: post.pet_id ? {
                id: post.pet_id,
                name: post.pet_name || '',
                avatar: post.pet_avatar || '',
                type: post.pet_type || ''
            } : null,
            liked_at: post.liked_at
        }));

        const countResult = await db.query(`
            SELECT COUNT(*) as total FROM social_likes l
            INNER JOIN social_posts p ON l.post_id = p.id
            WHERE l.user_id = ? AND p.status = 1 AND p.visibility = 'public'
        `, [userId]);

        const total = countResult[0]?.total || 0;

        sendJson(res, 200, { success: true, posts: formattedPosts, total, page: pageNum, limit: limitNum });
    } catch (err) {
        console.error('[Social] 获取用户点赞帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取用户的评论列表
async function handleGetUserComments(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 20 } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;

        const comments = await db.query(`
            SELECT c.*, u.avatar as user_avatar, u.petname as user_petname,
                   p.content as post_content, p.images as post_images, p.user_id as post_author_id,
                   p.username as post_author_name,
                   (SELECT COUNT(*) FROM social_comments WHERE post_id = c.post_id AND parent_id IS NULL AND (status = 1 OR status IS NULL) AND (is_deleted = 0 OR is_deleted IS NULL)) as post_comments_count
            FROM social_comments c
            LEFT JOIN users u ON c.user_id = u.id
            INNER JOIN social_posts p ON c.post_id = p.id
            WHERE c.user_id = ? AND c.status = 1 AND (c.is_deleted = 0 OR c.is_deleted IS NULL)
            ORDER BY c.created_at DESC
            LIMIT ? OFFSET ?
        `, [userId, limitNum, offset]);

        const formattedComments = comments.map(comment => ({
            id: comment.id,
            post_id: comment.post_id,
            parent_id: comment.parent_id,
            user_id: comment.user_id,
            username: comment.username,
            user_avatar: comment.user_avatar || '',
            user_petname: comment.user_petname || '',
            content: comment.content,
            reply_to_username: comment.reply_to_username,
            likes_count: comment.likes_count,
            reply_count: comment.reply_count,
            created_at: comment.created_at,
            post: {
                content: comment.post_content || '',
                images: safeJsonParse(comment.post_images, []).slice(0, 1),
                author_id: comment.post_author_id,
                author_name: comment.post_author_name,
                comments_count: comment.post_comments_count
            }
        }));

        const countResult = await db.query(`
            SELECT COUNT(*) as total FROM social_comments c
            INNER JOIN social_posts p ON c.post_id = p.id
            WHERE c.user_id = ? AND c.status = 1 AND (c.is_deleted = 0 OR c.is_deleted IS NULL)
        `, [userId]);

        const total = countResult[0]?.total || 0;

        sendJson(res, 200, { success: true, comments: formattedComments, total, page: pageNum, limit: limitNum });
    } catch (err) {
        console.error('[Social] 获取用户评论失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 评论 API ====================

// 添加评论
async function handleAddComment(req, res) {
    try {
        const body = await parseBody(req);
        const { postId, userId, username, content, parentId, replyToUsername } = body;

        if (!postId || !userId || !username || !content) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        const commentId = generateId('cmt_');

        // 获取顶级评论ID（用于通知）
        let topParentId = null;
        if (parentId) {
            const parentComment = await db.query('SELECT parent_id FROM social_comments WHERE id = ?', [parentId]);
            topParentId = parentComment.length > 0 && parentComment[0].parent_id ? parentComment[0].parent_id : parentId;
        }

        await db.query(
            `INSERT INTO social_comments (id, post_id, parent_id, user_id, username, content, reply_to_username)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [commentId, postId, parentId || null, userId, username, content, replyToUsername || null]
        );

        // 更新评论数
        await db.query('UPDATE social_posts SET comments_count = comments_count + 1 WHERE id = ?', [postId]);

        // 如果是回复，更新父评论回复数
        if (parentId) {
            await db.query('UPDATE social_comments SET reply_count = reply_count + 1 WHERE id = ?', [parentId]);
        }

        // 发送通知给帖子作者
        const posts = await db.query('SELECT user_id, username FROM social_posts WHERE id = ?', [postId]);
        if (posts.length > 0 && posts[0].user_id !== userId) {
            const notifType = parentId ? 'reply' : 'comment';
            await db.query(
                `INSERT INTO social_notifications (id, user_id, type, title, content, post_id, comment_id, from_user_id, from_username)
                 VALUES (?, ?, ?, ?, CONCAT(?, ' ', ?, '了你的动态'), ?, ?, ?, ?)`,
                [generateId('notif_'), posts[0].user_id, notifType, '收到评论', username, notifType === 'reply' ? '回复' : '评论', postId, commentId, userId, username]
            );
        }

        // 如果是回复，额外通知被回复的人（如果不是帖子作者）
        if (parentId && replyToUsername) {
            const parentComment = await db.query('SELECT user_id FROM social_comments WHERE id = ?', [parentId]);
            if (parentComment.length > 0 && parentComment[0].user_id !== userId && parentComment[0].user_id !== posts[0]?.user_id) {
                await db.query(
                    `INSERT INTO social_notifications (id, user_id, type, title, content, post_id, comment_id, from_user_id, from_username)
                     VALUES (?, ?, 'reply', '收到回复', CONCAT(?, ' 回复了你'), ?, ?, ?, ?)`,
                    [generateId('notif_'), parentComment[0].user_id, username, postId, commentId, userId, username]
                );
            }
        }

        const comment = {
            id: commentId,
            post_id: postId,
            parent_id: parentId,
            user_id: userId,
            username,
            content,
            reply_to_username: replyToUsername || null,
            likes_count: 0,
            reply_count: 0,
            created_at: new Date().toISOString()
        };

        sendJson(res, 200, { success: true, comment, message: '评论成功' });
    } catch (err) {
        console.error('[Social] 添加评论失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取评论列表
async function handleGetComments(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { postId, sort = 'latest', page = 1, limit = 50 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        // 根据排序方式确定ORDER BY子句
        let orderBy = 'c.created_at DESC';
        if (sort === 'likes') {
            orderBy = 'c.likes_count DESC, c.created_at DESC';
        }

        // 获取顶级评论（排除已删除的）
        const comments = await db.query(
            `SELECT c.*, u.avatar as user_avatar, pr.avatar as pet_avatar
             FROM social_comments c
             LEFT JOIN users u ON c.user_id = u.id
             LEFT JOIN pets pr ON c.user_id = pr.user_id AND pr.is_primary = 1
             WHERE c.post_id = ? AND c.parent_id IS NULL AND (c.status = 1 OR c.status IS NULL) AND (c.is_deleted = 0 OR c.is_deleted IS NULL)
             ORDER BY ${orderBy}
             LIMIT ? OFFSET ?`,
            [postId, limitNum, offset]
        );

        // 获取每条评论的回复（排除已删除的）
        for (const comment of comments) {
            const replies = await db.query(
                `SELECT c.*, u.avatar as user_avatar, pr.avatar as pet_avatar
                 FROM social_comments c
                 LEFT JOIN users u ON c.user_id = u.id
                 LEFT JOIN pets pr ON c.user_id = pr.user_id AND pr.is_primary = 1
                 WHERE c.parent_id = ? AND (c.status = 1 OR c.status IS NULL) AND (c.is_deleted = 0 OR c.is_deleted IS NULL)
                 ORDER BY c.created_at ASC
                 LIMIT 20`,
                [comment.id]
            );
            comment.replies = replies;
        }

        // 获取总数（排除已删除的）
        const countResult = await db.query(
            'SELECT COUNT(*) as total FROM social_comments WHERE post_id = ? AND parent_id IS NULL AND (status = 1 OR status IS NULL) AND (is_deleted = 0 OR is_deleted IS NULL)',
            [postId]
        );

        sendJson(res, 200, { 
            success: true, 
            comments, 
            total: countResult[0]?.total || 0,
            page: parseInt(page)
        });
    } catch (err) {
        console.error('[Social] 获取评论失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 删除评论（包含所有子回复）
async function handleDeleteComment(req, res, commentId) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        const comments = await db.query('SELECT user_id, post_id, parent_id FROM social_comments WHERE id = ? AND (status = 1 OR is_deleted = 0 OR is_deleted IS NULL)', [commentId]);
        if (comments.length === 0) {
            return sendJson(res, 404, { success: false, message: '评论不存在' });
        }
        if (String(comments[0].user_id) !== String(userId)) {
            return sendJson(res, 403, { success: false, message: '无权限删除' });
        }

        const postId = comments[0].post_id;
        const parentId = comments[0].parent_id;

        // 递归获取所有要删除的评论ID（包括多层子回复）
        async function getAllDescendantIds(commentId) {
            const ids = [commentId];
            const directChildren = await db.query(
                'SELECT id FROM social_comments WHERE parent_id = ?',
                [commentId]
            );
            for (const child of directChildren) {
                const childIds = await getAllDescendantIds(child.id);
                ids.push(...childIds);
            }
            return ids;
        }

        const allIdsToDelete = await getAllDescendantIds(commentId);
        const deleteCount = allIdsToDelete.length;

        // 软删除所有评论（包括所有层级的子回复）
        const placeholders = allIdsToDelete.map(() => '?').join(',');
        await db.query(`UPDATE social_comments SET is_deleted = 1 WHERE id IN (${placeholders})`, allIdsToDelete);

        // 更新帖子评论数（减少所有评论数量）
        await db.query('UPDATE social_posts SET comments_count = GREATEST(0, comments_count - ?) WHERE id = ?', [deleteCount, postId]);

        // 如果有父评论，更新父评论的回复数（减少所有子回复数量）
        if (parentId) {
            await db.query('UPDATE social_comments SET reply_count = GREATEST(0, reply_count - ?) WHERE id = ?', [deleteCount, parentId]);
        }

        sendJson(res, 200, { success: true, message: '删除成功', deletedCount: deleteCount, deletedIds: allIdsToDelete });
    } catch (err) {
        console.error('[Social] 删除评论失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 评论点赞/取消点赞
async function handleToggleCommentLike(req, res) {
    try {
        const body = await parseBody(req);
        const { commentId, userId, username } = body;

        if (!commentId || !userId || !username) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        // 检查是否已点赞
        const existing = await db.query(
            'SELECT id FROM social_comment_likes WHERE comment_id = ? AND user_id = ?',
            [commentId, userId]
        );

        let liked = false;

        if (existing.length > 0) {
            // 取消点赞
            await db.query('DELETE FROM social_comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
            await db.query('UPDATE social_comments SET likes_count = likes_count - 1 WHERE id = ?', [commentId]);
            liked = false;
        } else {
            // 点赞
            const likeId = generateId('clike_');
            await db.query(
                'INSERT INTO social_comment_likes (id, comment_id, user_id, username) VALUES (?, ?, ?, ?)',
                [likeId, commentId, userId, username]
            );
            await db.query('UPDATE social_comments SET likes_count = likes_count + 1 WHERE id = ?', [commentId]);

            // 发送通知
            const comments = await db.query('SELECT user_id, username, content FROM social_comments WHERE id = ?', [commentId]);
            if (comments.length > 0 && comments[0].user_id !== userId) {
                await db.query(
                    `INSERT INTO social_notifications (id, user_id, type, title, content, from_user_id, from_username)
                     VALUES (?, ?, 'like', '评论被赞', CONCAT(?, ' 赞了你的评论'), ?, ?)`,
                    [generateId('notif_'), comments[0].user_id, username, userId, username]
                );
            }
            liked = true;
        }

        const countResult = await db.query('SELECT likes_count FROM social_comments WHERE id = ?', [commentId]);
        const likesCount = countResult[0]?.likes_count || 0;

        sendJson(res, 200, { success: true, liked, likesCount });
    } catch (err) {
        console.error('[Social] 评论点赞失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 检查用户是否点赞某评论
async function handleCheckCommentLike(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { commentId, userId } = query;

        if (!commentId || !userId) {
            return sendJson(res, 400, { success: false, message: '缺少参数' });
        }

        const existing = await db.query(
            'SELECT id FROM social_comment_likes WHERE comment_id = ? AND user_id = ?',
            [commentId, userId]
        );

        sendJson(res, 200, { success: true, liked: existing.length > 0 });
    } catch (err) {
        console.error('[Social] 检查评论点赞失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 关注 API ====================

// 关注/取消关注
async function handleToggleFollow(req, res) {
    try {
        const body = await parseBody(req);
        const { followerId, followerName, followingId, followingName } = body;

        if (!followerId || !followingId) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        if (followerId === followingId) {
            return sendJson(res, 400, { success: false, message: '不能关注自己' });
        }

        // 查询是否存在任何状态的关注记录（包括已取消的）
        const existing = await db.query(
            'SELECT id, status FROM social_follows WHERE follower_id = ? AND following_id = ?',
            [followerId, followingId]
        );

        let followed = false;

        if (existing.length > 0 && existing[0].status === 1) {
            // 取消关注
            await db.query(
                'UPDATE social_follows SET status = 0 WHERE follower_id = ? AND following_id = ?',
                [followerId, followingId]
            );
            followed = false;
        } else if (existing.length > 0 && existing[0].status === 0) {
            // 重新关注（更新状态）
            await db.query(
                'UPDATE social_follows SET status = 1 WHERE follower_id = ? AND following_id = ?',
                [followerId, followingId]
            );

            // 发送通知
            await db.query(
                `INSERT INTO social_notifications (id, user_id, type, title, content, from_user_id, from_username)
                 VALUES (?, ?, 'follow', '新粉丝', CONCAT(?, ' 关注了你'), ?, ?)`,
                [generateId('notif_'), followingId, followerName, followerId, followerName]
            );

            followed = true;
        } else {
            // 新关注
            const followId = generateId('follow_');
            await db.query(
                `INSERT INTO social_follows (id, follower_id, follower_name, following_id, following_name) 
                 VALUES (?, ?, ?, ?, ?)`,
                [followId, followerId, followerName, followingId, followingName]
            );

            // 发送通知
            await db.query(
                `INSERT INTO social_notifications (id, user_id, type, title, content, from_user_id, from_username)
                 VALUES (?, ?, 'follow', '新粉丝', CONCAT(?, ' 关注了你'), ?, ?)`,
                [generateId('notif_'), followingId, followerName, followerId, followerName]
            );

            followed = true;
        }

        // 获取关注数和粉丝数
        const followingCount = await db.query(
            'SELECT COUNT(*) as count FROM social_follows WHERE follower_id = ? AND status = 1',
            [followingId]
        );
        const followersCount = await db.query(
            'SELECT COUNT(*) as count FROM social_follows WHERE following_id = ? AND status = 1',
            [followingId]
        );

        sendJson(res, 200, { 
            success: true, 
            followed, 
            followingCount: followingCount[0]?.count || 0,
            followersCount: followersCount[0]?.count || 0
        });
    } catch (err) {
        console.error('[Social] 关注失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 检查是否关注
async function handleCheckFollow(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { followerId, followingId } = query;

        const existing = await db.query(
            'SELECT id FROM social_follows WHERE follower_id = ? AND following_id = ? AND status = 1',
            [followerId, followingId]
        );

        sendJson(res, 200, { success: true, followed: existing.length > 0 });
    } catch (err) {
        console.error('[Social] 检查关注失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取用户关注列表
async function handleGetFollowing(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 50 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        const following = await db.query(
            `SELECT f.*, u.avatar, u.petname,
                    (SELECT COUNT(*) FROM social_follows WHERE following_id = f.following_id AND status = 1) as followers_count
             FROM social_follows f
             LEFT JOIN users u ON f.following_id = u.id
             WHERE f.follower_id = ? AND f.status = 1
             ORDER BY f.created_at DESC
             LIMIT ? OFFSET ?`,
            [userId, limitNum, offset]
        );

        sendJson(res, 200, { success: true, following });
    } catch (err) {
        console.error('[Social] 获取关注列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取用户粉丝列表
async function handleGetFollowers(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 50 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        const followers = await db.query(
            `SELECT f.*, u.avatar, u.petname,
                    (SELECT COUNT(*) FROM social_follows WHERE following_id = f.follower_id AND status = 1) as following_count
             FROM social_follows f
             LEFT JOIN users u ON f.follower_id = u.id
             WHERE f.following_id = ? AND f.status = 1
             ORDER BY f.created_at DESC
             LIMIT ? OFFSET ?`,
            [userId, limitNum, offset]
        );

        sendJson(res, 200, { success: true, followers });
    } catch (err) {
        console.error('[Social] 获取粉丝列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 私信 API ====================

// 发送私信
async function handleSendMessage(req, res) {
    try {
        const body = await parseBody(req);
        const { senderId, senderName, receiverId, receiverName, content, type = 'text' } = body;

        if (!senderId || !senderName || !receiverId || !content) {
            return sendJson(res, 400, { success: false, message: '缺少必要参数' });
        }

        const messageId = generateId('msg_');
        const conversationId = getConversationId(senderId, receiverId);

        await db.query(
            `INSERT INTO social_messages (id, conversation_id, sender_id, sender_name, receiver_id, receiver_name, content, type) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [messageId, conversationId, senderId, senderName, receiverId, receiverName, content, type]
        );

        // 发送通知
        await db.query(
            `INSERT INTO social_notifications (id, user_id, type, title, content, from_user_id, from_username)
             VALUES (?, ?, 'message', '新私信', CONCAT(?, ' 给你发了一条私信'), ?, ?)`,
            [generateId('notif_'), receiverId, senderName, senderId, senderName]
        );

        const message = {
            id: messageId,
            conversation_id: conversationId,
            sender_id: senderId,
            sender_name: senderName,
            receiver_id: receiverId,
            receiver_name: receiverName,
            content,
            type,
            is_read: 0,
            created_at: new Date().toISOString()
        };

        sendJson(res, 200, { success: true, message });
    } catch (err) {
        console.error('[Social] 发送私信失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取会话列表
async function handleGetConversations(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        // 获取用户的所有会话（每个会话取最后一条消息）
        const conversations = await db.query(
            `SELECT m.*,
                    CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END as other_user_id,
                    CASE WHEN m.sender_id = ? THEN m.receiver_name ELSE m.sender_name END as other_user_name,
                    u.avatar as other_user_avatar,
                    (SELECT COUNT(*) FROM social_messages WHERE conversation_id = m.conversation_id AND receiver_id = ? AND is_read = 0) as unread_count
             FROM social_messages m
             LEFT JOIN users u ON CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END = u.id
             WHERE (m.sender_id = ? OR m.receiver_id = ?)
               AND m.id IN (
                   SELECT MAX(id) FROM social_messages 
                   WHERE sender_id = ? OR receiver_id = ?
                   GROUP BY conversation_id
               )
             ORDER BY m.created_at DESC
             LIMIT 50`,
            [userId, userId, userId, userId, userId, userId, userId, userId]
        );

        sendJson(res, 200, { success: true, conversations });
    } catch (err) {
        console.error('[Social] 获取会话列表失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取会话消息
async function handleGetMessages(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { conversationId, userId, page = 1, limit = 50 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        const messages = await db.query(
            `SELECT * FROM social_messages 
             WHERE conversation_id = ? 
             ORDER BY created_at DESC 
             LIMIT ? OFFSET ?`,
            [conversationId, limitNum, offset]
        );

        // 标记消息为已读
        if (userId) {
            await db.query(
                'UPDATE social_messages SET is_read = 1 WHERE conversation_id = ? AND receiver_id = ? AND is_read = 0',
                [conversationId, userId]
            );
        }

        sendJson(res, 200, { success: true, messages: messages.reverse() });
    } catch (err) {
        console.error('[Social] 获取消息失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 通知 API ====================

// 获取通知列表
async function handleGetNotifications(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, page = 1, limit = 50, unreadOnly = false } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 50;
        const offset = (pageNum - 1) * limitNum;

        let sql = `
            SELECT n.*, p.content as post_content, p.images as post_images
            FROM social_notifications n
            LEFT JOIN social_posts p ON n.post_id = p.id
            WHERE n.user_id = ?
        `;
        const params = [userId];

        if (unreadOnly === 'true') {
            sql += ' AND n.is_read = 0';
        }

        sql += ' ORDER BY n.created_at DESC LIMIT ? OFFSET ?';
        params.push(limitNum, offset);

        const notifications = await db.query(sql, params);

        // 格式化通知
        const formatted = notifications.map(n => ({
            ...n,
            post: n.post_id ? {
                content: n.post_content ? (n.post_content.length > 50 ? n.post_content.substring(0, 50) + '...' : n.post_content) : '',
                image: n.post_images ? JSON.parse(n.post_images)[0] : null
            } : null
        }));

        // 获取未读数
        const unreadResult = await db.query(
            'SELECT COUNT(*) as count FROM social_notifications WHERE user_id = ? AND is_read = 0',
            [userId]
        );

        sendJson(res, 200, { 
            success: true, 
            notifications: formatted, 
            unreadCount: unreadResult[0]?.count || 0 
        });
    } catch (err) {
        console.error('[Social] 获取通知失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 标记通知已读
async function handleReadNotification(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId, notificationId } = query;

        if (!userId || !notificationId) {
            return sendJson(res, 400, { success: false, message: '缺少参数' });
        }

        await db.query(
            'UPDATE social_notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
            [notificationId, userId]
        );

        sendJson(res, 200, { success: true });
    } catch (err) {
        console.error('[Social] 标记通知已读失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 标记所有通知已读
async function handleReadAllNotifications(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId } = query;

        await db.query(
            'UPDATE social_notifications SET is_read = 1 WHERE user_id = ?',
            [userId]
        );

        sendJson(res, 200, { success: true });
    } catch (err) {
        console.error('[Social] 标记全部已读失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 用户资料 API ====================

// 获取用户社交资料
async function handleGetUserProfile(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { userId } = query;

        if (!userId) {
            return sendJson(res, 400, { success: false, message: '缺少用户参数' });
        }

        // 获取用户信息
        const users = await db.query(
            'SELECT id, username, avatar, petname, created_at FROM users WHERE id = ?',
            [userId]
        );

        if (users.length === 0) {
            return sendJson(res, 404, { success: false, message: '用户不存在' });
        }

        const user = users[0];

        // 获取帖子数
        const postsCount = await db.query(
            'SELECT COUNT(*) as count FROM social_posts WHERE user_id = ? AND status = 1',
            [userId]
        );

        // 获取粉丝数
        const followersCount = await db.query(
            'SELECT COUNT(*) as count FROM social_follows WHERE following_id = ? AND status = 1',
            [userId]
        );

        // 获取关注数
        const followingCount = await db.query(
            'SELECT COUNT(*) as count FROM social_follows WHERE follower_id = ? AND status = 1',
            [userId]
        );

        // 获取获赞数
        const likesCount = await db.query(
            `SELECT SUM(p.likes_count) as total FROM social_posts p WHERE p.user_id = ? AND p.status = 1`,
            [userId]
        );

        // 获取主要宠物
        const pets = await db.query(
            'SELECT id, name, avatar, type FROM pets WHERE user_id = ? AND is_primary = 1',
            [userId]
        );

        sendJson(res, 200, {
            success: true,
            profile: {
                ...user,
                postsCount: postsCount[0]?.count || 0,
                followersCount: followersCount[0]?.count || 0,
                followingCount: followingCount[0]?.count || 0,
                likesCount: likesCount[0]?.total || 0,
                pet: pets[0] || null
            }
        });
    } catch (err) {
        console.error('[Social] 获取用户资料失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 搜索用户（通过ID或邮箱）
async function handleSearchUsers(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { keyword, excludeUserId, page = 1, limit = 20 } = query;

        if (!keyword || keyword.trim().length < 1) {
            return sendJson(res, 400, { success: false, message: '请输入搜索关键词' });
        }

        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;
        const searchKeyword = `%${keyword.trim()}%`;

        let sql = `
            SELECT id, username, avatar, petname, created_at
            FROM users
            WHERE (id LIKE ? OR username LIKE ? OR email LIKE ?)
        `;
        const params = [searchKeyword, searchKeyword, searchKeyword];

        // 排除当前用户
        if (excludeUserId) {
            sql += ' AND id != ?';
            params.push(excludeUserId);
        }

        sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
        params.push(limitNum, offset);

        const users = await db.query(sql, params);

        // 获取总数
        let countSql = `SELECT COUNT(*) as total FROM users WHERE (id LIKE ? OR username LIKE ? OR email LIKE ?)`;
        const countParams = [searchKeyword, searchKeyword, searchKeyword];
        if (excludeUserId) {
            countSql += ' AND id != ?';
            countParams.push(excludeUserId);
        }
        const countResult = await db.query(countSql, countParams);
        const total = countResult[0]?.total || 0;

        sendJson(res, 200, { success: true, users, total, page: pageNum, limit: limitNum });
    } catch (err) {
        console.error('[Social] 搜索用户失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// ==================== 话题 API ====================

// 获取热门话题
async function handleGetHotHashtags(req, res) {
    try {
        const hashtags = await db.query(
            'SELECT * FROM social_hashtags WHERE status = 1 ORDER BY posts_count DESC, followers_count DESC LIMIT 20'
        );

        sendJson(res, 200, { success: true, hashtags });
    } catch (err) {
        console.error('[Social] 获取热门话题失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 获取话题下的帖子
async function handleGetHashtagPosts(req, res) {
    try {
        const { query } = require('url').parse(req.url, true);
        const { tag, userId, page = 1, limit = 20 } = query;
        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 20;
        const offset = (pageNum - 1) * limitNum;

        if (!tag) {
            return sendJson(res, 400, { success: false, message: '缺少话题参数' });
        }

        // 根据可见性过滤帖子
        let visibilityFilter = `p.visibility = 'public'`;
        if (userId) {
            visibilityFilter = `(
                p.visibility = 'public'
                OR p.user_id = ?
                OR (p.visibility = 'followers' AND EXISTS (
                    SELECT 1 FROM social_follows f
                    WHERE f.follower_id = ? AND f.following_id = p.user_id AND f.status = 1
                ))
            )`;
        }

        let sql = `SELECT p.*, u.avatar as user_avatar, u.petname as user_petname,
                    pr.name as pet_name, pr.avatar as pet_avatar, pr.type as pet_type,
                    (SELECT GROUP_CONCAT(t.tag SEPARATOR ',') FROM social_post_tags t WHERE t.post_id = p.id) as tags
             FROM social_posts p
             LEFT JOIN users u ON p.user_id = u.id
             LEFT JOIN pets pr ON p.pet_id = pr.id
             LEFT JOIN social_post_tags pt ON p.id = pt.post_id
             WHERE pt.tag = ? AND p.status = 1 AND ${visibilityFilter}
             ORDER BY p.created_at DESC
             LIMIT ? OFFSET ?`;

        const params = userId ? [tag, userId, userId, limitNum, offset] : [tag, limitNum, offset];
        const posts = await db.query(sql, params);

        const formattedPosts = posts.map(post => ({
            ...post,
            images: post.images ? JSON.parse(post.images) : [],
            tags: post.tags ? post.tags.split(',') : [],
            user: {
                id: post.user_id,
                username: post.username,
                avatar: post.user_avatar || '',
                petname: post.user_petname || ''
            },
            pet: post.pet_id ? {
                id: post.pet_id,
                name: post.pet_name || '',
                avatar: post.pet_avatar || '',
                type: post.pet_type || ''
            } : null
        }));

        sendJson(res, 200, { success: true, posts: formattedPosts });
    } catch (err) {
        console.error('[Social] 获取话题帖子失败:', err);
        sendJson(res, 500, { success: false, message: '服务器错误' });
    }
}

// 辅助函数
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

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify(data));
}

module.exports = {
    // 帖子
    handleCreatePost,
    handleGetPosts,
    handleGetUserPosts,
    handleGetPost,
    handleUpdatePost,
    handleDeletePost,
    // 收藏
    handleToggleCollect,
    handleGetBookmarks,
    // 点赞
    handleToggleLike,
    handleCheckLike,
    handleGetLikes,
    handleGetUserLikedPosts,
    handleGetUserComments,
    // 评论
    handleAddComment,
    handleGetComments,
    handleDeleteComment,
    handleToggleCommentLike,
    handleCheckCommentLike,
    // 关注
    handleToggleFollow,
    handleCheckFollow,
    handleGetFollowing,
    handleGetFollowers,
    // 私信
    handleSendMessage,
    handleGetConversations,
    handleGetMessages,
    // 通知
    handleGetNotifications,
    handleReadNotification,
    handleReadAllNotifications,
    // 用户
    handleGetUserProfile,
    handleSearchUsers,
    // 话题
    handleGetHotHashtags,
    handleGetHashtagPosts
};
