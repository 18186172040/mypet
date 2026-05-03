/**
 * 认证模块 - 宠物大富翁
 * =============================================
 * 处理用户登录状态和宠物信息获取
 * =============================================
 */

const Auth = (function() {
    'use strict';

    // ==================== 本地存储键名 ====================
    const STORAGE_KEYS = {
        USER: 'petdigital_user',
        TOKEN: 'petdigital_token',
        PETS: 'petdigital_pets'
    };

    // ==================== 获取登录用户信息 ====================
    /**
     * 获取当前登录用户信息
     * @returns {Object|null} 用户信息对象或null（未登录）
     */
    function getLoggedInUser() {
        const userData = localStorage.getItem(STORAGE_KEYS.USER);
        if (!userData) return null;
        try {
            return JSON.parse(userData);
        } catch (e) {
            console.warn('用户数据解析失败:', e);
            return null;
        }
    }

    // ==================== 获取用户宠物信息 ====================
    /**
     * 获取当前用户的宠物信息
     * @returns {Object} 宠物信息对象
     */
    function getUserPetInfo() {
        const user = getLoggedInUser();
        if (!user) return null;

        const petsData = localStorage.getItem(STORAGE_KEYS.PETS);
        if (petsData) {
            try {
                const pets = JSON.parse(petsData);
                const primaryPet = pets.find(p => p.is_primary === 1) || pets[0];
                if (primaryPet) {
                    return {
                        userId: user.id || user.userId,
                        userName: user.username,
                        petId: primaryPet.id,
                        petName: primaryPet.name,
                        petAvatar: primaryPet.avatar || '',
                        petType: primaryPet.type || ''
                    };
                }
            } catch (e) {
                console.warn('宠物数据解析失败:', e);
            }
        }

        // 返回基础用户信息（无宠物）
        return {
            userId: user.id || user.userId,
            userName: user.username,
            petId: null,
            petName: user.petname || user.username,
            petAvatar: user.avatar || '',
            petType: ''
        };
    }

    // ==================== 检查登录状态 ====================
    /**
     * 检查用户是否已登录
     * @returns {boolean} 是否已登录
     */
    function isUserLoggedIn() {
        return !!(
            localStorage.getItem(STORAGE_KEYS.TOKEN) &&
            localStorage.getItem(STORAGE_KEYS.USER)
        );
    }

    // ==================== 获取认证令牌 ====================
    /**
     * 获取当前认证令牌
     * @returns {string|null} 令牌或null
     */
    function getToken() {
        return localStorage.getItem(STORAGE_KEYS.TOKEN);
    }

    // ==================== 加载用户宠物列表 ====================
    /**
     * 从服务器加载用户宠物列表
     * @returns {Promise<void>}
     */
    async function loadUserPets() {
        const user = getLoggedInUser();
        if (!user) return;

        const token = getToken();
        if (!token) return;

        try {
            const apiBase = window.API_BASE_URL || (location.protocol + '//' + location.host);
            const response = await fetch(`${apiBase}/api/pets`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            const result = await response.json();
            if (result.success && result.pets) {
                localStorage.setItem(STORAGE_KEYS.PETS, JSON.stringify(result.pets));
            }
        } catch (e) {
            console.warn('加载宠物列表失败:', e);
        }
    }

    // ==================== 监听认证状态变化 ====================
    /**
     * 监听认证状态变化事件
     * @param {Function} callback - 回调函数
     */
    function onAuthChange(callback) {
        window.addEventListener('petdigital_authchange', (e) => {
            if (e.detail.action === 'login') {
                loadUserPets().then(callback);
            } else if (e.detail.action === 'logout') {
                callback();
            }
        });
    }

    // ==================== 检查宠物档案 ====================
    /**
     * 检查用户是否有宠物档案
     * @returns {Promise<boolean>} 是否有宠物档案
     */
    async function checkPetProfile() {
        await loadUserPets();
        const petsData = localStorage.getItem(STORAGE_KEYS.PETS);
        if (!petsData) return false;

        try {
            const pets = JSON.parse(petsData);
            return pets.length > 0;
        } catch (e) {
            return false;
        }
    }

    // ==================== 公共接口 ====================
    return {
        getLoggedInUser,
        getUserPetInfo,
        isUserLoggedIn,
        getToken,
        loadUserPets,
        onAuthChange,
        checkPetProfile,
        STORAGE_KEYS
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Auth;
}
