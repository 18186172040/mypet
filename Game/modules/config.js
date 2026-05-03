/**
 * 游戏规则配置模块 - 宠物大富翁
 * =============================================
 * 本文件包含游戏的所有可配置参数和规则定义
 * 修改此文件可以轻松调整游戏平衡性和规则
 * =============================================
 */

const GameConfig = {
    // ==================== 基础游戏参数 ====================
    /** 玩家初始资金 */
    START_MONEY: 1500,

    /** 经过起点获得的奖励金额 */
    PASS_MONEY: 200,

    /** 入狱保释金 */
    JAIL_FINE: 50,

    /** 棋盘格子总数 */
    BOARD_SIZE: 41,

    /** 最大入狱回合数（超过此回合强制支付保释金） */
    JAIL_MAX_TURNS: 3,

    /** 连续掷出双数的最大次数（超过则入狱） */
    MAX_DOUBLE_ROLLS: 3,

    // ==================== 骰子配置 ====================
    DICE: {
        /** 最小点数 */
        MIN: 1,
        /** 最大点数 */
        MAX: 6,
        /** 骰子数量 */
        COUNT: 2
    },

    // ==================== 购买与交易配置 ====================
    PURCHASE: {
        /** 购买弹窗超时时间（毫秒） */
        MODAL_TIMEOUT: 30000,
        /** 是否启用自动拍卖（玩家选择不购买时） */
        AUTO_AUCTION: true,
        /** 拍卖起拍价折扣比例（相对于原价） */
        AUCTION_START_RATIO: 0.3,
        /** 每次最低加价幅度 */
        AUCTION_MIN_INCREMENT: 10,
        /** 拍卖每轮时限（毫秒） */
        AUCTION_TURN_TIME: 20000
    },

    // ==================== 建筑配置 ====================
    BUILDING: {
        /** 房屋价格折扣（卖给银行的价格比例） */
        SELL_PRICE_RATIO: 0.5,
        /** 抵押价值比例（相对于购买价格） */
        MORTGAGE_VALUE_RATIO: 0.5,
        /** 解除抵押费用比例（相对于抵押价值） */
        UNMORTGAGE_COST_RATIO: 0.55,
        /** 房屋升级时间（动画效果用，毫秒） */
        UPGRADE_ANIMATION_TIME: 500
    },

    // ==================== 税率配置 ====================
    TAX: {
        /** 普通税金额 */
        PET_TAX: 100,
        /** 豪华税金额 */
        LUXURY_TAX: 200
    },

    // ==================== 公共设施租金配置 ====================
    UTILITY: {
        /** 仅有一个公共设施时的租金倍数（相对于骰子点数） */
        SINGLE_RENT_MULTIPLIER: 4,
        /** 拥有两个公共设施时的租金倍数（相对于骰子点数） */
        DOUBLE_RENT_MULTIPLIER: 10
    },

    // ==================== 交通设施租金配置 ====================
    STATION: {
        /** 根据拥有站点数量的租金表 [1站, 2站, 3站, 4站] */
        RENT_BY_COUNT: [25, 50, 100, 200]
    },

    // ==================== 卡片事件配置 ====================
    CARDS: {
        /** 机会卡片列表 */
        CHANCE: [
            { text: "恭喜发财！获得 $100 奖金！", money: 100, type: 'good' },
            { text: "交通违规，罚款 $50", money: -50, type: 'bad' },
            { text: "彩票中奖！获得 $200！", money: 200, type: 'good' },
            { text: "投资亏损，损失 $80", money: -80, type: 'bad' },
            { text: "慈善捐款 $30", money: -30, type: 'bad' },
            { text: "银行利息 $40", money: 40, type: 'good' },
            { text: "意外支出 $100", money: -100, type: 'bad' },
            { text: "生意兴隆！获得 $150！", money: 150, type: 'good' }
        ],
        /** 命运卡片列表 */
        DESTINY: [
            { text: "参加宠物派对，获得 $50 礼金！", money: 50, type: 'good' },
            { text: "宠物生病，看医生花费 $60", money: -60, type: 'bad' },
            { text: "被评为最佳宠物，奖励 $100！", money: 100, type: 'good' },
            { text: "损坏邻居物品，赔偿 $40", money: -40, type: 'bad' },
            { text: "捡到钱包，归还失主获得 $30 谢礼", money: 30, type: 'good' },
            { text: "被开罚单，罚款 $50", money: -50, type: 'bad' },
            { text: "收到神秘礼物，价值 $80", money: 80, type: 'good' },
            { text: "需要购买新宠物用品，花费 $70", money: -70, type: 'bad' }
        ]
    },

    // ==================== 游戏结算配置 ====================
    SETTLEMENT: {
        /** 游戏结束前的提示倒计时（毫秒） */
        ENDING_NOTIFICATION_TIME: 5000,
        /** 玩家最大资产限制（超过则获胜） */
        MAX_ASSET_THRESHOLD: null, // null 表示无限制
        /** 是否启用回合限制 */
        TURN_LIMIT_ENABLED: false,
        /** 最大回合数 */
        MAX_TURNS: 100
    },

    // ==================== 连接配置 ====================
    SOCKET: {
        /** Socket.io 服务器地址 */
        URL: window.location.protocol === 'file:' ? 'http://localhost:3001' : '',
        /** 重连尝试次数 */
        RECONNECTION_ATTEMPTS: 5,
        /** 重连延迟（毫秒） */
        RECONNECTION_DELAY: 1000,
        /** 心跳间隔（毫秒） */
        HEARTBEAT_INTERVAL: 25000
    },

    // ==================== 玩家配置 ====================
    PLAYER: {
        /** 最大玩家数量 */
        MAX_PLAYERS: 4,
        /** 最小玩家数量 */
        MIN_PLAYERS: 2,
        /** 玩家头像列表 */
        AVATARS: ['🐶', '🐱', '🐰', '🐻'],
        /** 默认玩家名称列表 */
        DEFAULT_NAMES: ['玩家1', '玩家2', '玩家3', '玩家4'],
        /** 玩家颜色列表（用于UI标识） */
        COLORS: ['#E74C3C', '#3498DB', '#2ECC71', '#9B59B6'],
        /** 断线重连超时（毫秒） */
        RECONNECT_TIMEOUT: 30000,
        /** 离线判定时间（毫秒） */
        OFFLINE_TIMEOUT: 60000
    },

    // ==================== 动画配置 ====================
    ANIMATION: {
        /** 棋子移动动画时间（毫秒） */
        PIECE_MOVE_DURATION: 500,
        /** 骰子滚动动画时间（毫秒） */
        DICE_ROLL_DURATION: 1500,
        /** 骰子结果动画时间（毫秒） */
        DICE_RESULT_DURATION: 700,
        /** 面板淡入时间（毫秒） */
        PANEL_FADE_IN: 300
    }
};

// ==================== 棋盘定义 ====================
/**
 * 棋盘格子定义
 * 每个格子包含：
 * - id: 格子ID (0-40)
 * - name: 格子名称
 * - type: 格子类型 (corner/land/chance/destiny/tax/station/utility)
 * - color: 颜色组（用于土地分组）
 * - price: 购买价格（0表示不可购买）
 * - housePrice: 房屋建造价格（仅适用于土地）
 * - rent: 租金表 [基础租金, 1房, 2房, 3房, 4房, 酒店]
 * - rentByCount: 按数量计算的租金（如交通设施）
 * - action: 特殊动作（如 start, jail, parking, gotojail）
 */
const BOARD = [
    { id: 0, name: "起点", type: "corner", color: "gold", price: 0, action: "start" },
    { id: 1, name: "宠物店", type: "land", color: "brown", price: 60, housePrice: 30, rent: [2, 10, 30, 90, 160, 250] },
    { id: 2, name: "机会", type: "chance", price: 0 },
    { id: 3, name: "宠物诊所", type: "land", color: "brown", price: 60, housePrice: 30, rent: [2, 10, 30, 90, 160, 250] },
    { id: 4, name: "宠物税", type: "tax", price: 100 },
    { id: 5, name: "火车站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200] },
    { id: 6, name: "宠物超市", type: "land", color: "blue", price: 100, housePrice: 50, rent: [6, 30, 90, 270, 400, 550] },
    { id: 7, name: "命运", type: "destiny", price: 0 },
    { id: 8, name: "宠物美容", type: "land", color: "blue", price: 100, housePrice: 50, rent: [6, 30, 90, 270, 400, 550] },
    { id: 9, name: "宠物乐园", type: "land", color: "blue", price: 120, housePrice: 60, rent: [8, 40, 100, 300, 450, 600] },
    { id: 10, name: "监狱", type: "corner", color: "jail", price: 0, action: "jail" },
    { id: 11, name: "水族馆", type: "land", color: "pink", price: 140, housePrice: 70, rent: [10, 50, 150, 450, 625, 750] },
    { id: 12, name: "电力公司", type: "utility", color: "gray", price: 150 },
    { id: 13, name: "动物园", type: "land", color: "pink", price: 140, housePrice: 70, rent: [10, 50, 150, 450, 625, 750] },
    { id: 14, name: "博物馆", type: "land", color: "pink", price: 160, housePrice: 80, rent: [12, 60, 180, 500, 700, 900] },
    { id: 15, name: "地铁站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200] },
    { id: 16, name: "图书馆", type: "land", color: "orange", price: 180, housePrice: 90, rent: [14, 70, 200, 550, 750, 950] },
    { id: 17, name: "机会", type: "chance", price: 0 },
    { id: 18, name: "学校", type: "land", color: "orange", price: 180, housePrice: 90, rent: [14, 70, 200, 550, 750, 950] },
    { id: 19, name: "公园", type: "land", color: "orange", price: 200, housePrice: 100, rent: [16, 80, 220, 600, 800, 1000] },
    { id: 20, name: "免费停车", type: "corner", color: "green", price: 0, action: "parking" },
    { id: 21, name: "赌场", type: "land", color: "red", price: 220, housePrice: 110, rent: [18, 90, 250, 700, 875, 1050] },
    { id: 22, name: "命运", type: "destiny", price: 0 },
    { id: 23, name: "温泉", type: "land", color: "red", price: 220, housePrice: 110, rent: [18, 90, 250, 700, 875, 1050] },
    { id: 24, name: "酒店", type: "land", color: "red", price: 240, housePrice: 120, rent: [20, 100, 300, 750, 925, 1100] },
    { id: 25, name: "公交站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200] },
    { id: 26, name: "医院", type: "land", color: "yellow", price: 260, housePrice: 130, rent: [22, 110, 330, 800, 975, 1150] },
    { id: 27, name: "自来水厂", type: "utility", price: 150 },
    { id: 28, name: "银行", type: "land", color: "yellow", price: 260, housePrice: 130, rent: [22, 110, 330, 800, 975, 1150] },
    { id: 29, name: "购物中心", type: "land", color: "yellow", price: 280, housePrice: 140, rent: [24, 120, 360, 850, 1025, 1200] },
    { id: 30, name: "入狱", type: "corner", color: "jail", price: 0, action: "gotojail" },
    { id: 31, name: "体育馆", type: "land", color: "green", price: 300, housePrice: 150, rent: [26, 130, 390, 900, 1100, 1275] },
    { id: 32, name: "宠物咖啡厅", type: "land", color: "green", price: 300, housePrice: 150, rent: [26, 130, 390, 900, 1100, 1275] },
    { id: 33, name: "机会", type: "chance", price: 0 },
    { id: 34, name: "电视台", type: "land", color: "green", price: 320, housePrice: 160, rent: [28, 150, 450, 1000, 1200, 1400] },
    { id: 35, name: "高铁站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200] },
    { id: 36, name: "命运", type: "destiny", price: 0 },
    { id: 37, name: "游乐园", type: "land", color: "purple", price: 350, housePrice: 175, rent: [35, 175, 500, 1100, 1300, 1500] },
    { id: 38, name: "豪华税", type: "tax", price: 200 },
    { id: 39, name: "海景别墅", type: "land", color: "purple", price: 400, housePrice: 200, rent: [50, 200, 600, 1400, 1700, 2000] }
];

// ==================== 颜色分组定义 ====================
/**
 * 颜色分组配置
 * 用于判断玩家是否拥有完整的颜色组（可以建造房屋）
 * - count: 该颜色组的土地数量
 * - positions: 该颜色组包含的格子ID数组
 */
const COLOR_GROUPS = {
    brown: { count: 2, positions: [1, 3] },
    blue: { count: 3, positions: [6, 8, 9] },
    pink: { count: 3, positions: [11, 13, 14] },
    orange: { count: 3, positions: [16, 18, 19] },
    red: { count: 3, positions: [21, 23, 24] },
    yellow: { count: 3, positions: [26, 28, 29] },
    green: { count: 3, positions: [31, 32, 34] },
    purple: { count: 2, positions: [37, 39] }
};

// ==================== 格子类型常量 ====================
const CELL_TYPES = {
    CORNER: 'corner',
    LAND: 'land',
    CHANCE: 'chance',
    DESTINY: 'destiny',
    TAX: 'tax',
    STATION: 'station',
    UTILITY: 'utility'
};

// ==================== 动作类型常量 ====================
const ACTIONS = {
    START: 'start',
    JAIL: 'jail',
    PARKING: 'parking',
    GOTO_JAIL: 'gotojail'
};

// ==================== 导出配置（兼容ES6模块） ====================
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        GameConfig,
        BOARD,
        COLOR_GROUPS,
        CELL_TYPES,
        ACTIONS
    };
}
