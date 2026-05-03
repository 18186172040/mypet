/**
 * 宠物大富翁游戏服务器配置
 * 独立配置文件，与 js/server.js 分离
 */

module.exports = {
    // 服务器配置
    server: {
        port: process.env.GAME_PORT || 3002,
        host: '0.0.0.0'
    },

    // MySQL 数据库配置（从 .env 读取）
    database: {
        host: process.env.DB_HOST || process.env.MYSQL_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || process.env.MYSQL_PORT || '3306'),
        user: process.env.DB_USER || process.env.MYSQL_USER || 'root',
        password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || '',
        name: process.env.DB_NAME || process.env.MYSQL_DATABASE || 'mypet'
    },

    // Redis 配置
    redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined
    },

    // Socket.io 配置
    socket: {
        pingTimeout: 60000,
        pingInterval: 25000,
        cors: {
            origin: '*',
            methods: ['GET', 'POST']
        }
    },

    // 游戏配置
    game: {
        maxPlayers: 4,
        initialMoney: 10000,
        mapSize: 40,
        winCondition: 'lastOne' // lastOne: 最后一人获胜, richest: 最富有获胜
    },

    // 房间配置
    room: {
        maxIdleTime: 1800000, // 30分钟
        createCooldown: 5000  // 5秒冷却
    }
};
