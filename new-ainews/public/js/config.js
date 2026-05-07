(function() {
    const host = window.location.hostname;
    const protocol = window.location.protocol;
    const port = window.location.port;
    
    let apiPort = '3000';
    
    if (port && port !== '' && port !== '80' && port !== '443' && port !== '3000') {
        apiPort = '3000';
    } else if (port === '3000') {
        apiPort = '3000';
    }
    
    let apiBase = '';
    if (host === 'localhost' || host === '127.0.0.1') {
        apiBase = protocol + '//' + host + ':' + apiPort;
    } else {
        apiBase = protocol + '//' + host + (port && port !== '80' && port !== '443' ? ':' + port : '');
    }
    
    window.APP_CONFIG = {
        API_BASE: apiBase,
        API_ENDPOINTS: {
            LOGIN: apiBase + '/api/auth/login',
            REGISTER: apiBase + '/api/auth/register',
            LOGOUT: apiBase + '/api/auth/logout',
            ME: apiBase + '/api/auth/me',
            NEWS: apiBase + '/api/news',
            AI_CHAT: apiBase + '/api/ai/chat',
            AI_HISTORY: apiBase + '/api/ai/history'
        },
        getApiUrl: function(path) {
            return this.API_BASE + path;
        }
    };
    
    console.log('[Config] API_BASE:', apiBase);
})();
