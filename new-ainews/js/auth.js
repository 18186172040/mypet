/**
 * AI News - 统一认证管理模块
 * 所有页面使用此模块进行登录、登出、认证状态管理
 * API 地址统一从此模块导出，避免多处配置不一致
 */
(function () {
  'use strict';

  // ==================== API 配置 ====================
  // 优先使用当前页面端口（动态跟随服务器），否则默认 3000
  const host = window.location.hostname;
  const protocol = window.location.protocol;
  const port = window.location.port;
  const apiPort = (port && port !== '' && port !== '80' && port !== '443') ? port : '3000';
  const API_BASE = (host === 'localhost' || host === '127.0.0.1')
    ? protocol + '//' + host + ':' + apiPort
    : protocol + '//' + host + (port && port !== '80' && port !== '443' ? ':' + port : '');

  window.AUTH_CONFIG = {
    API_BASE: API_BASE,

    // API 端点（统一地址）
    API_ME: API_BASE + '/api/auth/me',
    API_LOGIN: API_BASE + '/api/auth/login',
    API_REGISTER: API_BASE + '/api/auth/register',
    API_LOGOUT: API_BASE + '/api/auth/logout',

    // 页面路径
    PAGE_INDEX: '/',
    PAGE_LOGIN: '/templates/login.html',
    PAGE_REGISTER: '/templates/register.html',
    PAGE_ADMIN: '/admin/admin.html',
  };

  // 旧版兼容：把 LOGIN/LOGOUT/ME 也挂到 ENDPOINTS 上
  window.AUTH_CONFIG.API_ENDPOINTS = {
    LOGIN: window.AUTH_CONFIG.API_LOGIN,
    REGISTER: window.AUTH_CONFIG.API_REGISTER,
    LOGOUT: window.AUTH_CONFIG.API_LOGOUT,
    ME: window.AUTH_CONFIG.API_ME,
  };

  // ==================== 认证状态 ====================
  const _userKey = 'ainews_user';
  const _tokenKey = 'ainews_token';
  const _legacyTokenKey = 'token'; // 旧版兼容
  const _legacyUserKey = 'user';   // 旧版兼容

  /**
   * 获取当前 token
   */
  function getToken() {
    let token = localStorage.getItem(_tokenKey);
    if (!token) {
      // 旧版 localStorage key 迁移
      const legacy = localStorage.getItem(_legacyTokenKey);
      if (legacy) {
        token = legacy;
        localStorage.setItem(_tokenKey, legacy);
        localStorage.removeItem(_legacyTokenKey);
      }
    }
    return token;
  }

  /**
   * 获取当前用户信息（从 localStorage 缓存）
   */
  function getUser() {
    try {
      let raw = localStorage.getItem(_userKey);
      if (!raw) {
        // 旧版 key 迁移
        raw = localStorage.getItem(_legacyUserKey);
        if (raw) {
          localStorage.setItem(_userKey, raw);
          localStorage.removeItem(_legacyUserKey);
        }
      }
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  /**
   * 保存登录数据（token + user）
   */
  function saveLogin(token, user) {
    localStorage.setItem(_tokenKey, token);
    localStorage.setItem(_userKey, JSON.stringify(user));
    // 清除旧版残留 key
    localStorage.removeItem(_legacyTokenKey);
    localStorage.removeItem(_legacyUserKey);
  }

  /**
   * 清除登录数据
   */
  function clearLogin() {
    localStorage.removeItem(_tokenKey);
    localStorage.removeItem(_userKey);
    localStorage.removeItem(_legacyTokenKey);
    localStorage.removeItem(_legacyUserKey);
  }

  /**
   * 检查是否已登录（优先用 localStorage 快速判断）
   */
  function isLoggedIn() {
    return !!getToken();
  }

  /**
   * 检查是否为管理员
   */
  function isAdmin() {
    const user = getUser();
    return user && user.role === 'admin';
  }

  /**
   * 获取 Authorization 请求头
   */
  function getAuthHeaders() {
    const token = getToken();
    if (!token) return {};
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + token,
    };
  }

  // ==================== API 请求 ====================

  /**
   * 获取当前用户信息（从后端验证）
   * 返回 { code, data, msg }
   */
  async function fetchMe() {
    const token = getToken();
    if (!token) return { code: 401, msg: '未登录' };
    try {
      const resp = await fetch(window.AUTH_CONFIG.API_ME, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      return await resp.json();
    } catch (e) {
      return { code: 500, msg: '网络错误' };
    }
  }

  /**
   * 登录
   * 返回 { code, msg, data: { token, user } }
   */
  async function login(username, password) {
    const resp = await fetch(window.AUTH_CONFIG.API_LOGIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await resp.json();
    if (data.code === 200) {
      saveLogin(data.data.token, data.data.user);
    }
    return data;
  }

  /**
   * 登出
   */
  async function logout() {
    try {
      const token = getToken();
      if (token) {
        await fetch(window.AUTH_CONFIG.API_LOGOUT, {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + token }
        });
      }
    } catch (e) {
      // 忽略网络错误
    } finally {
      clearLogin();
    }
  }

  // ==================== 导出 ====================
  window.AIAuth = {
    config: window.AUTH_CONFIG,
    getToken,
    getUser,
    saveLogin,
    clearLogin,
    isLoggedIn,
    isAdmin,
    getAuthHeaders,
    fetchMe,
    login,
    logout,

    /**
     * 根据登录状态更新页面 UI
     * @param {Object} options
     *   - loggedInSelector: 已登录时显示的元素选择器（支持多个，用逗号分隔）
     *   - loggedOutSelector: 未登录时显示的元素选择器
     *   - usernameElemId: 显示用户名的元素 ID
     *   - onNotLoggedIn: 未登录时的回调（如跳转到登录页）
     *   - onLoggedIn: 登录成功后的回调，参数为 user 对象
     */
    async updateAuthUI(options = {}) {
      const {
        loggedInSelector,
        loggedOutSelector,
        usernameElemId,
        onNotLoggedIn,
        onLoggedIn,
      } = options;

      // 快速隐藏所有相关元素
      if (loggedInSelector) {
        document.querySelectorAll(loggedInSelector).forEach(el => el.style.display = 'none');
      }
      if (loggedOutSelector) {
        document.querySelectorAll(loggedOutSelector).forEach(el => el.style.display = '');
      }

      const data = await fetchMe();
      if (data.code === 200) {
        // 后端验证通过，同步 localStorage
        const user = data.data;
        saveLogin(getToken(), user);

        if (loggedInSelector) {
          document.querySelectorAll(loggedInSelector).forEach(el => el.style.display = '');
        }
        if (loggedOutSelector) {
          document.querySelectorAll(loggedOutSelector).forEach(el => el.style.display = 'none');
        }
        if (usernameElemId) {
          const el = document.getElementById(usernameElemId);
          if (el) el.textContent = user.username || '';
        }
        if (onLoggedIn) onLoggedIn(user);
      } else {
        // token 无效或已过期，清除本地数据
        clearLogin();
        if (onNotLoggedIn) onNotLoggedIn();
      }
    },
  };

})();
