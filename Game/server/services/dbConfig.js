/**
 * 数据库配置管理
 * 统一从项目根目录 .env 文件读取配置
 */

const fs = require('fs');
const path = require('path');

/**
 * 加载 .env 配置文件
 */
function loadEnv() {
    const projectRoot = path.join(__dirname, '..', '..', '..');
    
    const envPaths = [
        path.join(projectRoot, '.env'),
        path.join(__dirname, '..', '.env'),
        path.join(__dirname, '.env'),
        path.join(process.cwd(), '.env')
    ];

    let env = {};

    for (const envPath of envPaths) {
        if (fs.existsSync(envPath)) {
            const content = fs.readFileSync(envPath, 'utf8');
            content.split('\n').forEach(line => {
                const [key, ...vals] = line.split('=');
                if (key && key.trim() && !key.trim().startsWith('#')) {
                    env[key.trim()] = vals.join('=').trim();
                }
            });
            break;
        }
    }

    return env;
}

const envConfig = loadEnv();

// 数据库配置
const DB_CONFIG = {
    host: envConfig.DB_HOST || envConfig.MYSQL_HOST || 'localhost',
    port: parseInt(envConfig.DB_PORT || envConfig.MYSQL_PORT || '3306'),
    user: envConfig.DB_USER || envConfig.MYSQL_USER || 'root',
    password: envConfig.DB_PASSWORD || envConfig.MYSQL_PASSWORD || '',
    database: envConfig.DB_NAME || envConfig.MYSQL_DATABASE || 'mypet',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
};

// Redis 配置
const REDIS_CONFIG = {
    host: envConfig.REDIS_HOST || undefined,
    port: parseInt(envConfig.REDIS_PORT || '6379'),
    password: envConfig.REDIS_PASSWORD || undefined
};

module.exports = {
    DB_CONFIG,
    REDIS_CONFIG,
    envConfig
};
