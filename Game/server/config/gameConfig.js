/**
 * 游戏配置常量
 * 集中管理所有游戏相关的配置参数
 */

const GAME_CONFIG = {
    // 游戏基本参数
    BOARD_SIZE: 41,
    START_MONEY: 1500,
    PASS_MONEY: 200,
    JAIL_FINE: 50,
    JAIL_MAX_TURNS: 3,

    // 玩家配置
    MAX_PLAYERS: 4,
    MIN_PLAYERS: 2,
    PLAYER_AVATARS: ['🐶', '🐱', '🐰', '🐻'],
    PLAYER_NAMES: ['玩家1', '玩家2', '玩家3', '玩家4'],

    // 棋盘格子类型
    CELL_TYPES: {
        CORNER: 'corner',
        LAND: 'land',
        CHANCE: 'chance',
        TAX: 'tax',
        UTILITY: 'utility',
        TRANSPORT: 'transport',
        STATION: 'station'
    },

    // 房间配置
    ROOM: {
        MAX_IDLE_TIME: 1800000,      // 30分钟无操作解散
        PLAYER_READY_TIMEOUT: 120000, // 2分钟准备超时
        TURN_TIMEOUT: 60000,          // 60秒回合超时
        RECONNECT_GRACE_PERIOD: 30000 // 30秒断线重连宽限期
    },

    // Redis键前缀
    REDIS_KEYS: {
        ROOM_PREFIX: 'room:',
        USER_PREFIX: 'user:',
        GAME_STATE_PREFIX: 'game:',
        LOCK_PREFIX: 'lock:',
        PUBSUB_CHANNEL: 'monopoly:game'
    },

    // 地产颜色组
    PROPERTY_COLORS: {
        BROWN: ['brown', '#795548'],
        BLUE: ['blue', '#0288D1'],
        PINK: ['pink', '#E91E63'],
        ORANGE: ['orange', '#FF9800'],
        RED: ['red', '#F44336'],
        YELLOW: ['yellow', '#FBC02D'],
        GREEN: ['green', '#388E3C'],
        PURPLE: ['purple', '#8E24AA']
    },

    // 拍卖配置
    AUCTION: {
        TURN_TIME: 15000,           // 每轮出价时限（毫秒）
        MIN_INCREMENT: 10,           // 最低加价幅度
        START_PRICE_RATIO: 0.5,     // 起拍价比例（挂牌价的50%）
        AUTO_SKIP_IF_NO_MONEY: true // 如果玩家余额低于当前最高价，自动跳过
    }
};

module.exports = GAME_CONFIG;
