/**
 * PetDigital 社交圈前端模块
 * 封装社交功能的API调用和UI交互
 */

const SocialModule = (function() {
    const API_BASE_URL = (function() {
        if (window.API_BASE_URL) return window.API_BASE_URL;
        if (['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
            return `http://localhost:${window.API_PORT || 3001}/api`;
        }
        return window.location.protocol + '//' + window.location.host + '/api';
    })();

    // 状态
    let currentUser = null;
    let socket = null;

    // ==================== 初始化 ====================
    function init() {
        checkAuth();
        setupSocket();
        return currentUser;
    }

    function checkAuth() {
        if (!Auth.isLoggedIn()) {
            console.warn('[Social] 用户未登录');
            return null;
        }
        currentUser = Auth.getUserData();
        return currentUser;
    }

    function getCurrentUser() {
        return currentUser || Auth.getUserData();
    }

    // ==================== WebSocket 连接 ====================
    function setupSocket() {
        // 如果需要实时功能，可以在这里初始化 Socket.io 连接
        // 当前版本先使用轮询
    }

    // ==================== 帖子 API ====================
    async function createPost(options) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const { content, images = [], visibility = 'public', location = '', tags = [] } = options;

        const res = await fetch(`${API_BASE_URL}/social/posts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: user.id,
                username: user.username,
                content,
                images,
                visibility,
                location,
                tags
            })
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function getPosts(options = {}) {
        const { type = 'latest', page = 1, limit = 20 } = options;
        const res = await fetch(`${API_BASE_URL}/social/posts?type=${type}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function getUserPosts(userId, options = {}) {
        const { page = 1, limit = 20 } = options;
        const res = await fetch(`${API_BASE_URL}/social/user/posts?userId=${userId}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function getPost(postId) {
        const res = await fetch(`${API_BASE_URL}/social/posts/${postId}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.post;
    }

    async function deletePost(postId) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/posts/${postId}?userId=${user.id}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    // ==================== 点赞 API ====================
    async function toggleLike(postId) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                postId,
                userId: user.id,
                username: user.username
            })
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function checkLike(postId) {
        const user = getCurrentUser();
        if (!user) return false;

        const res = await fetch(`${API_BASE_URL}/social/like/check?postId=${postId}&userId=${user.id}`);
        const data = await res.json();
        return data.liked || false;
    }

    async function getLikes(postId, page = 1, limit = 50) {
        const res = await fetch(`${API_BASE_URL}/social/likes?postId=${postId}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.likes;
    }

    // ==================== 评论 API ====================
    async function addComment(postId, content, parentId = null) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                postId,
                userId: user.id,
                username: user.username,
                content,
                parentId
            })
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function getComments(postId, page = 1, limit = 50) {
        const res = await fetch(`${API_BASE_URL}/social/comments?postId=${postId}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return { comments: data.comments, total: data.total };
    }

    async function deleteComment(commentId) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/comments/${commentId}?userId=${user.id}`, {
            method: 'DELETE'
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    // ==================== 关注 API ====================
    async function toggleFollow(userId, username) {
        const currentUserData = getCurrentUser();
        if (!currentUserData) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/follow`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                followerId: currentUserData.id,
                followerName: currentUserData.username,
                followingId: userId,
                followingName: username
            })
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function checkFollow(followerId, followingId) {
        const res = await fetch(`${API_BASE_URL}/social/follow/check?followerId=${followerId}&followingId=${followingId}`);
        const data = await res.json();
        return data.followed || false;
    }

    async function getFollowing(userId, page = 1, limit = 50) {
        const res = await fetch(`${API_BASE_URL}/social/following?userId=${userId}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.following;
    }

    async function getFollowers(userId, page = 1, limit = 50) {
        const res = await fetch(`${API_BASE_URL}/social/followers?userId=${userId}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.followers;
    }

    // ==================== 私信 API ====================
    async function sendMessage(receiverId, receiverName, content, type = 'text') {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/messages/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                senderId: user.id,
                senderName: user.username,
                receiverId,
                receiverName,
                content,
                type
            })
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    async function getConversations() {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/conversations?userId=${user.id}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.conversations;
    }

    async function getMessages(conversationId, page = 1, limit = 50) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/messages?conversationId=${conversationId}&userId=${user.id}&page=${page}&limit=${limit}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.messages;
    }

    // ==================== 通知 API ====================
    async function getNotifications(options = {}) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const { page = 1, limit = 50, unreadOnly = false } = options;
        const res = await fetch(`${API_BASE_URL}/social/notifications?userId=${user.id}&page=${page}&limit=${limit}&unreadOnly=${unreadOnly}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return { notifications: data.notifications, unreadCount: data.unreadCount };
    }

    async function markNotificationRead(notificationId) {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/notifications/read?userId=${user.id}&notificationId=${notificationId}`, {
            method: 'PUT'
        });
        const data = await res.json();
        return data;
    }

    async function markAllNotificationsRead() {
        const user = getCurrentUser();
        if (!user) throw new Error('请先登录');

        const res = await fetch(`${API_BASE_URL}/social/notifications/read-all?userId=${user.id}`, {
            method: 'PUT'
        });
        const data = await res.json();
        return data;
    }

    // ==================== 用户资料 API ====================
    async function getUserProfile(userId) {
        const res = await fetch(`${API_BASE_URL}/social/profile?userId=${userId}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.profile;
    }

    async function searchUsers(keyword, excludeUserId = null) {
        let url = `${API_BASE_URL}/social/users/search?keyword=${encodeURIComponent(keyword)}`;
        if (excludeUserId) {
            url += `&excludeUserId=${encodeURIComponent(excludeUserId)}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data;
    }

    // ==================== 话题 API ====================
    async function getHotHashtags() {
        const res = await fetch(`${API_BASE_URL}/social/hashtags`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.hashtags;
    }

    async function getHashtagPosts(tag, page = 1, limit = 20, userId = null) {
        let url = `${API_BASE_URL}/social/hashtag/posts?tag=${encodeURIComponent(tag)}&page=${page}&limit=${limit}`;
        if (userId) {
            url += `&userId=${encodeURIComponent(userId)}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        return data.posts;
    }

    // ==================== 工具函数 ====================
    function generateId(prefix = '') {
        return prefix + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    }

    function formatTime(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diff = (now - date) / 1000;

        if (diff < 60) return '刚刚';
        if (diff < 3600) return Math.floor(diff / 60) + '分钟前';
        if (diff < 86400) return Math.floor(diff / 3600) + '小时前';
        if (diff < 604800) return Math.floor(diff / 86400) + '天前';
        return date.toLocaleDateString('zh-CN');
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function getAvatarHtml(userId, username, avatar, size = 44) {
        if (avatar) {
            return `<img src="${avatar}" alt="${username}">`;
        }
        const initial = username ? username.charAt(0).toUpperCase() : 'U';
        return `<span style="font-size: ${size * 0.4}px;">${initial}</span>`;
    }

    // ==================== 导出公共接口 ====================
    return {
        // 初始化
        init,
        getCurrentUser,

        // 帖子
        createPost,
        getPosts,
        getUserPosts,
        getPost,
        deletePost,

        // 点赞
        toggleLike,
        checkLike,
        getLikes,

        // 评论
        addComment,
        getComments,
        deleteComment,

        // 关注
        toggleFollow,
        checkFollow,
        getFollowing,
        getFollowers,

        // 私信
        sendMessage,
        getConversations,
        getMessages,

        // 通知
        getNotifications,
        markNotificationRead,
        markAllNotificationsRead,

        // 用户资料
        getUserProfile,

        // 话题
        getHotHashtags,
        getHashtagPosts,

        // 工具
        formatTime,
        escapeHtml,
        getAvatarHtml
    };
})();

// 挂载到全局
window.SocialModule = SocialModule;
