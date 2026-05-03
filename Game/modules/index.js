/**
 * 游戏模块统一入口
 * =============================================
 * 集中导出所有游戏模块，便于管理和维护
 * 避免代码重复，统一模块接口
 * =============================================
 */

// ==================== 配置模块 ====================
import { GameConfig } from './config.js';

// ==================== 状态管理 ====================
import { GameState } from './game-state.js';

// ==================== 通信模块 ====================
import { SocketManager } from './socket.js';

// ==================== 渲染模块 ====================
import { BoardRenderer } from './board.js';

// ==================== UI模块 ====================
import { UIManager } from './ui.js';
import { ModalManager } from './modals.js';

// ==================== 事件处理 ====================
import { EventHandler } from './events.js';

// ==================== 游戏逻辑 ====================
import { RoomManager } from './room.js';
import { AuctionManager } from './auction.js';
import { TradeManager } from './trade.js';
import { PropertyManager } from './property.js';
import { GameActions } from './actions.js';
import { DiceController } from './dice.js';

// ==================== 统一导出 ====================
export {
    // 配置
    GameConfig,

    // 状态
    GameState,

    // 通信
    SocketManager,

    // 渲染
    BoardRenderer,

    // UI
    UIManager,
    ModalManager,

    // 事件
    EventHandler,

    // 游戏逻辑
    RoomManager,
    AuctionManager,
    TradeManager,
    PropertyManager,
    GameActions,
    DiceController
};

// ==================== 全局模块注册（用于非模块化环境）====================
if (typeof window !== 'undefined') {
    window.GameModules = {
        GameConfig,
        GameState,
        SocketManager,
        BoardRenderer,
        UIManager,
        ModalManager,
        EventHandler,
        RoomManager,
        AuctionManager,
        TradeManager,
        PropertyManager,
        GameActions,
        DiceController
    };
}

/**
 * 模块聚合器 - 宠物大富翁
 * =============================================
 * 整合所有模块，提供统一的初始化入口
 * =============================================
 */

const MonopolyGame = (function() {
    'use strict';

    // ==================== 模块引用 ====================
    let initialized = false;
    let config = null;

    // ==================== 初始化 ====================
    /**
     * 初始化游戏
     * @param {Object} options - 初始化选项
     */
    function init(options = {}) {
        if (initialized) {
            console.warn('游戏已经初始化');
            return;
        }

        // 保存配置
        if (options.customRules) {
            config = { ...GameConfig, ...options.customRules };
        } else {
            config = { ...GameConfig };
        }

        // 初始化Socket管理器
        initSocket();

        // 初始化UI
        initUI();

        // 初始化事件监听
        initEventListeners();

        // 检查宠物档案
        checkPetProfile();

        // 初始化棋盘
        BoardRenderer.initBoard();

        // 开始房间列表自动刷新
        UIManager.startRoomListAutoRefresh();

        // 尝试重新连接
        RoomManager.checkReconnect();

        initialized = true;
        console.log('🎮 宠物大富翁初始化完成');
    }

    // ==================== Socket初始化 ====================
    function initSocket() {
        SocketManager.init({
            // 连接事件
            connect: () => {
                console.log('✅ Socket已连接');
                UIManager.updateConnectionStatus(true);
            },
            disconnect: () => {
                console.log('❌ Socket已断开');
                UIManager.updateConnectionStatus(false);
            },
            connect_error: (err) => {
                console.error('Socket连接错误:', err);
                UIManager.updateConnectionStatus(false);
            },

            // 房间事件
            'room:joined': RoomManager.handleRoomJoined,
            'room:rejoined': RoomManager.handleRoomRejoined,
            'room:state-update': RoomManager.handleRoomStateUpdate,
            'room:player-joined': RoomManager.handlePlayerJoined,
            'room:player-left': RoomManager.handlePlayerLeft,
            'room:player-reconnected': RoomManager.handlePlayerReconnected,
            'room:player-ready': RoomManager.handlePlayerReady,
            'room:created': () => UIManager.refreshRooms(),
            'room:list-update': (data) => UIManager.renderRooms(data.rooms || []),

            // 游戏事件
            'game:started': EventHandler.handleGameStarted,
            'game:state': RoomManager.handleGameStateFromServer,
            'dice-rolled': DiceController.handleDiceRolled,
            'player-moved': EventHandler.handlePlayerMoved,
            'player-teleported': EventHandler.handlePlayerTeleported,
            'turn-ended': EventHandler.handleTurnEnded,
            'turn:ended': EventHandler.handleTurnEnded,
            'turn-extra': DiceController.handleTurnExtra,
            'turn:awaiting-end': EventHandler.handleTurnAwaitingEnd,
            'turn:extra-turn': EventHandler.handleTurnExtraTurn,
            'turn:skipped': EventHandler.handleTurnSkipped,

            // 地产事件
            'property-available': EventHandler.handlePropertyAvailable,
            'property-purchased': EventHandler.handlePropertyPurchased,
            'property-mortgaged': EventHandler.handlePropertyMortgaged,
            'property-unmortgaged': EventHandler.handlePropertyUnmortgaged,
            'house-updated': EventHandler.handleHouseUpdated,

            // 租金事件
            'rent-paid': EventHandler.handleRentPaid,
            'rent-exempt': EventHandler.handleRentExempt,
            'tax-paid': EventHandler.handleTaxPaid,
            'utility-paid': EventHandler.handleUtilityPaid,
            'transport-paid': EventHandler.handleTransportPaid,
            'station-paid': EventHandler.handleStationPaid,
            'station-ownership-updated': EventHandler.handleStationOwnershipUpdated,

            // 特殊格子事件
            'chance-drawn': EventHandler.handleChanceDrawn,
            'destiny-drawn': EventHandler.handleDestinyDrawn,
            'player-jailed': EventHandler.handlePlayerJailed,
            'jail-released': EventHandler.handleJailReleased,

            // 玩家状态事件
            'player-bankrupt': EventHandler.handlePlayerBankrupt,
            'bankruptcy-requested': EventHandler.handleBankruptcyRequested,
            'player:disconnected': EventHandler.handlePlayerDisconnected,
            'player:offline': EventHandler.handlePlayerOffline,

            // 拍卖事件
            'auction-started': AuctionManager.handleAuctionStarted,
            'auction-bid': AuctionManager.handleAuctionBid,
            'auction-skip': AuctionManager.handleAuctionSkip,
            'auction-next-turn': AuctionManager.handleAuctionNextTurn,
            'auction-ended': AuctionManager.handleAuctionEnded,
            'auction-countdown': AuctionManager.handleAuctionCountdown,

            // 游戏结束事件
            'game-ending': EventHandler.handleGameEnding,
            'game-ended': EventHandler.handleGameEnded,

            // 聊天事件
            'chat:message': (data) => UIManager.addChatMessage(data.senderName, data.message),

            // 交易事件
            'trade:offer': TradeManager.handleTradeOffer,
            'trade:accepted': TradeManager.handleTradeAccepted,
            'trade:rejected': TradeManager.handleTradeRejected,
            'trade:cancelled': TradeManager.handleTradeCancelled,
            'trade:completed': TradeManager.handleTradeCompleted
        });
    }

    // ==================== UI初始化 ====================
    function initUI() {
        // 初始化骰子
        DiceController.init();

        // 显示大厅页面
        UIManager.showLobbyPage();
    }

    // ==================== 事件监听 ====================
    function initEventListeners() {
        // DOM加载完成
        document.addEventListener('DOMContentLoaded', () => {
            // 绑定棋盘中心面板关闭按钮
            document.getElementById('panelCloseBtn')?.addEventListener('click', PropertyManager.closeBoardCenterPanel);
            document.getElementById('board-center-overlay')?.addEventListener('click', PropertyManager.closeBoardCenterPanel);

            // 房间码输入框
            const codeInput = document.getElementById('joinRoomCode');
            if (codeInput) {
                codeInput.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') RoomManager.joinByCode();
                });
            }
        });
    }

    // ==================== 检查宠物档案 ====================
    async function checkPetProfile() {
        try {
            const apiBase = window.API_BASE_URL || (location.protocol + '//' + location.host + (window.API_PORT ? ':' + window.API_PORT : ''));
            const token = Auth.getToken();
            const response = await fetch(`${apiBase}/api/pets`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (result.success && result.pets && result.pets.length > 0) {
                localStorage.setItem(Auth.STORAGE_KEYS.PETS, JSON.stringify(result.pets));
                UIManager.refreshRooms();
            } else {
                showNoPetProfileOverlay();
            }
        } catch (e) {
            const savedPets = localStorage.getItem(Auth.STORAGE_KEYS.PETS);
            if (!savedPets || JSON.parse(savedPets).length === 0) {
                showNoPetProfileOverlay();
            } else {
                UIManager.refreshRooms();
            }
        }
    }

    function showNoPetProfileOverlay() {
        const existing = document.getElementById('noPetOverlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'noPetOverlay';
        overlay.innerHTML = `
            <div class="no-pet-modal">
                <div class="no-pet-icon">🐾</div>
                <div class="no-pet-badge">宠物档案缺失</div>
                <h2 class="no-pet-title">还没有宠物档案</h2>
                <p class="no-pet-desc">
                    进入宠物大富翁游戏需要先创建宠物档案。<br>
                    快去给你的小可爱建个家吧！
                </p>
                <button class="no-pet-btn" onclick="goToPetPage()">
                    🐶 创建宠物档案
                </button>
                <button class="no-pet-btn-secondary" onclick="goBackHome()">
                    🏠 返回主页
                </button>
            </div>
        `;
        document.body.appendChild(overlay);

        requestAnimationFrame(() => {
            overlay.classList.add('visible');
        });
    }

    // ==================== 公开方法 ====================

    /**
     * 获取游戏配置
     */
    function getConfig() {
        return { ...config };
    }

    /**
     * 获取游戏状态
     */
    function getState() {
        return GameState.getState();
    }

    /**
     * 获取模块实例
     */
    function getModules() {
        return {
            config: { GameConfig, BOARD, COLOR_GROUPS },
            auth: Auth,
            socket: SocketManager,
            state: GameState,
            board: BoardRenderer,
            dice: DiceController,
            actions: GameActions,
            property: PropertyManager,
            auction: AuctionManager,
            trade: TradeManager,
            ui: UIManager,
            modals: ModalManager,
            room: RoomManager,
            events: EventHandler
        };
    }

    /**
     * 销毁游戏
     */
    function destroy() {
        SocketManager.disconnect();
        UIManager.stopRoomListAutoRefresh();
        GameState.reset();
        initialized = false;
        console.log('🎮 宠物大富翁已销毁');
    }

    // ==================== 返回公共接口 ====================
    return {
        init,
        getConfig,
        getState,
        getModules,
        destroy,

        // 快捷方法
        createRoom: RoomManager.createRoom,
        joinRoom: RoomManager.joinRoom,
        leaveRoom: RoomManager.leaveRoom,
        startGame: RoomManager.startGame,
        backToLobby: RoomManager.backToLobby,

        rollDice: GameActions.rollDice,
        endTurn: GameActions.endTurn,

        showRules: ModalManager.showRules,
        showHistory: ModalManager.showHistoryModal
    };
})();

// ==================== 暴露全局方法 ====================
// 为了向后兼容，将主要方法暴露到window
window.MonopolyGame = MonopolyGame;

// 初始化游戏
document.addEventListener('DOMContentLoaded', () => {
    MonopolyGame.init();
});
