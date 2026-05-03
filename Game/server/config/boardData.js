/**
 * 棋盘数据结构
 * 定义41格棋盘的完整配置
 */

const BOARD = [
    // 0: 起点 (右下角)
    { id: 0, name: "起点", type: "corner", color: "gold", price: 0, action: "start" },

    // 1-3: 棕色组
    { id: 1, name: "宠物店", type: "land", color: "brown", price: 60, housePrice: 30, rent: [2, 10, 30, 90, 160, 250], group: "brown" },
    { id: 2, name: "机会", type: "chance", price: 0 },
    { id: 3, name: "宠物诊所", type: "land", color: "brown", price: 60, housePrice: 30, rent: [2, 10, 30, 90, 160, 250], group: "brown" },

    // 4: 税务
    { id: 4, name: "宠物税", type: "tax", price: 100 },

    // 5: 特殊站点（同一玩家拥有越多租金越高）
    { id: 5, name: "火车站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200], stationGroup: "transport" },

    // 6-9: 蓝色组
    { id: 6, name: "宠物超市", type: "land", color: "blue", price: 100, housePrice: 50, rent: [6, 30, 90, 270, 400, 550], group: "blue" },
    { id: 7, name: "命运", type: "destiny", price: 0 },
    { id: 8, name: "宠物美容", type: "land", color: "blue", price: 100, housePrice: 50, rent: [6, 30, 90, 270, 400, 550], group: "blue" },
    { id: 9, name: "宠物乐园", type: "land", color: "blue", price: 120, housePrice: 60, rent: [8, 40, 100, 300, 450, 600], group: "blue" },

    // 10: 监狱 (左上角)
    { id: 10, name: "监狱", type: "corner", color: "jail", price: 0, action: "jail" },

    // 11-14: 粉色组
    { id: 11, name: "水族馆", type: "land", color: "pink", price: 140, housePrice: 70, rent: [10, 50, 150, 450, 625, 750], group: "pink" },
    { id: 12, name: "电力公司", type: "utility", price: 150 },
    { id: 13, name: "动物园", type: "land", color: "pink", price: 140, housePrice: 70, rent: [10, 50, 150, 450, 625, 750], group: "pink" },
    { id: 14, name: "博物馆", type: "land", color: "pink", price: 160, housePrice: 80, rent: [12, 60, 180, 500, 700, 900], group: "pink" },

    // 15: 特殊站点
    { id: 15, name: "地铁站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200], stationGroup: "transport" },

    // 16-19: 橙色组
    { id: 16, name: "图书馆", type: "land", color: "orange", price: 180, housePrice: 90, rent: [14, 70, 200, 550, 750, 950], group: "orange" },
    { id: 17, name: "机会", type: "chance", price: 0 },
    { id: 18, name: "学校", type: "land", color: "orange", price: 180, housePrice: 90, rent: [14, 70, 200, 550, 750, 950], group: "orange" },
    { id: 19, name: "公园", type: "land", color: "orange", price: 200, housePrice: 100, rent: [16, 80, 220, 600, 800, 1000], group: "orange" },

    // 20: 免费停车 (左下角)
    { id: 20, name: "免费停车", type: "corner", color: "green", price: 0, action: "parking" },

    // 21-24: 红色组
    { id: 21, name: "赌场", type: "land", color: "red", price: 220, housePrice: 110, rent: [18, 90, 250, 700, 875, 1050], group: "red" },
    { id: 22, name: "命运", type: "destiny", price: 0 },
    { id: 23, name: "温泉", type: "land", color: "red", price: 220, housePrice: 110, rent: [18, 90, 250, 700, 875, 1050], group: "red" },
    { id: 24, name: "酒店", type: "land", color: "red", price: 240, housePrice: 120, rent: [20, 100, 300, 750, 925, 1100], group: "red" },

    // 25: 特殊站点
    { id: 25, name: "公交站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200], stationGroup: "transport" },

    // 26-29: 黄色组
    { id: 26, name: "医院", type: "land", color: "yellow", price: 260, housePrice: 130, rent: [22, 110, 330, 800, 975, 1150], group: "yellow" },
    { id: 27, name: "自来水厂", type: "utility", price: 150 },
    { id: 28, name: "银行", type: "land", color: "yellow", price: 260, housePrice: 130, rent: [22, 110, 330, 800, 975, 1150], group: "yellow" },
    { id: 29, name: "购物中心", type: "land", color: "yellow", price: 280, housePrice: 140, rent: [24, 120, 360, 850, 1025, 1200], group: "yellow" },

    // 30: 入狱 (右上角)
    { id: 30, name: "入狱", type: "corner", color: "jail", price: 0, action: "gotojail" },

    // 31-34: 绿色组
    { id: 31, name: "体育馆", type: "land", color: "green", price: 300, housePrice: 150, rent: [26, 130, 390, 900, 1100, 1275], group: "green" },
    { id: 32, name: "宠物咖啡厅", type: "land", color: "green", price: 300, housePrice: 150, rent: [26, 130, 390, 900, 1100, 1275], group: "green" },
    { id: 33, name: "机会", type: "chance", price: 0 },
    { id: 34, name: "电视台", type: "land", color: "green", price: 320, housePrice: 160, rent: [28, 150, 450, 1000, 1200, 1400], group: "green" },

    // 35: 站点（高铁站）
    { id: 35, name: "高铁站", type: "station", color: "station", price: 200, rentByCount: [25, 50, 100, 200], stationGroup: "transport" },

    // 36: 命运
    { id: 36, name: "命运", type: "destiny", price: 0 },

    // 37-39: 紫色组
    { id: 37, name: "游乐园", type: "land", color: "purple", price: 350, housePrice: 175, rent: [35, 175, 500, 1100, 1300, 1500], group: "purple" },

    // 38: 豪华税
    { id: 38, name: "豪华税", type: "tax", price: 200 },

    // 39: 海景别墅
    { id: 39, name: "海景别墅", type: "land", color: "purple", price: 400, housePrice: 200, rent: [50, 200, 600, 1400, 1700, 2000], group: "purple" }
];

/**
 * 机会卡配置
 */
const CHANCE_CARDS = [
    // 金钱奖励类
    { id: 1, text: "恭喜发财！获得 $200 奖金！", type: "good", money: 200 },
    { id: 2, text: "银行支付利息 $50", type: "good", money: 50 },
    { id: 3, text: "彩票中奖！获得 $150！", type: "good", money: 150 },
    { id: 4, text: "生意兴隆！获得 $100", type: "good", money: 100 },
    { id: 5, text: "遗产继承 $100", type: "good", money: 100 },
    
    // 罚款支出类
    { id: 6, text: "交通违规，罚款 $15", type: "bad", money: -15 },
    { id: 7, text: "宠物医疗费用，支付 $50", type: "bad", money: -50 },
    { id: 8, text: "缴纳宠物税 $20", type: "bad", money: -20 },
    
    // 前进移动类
    { id: 9, text: "向前走到起点", type: "good", moveTo: 0 },
    { id: 10, text: "向前走到宠物店（格子1）", type: "move", moveTo: 1 },
    { id: 11, text: "向前走到火车站（格子5）", type: "move", moveTo: 5 },
    { id: 12, text: "向前走到免费停车（格子20）", type: "good", moveTo: 20 },
    { id: 13, text: "向前移动3格", type: "move", moveSteps: 3 },
    { id: 14, text: "向前移动4格", type: "move", moveSteps: 4 },
    
    // 后退移动类
    { id: 15, text: "向后退2格", type: "bad", moveSteps: -2 },
    { id: 16, text: "向后退3格", type: "bad", moveSteps: -3 },
    
    // 特殊效果类
    { id: 17, text: "修理房屋，每栋支付 $25", type: "bad", repairHouse: 25 },
    { id: 18, text: "评选最美宠物，获得 $50", type: "good", money: 50 }
];

/**
 * 命运卡配置
 */
const DESTINY_CARDS = [
    // 金钱奖励类
    { id: 1, text: "投资成功！获得 $150", type: "good", money: 150 },
    { id: 2, text: "生日派对！每位玩家给你 $50", type: "good", collectFromEach: 50 },
    { id: 3, text: "股票大涨！获得 $100", type: "good", money: 100 },
    { id: 4, text: "获得宠物比赛冠军，奖金 $75", type: "good", money: 75 },
    { id: 5, text: "收到红包 $88", type: "good", money: 88 },
    { id: 6, text: "捡到钱包，失主奖励 $40", type: "good", money: 40 },
    
    // 罚款支出类
    { id: 7, text: "违章停车，罚款 $30", type: "bad", money: -30 },
    { id: 8, text: "宠物破坏公物，赔偿 $100", type: "bad", money: -100 },
    { id: 9, text: "缴纳保险费 $60", type: "bad", money: -60 },
    { id: 10, text: "慈善捐款 $80", type: "bad", money: -80 },
    { id: 11, text: "超速驾驶，罚款 $45", type: "bad", money: -45 },
    
    // 前进移动类
    { id: 12, text: "向前走到监狱（格子10）", type: "move", moveTo: 10 },
    { id: 13, text: "向前走到水族馆（格子11）", type: "move", moveTo: 11 },
    { id: 14, text: "向前走到博物馆（格子14）", type: "move", moveTo: 14 },
    { id: 15, text: "向前走到赌场（格子21）", type: "move", moveTo: 21 },
    { id: 16, text: "向前走到游乐园（格子37）", type: "move", moveTo: 37 },
    { id: 17, text: "向前走到海景别墅（格子39）", type: "move", moveTo: 39 },
    { id: 18, text: "向前走到最近的火车站", type: "move", moveToNearest: "station" },
    { id: 19, text: "向前移动5格", type: "move", moveSteps: 5 },
    
    // 后退移动类
    { id: 20, text: "迷路的宠物，向后退3格", type: "bad", moveSteps: -3 },
    { id: 21, text: "被宠物追赶，向后退4格", type: "bad", moveSteps: -4 },
    
    // 特殊效果类
    { id: 22, text: "房屋装修，每栋支付 $40", type: "bad", repairHouse: 40 },
    { id: 23, text: "当选宠物协会会长，获得 $60", type: "good", money: 60 }
];

/**
 * 获取所有格子
 * @param {number} position - 格子位置ID (0-39)
 * @returns {Object} 格子数据
 */
function getCell(position) {
    return BOARD[position % BOARD.length];
}

/**
 * 获取所有格子
 * @returns {Array} 棋盘格子数组
 */
function getBoard() {
    return BOARD;
}

/**
 * 随机获取一张机会卡
 * @returns {Object} 机会卡数据
 */
function getRandomChanceCard() {
    const index = Math.floor(Math.random() * CHANCE_CARDS.length);
    return CHANCE_CARDS[index];
}

/**
 * 随机获取一张命运卡
 * @returns {Object} 命运卡数据
 */
function getRandomDestinyCard() {
    const index = Math.floor(Math.random() * DESTINY_CARDS.length);
    return DESTINY_CARDS[index];
}

module.exports = {
    BOARD,
    CHANCE_CARDS,
    DESTINY_CARDS,
    getCell,
    getBoard,
    getRandomChanceCard,
    getRandomDestinyCard
};
