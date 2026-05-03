/**
 * PetDigital 统一登录状态管理
 * 所有页面通过此模块管理登录/退出，所有页面同步感知登录状态变化
 */
(function (window) {
    const AUTH_KEY_USER   = 'petdigital_user';
    const AUTH_KEY_TOKEN  = 'petdigital_token';
    const AUTH_KEY_PETS   = 'petdigital_pets';
    const AUTH_KEY_PRIMARY_PET = 'petdigital_primary_pet';
    const AUTH_EVENT      = 'petdigital_authchange';

    /* ---- 读取 ---- */
    function isLoggedIn() {
        return !!(localStorage.getItem(AUTH_KEY_TOKEN) && localStorage.getItem(AUTH_KEY_USER));
    }

    function getUsername() {
        const v = localStorage.getItem(AUTH_KEY_USER) || '';
        if (!v) return '';
        try { return JSON.parse(v).username || v; } catch { return v; }
    }

    function getToken() {
        return localStorage.getItem(AUTH_KEY_TOKEN) || '';
    }

    function getUserData() {
        const v = localStorage.getItem(AUTH_KEY_USER) || '';
        if (!v) return null;
        try { return JSON.parse(v); } catch { return v; }
    }

    /**
     * 获取当前用户的宠物信息
     * @returns {Object} 宠物信息对象，包含 userId, petId, petName, petAvatar, petType
     */
    function getUserPetInfo() {
        const user = getUserData();
        if (!user) return null;

        const petsData = localStorage.getItem(AUTH_KEY_PETS);
        let primaryPet = null;

        if (petsData) {
            try {
                const pets = JSON.parse(petsData);
                primaryPet = pets.find(p => p.isPrimary) || pets[0];
            } catch (e) {
                console.warn('[Auth] 解析宠物数据失败:', e);
            }
        }

        if (!primaryPet) {
            // 尝试从 primary_pet 获取
            const primaryPetData = localStorage.getItem(AUTH_KEY_PRIMARY_PET);
            if (primaryPetData) {
                try {
                    primaryPet = JSON.parse(primaryPetData);
                } catch (e) {}
            }
        }

        return {
            userId: user.id || user.userId,
            petId: primaryPet ? primaryPet.id : null,
            petName: primaryPet ? (primaryPet.name || user.petname || user.username) : (user.petname || user.username),
            petAvatar: primaryPet ? (primaryPet.avatar || user.avatar || '') : (user.avatar || ''),
            petType: primaryPet ? (primaryPet.type || '') : ''
        };
    }

    /**
     * 加载用户宠物列表
     * @returns {Promise<Array>} 宠物列表
     */
    async function loadUserPets() {
        const user = getUserData();
        if (!user) return [];

        const token = getToken();
        if (!token) return [];

        try {
            const apiBase = window.API_BASE_URL || (location.protocol + '//' + location.host);
            const response = await fetch(`${apiBase}/api/pets`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (result.success && result.pets) {
                localStorage.setItem(AUTH_KEY_PETS, JSON.stringify(result.pets));

                // 更新主宠物信息
                const primaryPet = result.pets.find(p => p.isPrimary) || result.pets[0];
                if (primaryPet) {
                    localStorage.setItem(AUTH_KEY_PRIMARY_PET, JSON.stringify({
                        id: primaryPet.id,
                        name: primaryPet.name,
                        avatar: primaryPet.avatar || '',
                        type: primaryPet.type || '',
                        breed: primaryPet.breed || '',
                        isPrimary: !!primaryPet.isPrimary
                    }));
                }
            }
            return result.pets || [];
        } catch (e) {
            console.warn('[Auth] 加载宠物列表失败:', e);
            return [];
        }
    }

    /* ---- 登录成功（其他页面调用此函数并传入后端返回的 token 和 user） ---- */
    function loginSuccess(userData, token) {
        localStorage.setItem(AUTH_KEY_TOKEN, token || '');
        localStorage.setItem(AUTH_KEY_USER, typeof userData === 'string' ? userData : JSON.stringify(userData));
        // 触发全局事件，其他页面监听到后自动更新 UI
        window.dispatchEvent(new CustomEvent(AUTH_EVENT, { detail: { action: 'login', username: getUsername() } }));
    }

    /* ---- 退出登录（所有页面调用同一个 logout，触发全局同步） ---- */
    function logout() {
        localStorage.removeItem(AUTH_KEY_TOKEN);
        localStorage.removeItem(AUTH_KEY_USER);
        localStorage.removeItem(AUTH_KEY_PETS);
        localStorage.removeItem(AUTH_KEY_PRIMARY_PET);
        fetch(`${window.API_BASE_URL || location.protocol + '//' + location.host + '/api'}/logout`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        }).catch(function () {});
        window.dispatchEvent(new CustomEvent(AUTH_EVENT, { detail: { action: 'logout' } }));
    }

    /* ---- 监听 authchange 事件（在各页面调用） ---- */
    function onAuthChange(callback) {
        window.addEventListener(AUTH_EVENT, function (e) {
            callback(e.detail);
        });
    }

    /* ---- 主动检查状态变化（监听 localStorage 跨页签变化） ---- */
    window.addEventListener('storage', function (e) {
        if ([AUTH_KEY_USER, AUTH_KEY_TOKEN, AUTH_KEY_PETS, AUTH_KEY_PRIMARY_PET].indexOf(e.key) !== -1) {
            window.dispatchEvent(new CustomEvent(AUTH_EVENT, {
                detail: {
                    action: isLoggedIn() ? 'login' : 'logout',
                    key: e.key,
                    username: getUsername()
                }
            }));
        }
    });

    /* ---- 触发宠物数据更新事件 ---- */
    function notifyPetsUpdated(pets) {
        window.dispatchEvent(new CustomEvent(AUTH_EVENT, {
            detail: {
                action: 'petsUpdated',
                pets: pets,
                username: getUsername()
            }
        }));
    }

    /* ---- 暴露到全局 ---- */
    window.Auth = {
        isLoggedIn:  isLoggedIn,
        getUsername: getUsername,
        getToken:    getToken,
        getUserData: getUserData,
        getUserPetInfo: getUserPetInfo,
        loadUserPets: loadUserPets,
        loginSuccess: loginSuccess,
        logout:       logout,
        onAuthChange: onAuthChange,
        notifyPetsUpdated: notifyPetsUpdated,
        // 常量导出
        AUTH_KEY_USER: AUTH_KEY_USER,
        AUTH_KEY_TOKEN: AUTH_KEY_TOKEN,
        AUTH_KEY_PETS: AUTH_KEY_PETS,
        AUTH_KEY_PRIMARY_PET: AUTH_KEY_PRIMARY_PET
    };
})(window);
