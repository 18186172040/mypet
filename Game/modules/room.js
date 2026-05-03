/**
 * 房间管理模块 - 宠物大富翁
 * =============================================
 * 处理房间创建、加入、管理等功能
 * =============================================
 */

const RoomManager = (function() {
    'use strict';

    // ==================== 创建房间 ====================
    /**
     * 创建房间
     */
    function createRoom() {
        const roomName = document.getElementById('roomNameInput')?.value || '宠物大富翁房间';

        SocketManager.emit('room:create', { name: roomName }, (res) => {
            if (res.success) {
                GameState.setRoom(res.room);
                GameState.setLocalPlayer(0);
                GameState.set('isHost', true);

                // 保存房间会话
                saveRoomSession(res.room);

                UIManager.showWaitingPage();
                UIManager.updateWaitingPlayers();
                UIManager.addChatMessage('系统', '房间创建成功！');
            } else {
                alert(`创建房间失败: ${res.error}`);
            }
        });
    }

    // ==================== 加入房间 ====================
    /**
     * 通过房间码加入
     */
    function joinByCode() {
        const code = document.getElementById('joinRoomCode')?.value?.toUpperCase();
        if (!code) {
            alert('请输入房间码');
            return;
        }
        joinRoom(code);
    }

    /**
     * 加入房间
     * @param {string} code - 房间码
     */
    function joinRoom(code) {
        SocketManager.emit('room:join', { code }, (res) => {
            if (res.success) {
                GameState.setRoom(res.room);
                GameState.setLocalPlayer(res.playerIndex);

                saveRoomSession(res.room);

                UIManager.showWaitingPage();
                setTimeout(() => UIManager.updateWaitingPlayers(), 50);
                UIManager.addChatMessage('系统', '加入房间成功！');
            } else {
                alert(`加入房间失败: ${res.error}`);
            }
        });
    }

    // ==================== 离开房间 ====================
    /**
     * 离开房间
     */
    function leaveRoom() {
        SocketManager.emit('room:leave', {}, (res) => {
            GameState.reset();
            clearRoomSession();
            UIManager.showLobbyPage();
            UIManager.refreshRooms();
        });
    }

    // ==================== 准备/取消准备 ====================
    /**
     * 切换准备状态
     */
    function toggleReady() {
        const localPlayerId = GameState.get('localPlayerId');
        const isReady = GameState.get('playerReady')?.[localPlayerId];

        SocketManager.emit('room:ready', { ready: !isReady }, (res) => {
            if (res.success) {
                GameState.set('playerReady', {
                    ...GameState.get('playerReady'),
                    [localPlayerId]: !isReady
                });
                UIManager.updateWaitingPlayers();
            }
        });
    }

    // ==================== 开始游戏 ====================
    /**
     * 开始游戏（仅房主可用）
     */
    function startGame() {
        if (!GameState.get('isHost')) {
            alert('只有房主才能开始游戏');
            return;
        }

        SocketManager.emit('game:start', {}, (res) => {
            if (res.success) {
                GameState.set('gameStarted', true);
                UIManager.addLog('🎮 游戏开始！', 'good');
            } else {
                alert(`开始游戏失败: ${res.error}`);
            }
        });
    }

    // ==================== 重新连接 ====================
    /**
     * 检查并尝试重新连接
     */
    function checkReconnect() {
        const saved = sessionStorage.getItem('currentRoom');
        if (!saved) return;

        try {
            const { roomCode, playerId } = JSON.parse(saved);
            if (!roomCode || !playerId) return;

            const petInfo = Auth.getUserPetInfo();
            GameState.set('isReconnecting', true);

            SocketManager.emit('room:rejoin', {
                roomCode,
                playerId,
                userId: petInfo?.userId
            }, (res) => {
                GameState.set('isReconnecting', false);

                if (res.success) {
                    console.log('✅ 重新加入房间成功');
                    GameState.setRoom(res.room);
                    GameState.setLocalPlayer(res.playerIndex);
                    GameState.set('isHost', res.room.hostId === GameState.get('localPlayerId'));

                    // 更新玩家准备状态
                    const readyMap = {};
                    res.room.players.forEach(p => {
                        readyMap[p.id] = p.ready === true;
                    });
                    GameState.set('playerReady', readyMap);

                    if (res.room.status === 'playing' && res.gameState) {
                        // 恢复游戏状态
                        handleGameStateFromServer({ gameState: res.gameState });

                        UIManager.showGamePage();
                        BoardRenderer.initBoard();
                        BoardRenderer.renderAllPieces();
                        UIManager.updateUI();
                        DiceController.updateRollButtonState();
                        UIManager.updateEndTurnButton();

                        if (res.pendingTrade) {
                            GameState.setPendingTrade(res.pendingTrade);
                            TradeManager.showTradeNotification(res.pendingTrade);
                        }

                        UIManager.addLog('🔄 已恢复游戏状态');
                    } else {
                        UIManager.showWaitingPage();
                        UIManager.updateWaitingPlayers();
                    }
                } else {
                    clearRoomSession();
                }
            });
        } catch (e) {
            clearRoomSession();
        }
    }

    // ==================== 保存/清除会话 ====================
    /**
     * 保存房间会话
     * @param {Object} room - 房间对象
     */
    function saveRoomSession(room) {
        const localPlayerId = GameState.get('localPlayerId');
        sessionStorage.setItem('currentRoom', JSON.stringify({
            roomCode: room.code,
            playerId: localPlayerId
        }));
    }

    /**
     * 清除房间会话
     */
    function clearRoomSession() {
        sessionStorage.removeItem('currentRoom');
    }

    // ==================== 发送聊天消息 ====================
    /**
     * 发送聊天消息
     */
    function sendChat() {
        const input = document.getElementById('chatInput');
        if (!input) return;

        const message = input.value.trim();
        if (!message) return;

        SocketManager.emit('chat:send', { message }, (res) => {
            if (!res.success) {
                console.error('发送消息失败:', res.error);
            }
        });

        input.value = '';
    }

    /**
     * 聊天输入框按键事件
     * @param {KeyboardEvent} e
     */
    function handleChatKeypress(e) {
        if (e.key === 'Enter') {
            sendChat();
        }
    }

    // ==================== 返回大厅 ====================
    /**
     * 返回大厅
     */
    function backToLobby() {
        GameState.reset();
        clearRoomSession();
        UIManager.showLobbyPage();
        UIManager.refreshRooms();
    }

    /**
     * 再来一局
     */
    function playAgain() {
        backToLobby();
        setTimeout(() => createRoom(), 300);
    }

    /**
     * 刷新游戏状态
     */
    function refreshGame() {
        const room = GameState.get('currentRoom');
        if (room) {
            SocketManager.emit('room:state', {}, (res) => {
                if (res.success && res.room) {
                    GameState.setRoom(res.room);
                }
            });
        }
    }

    // ==================== 事件处理 ====================
    /**
     * 处理房间加入
     * @param {Object} data
     */
    function handleRoomJoined(data) {
        GameState.setRoom(data.room);
        GameState.setLocalPlayer(data.playerIndex);
        GameState.set('isHost', data.room.hostId === GameState.get('localPlayerId'));

        const readyMap = {};
        data.room.players.forEach(p => {
            readyMap[p.id] = p.ready === true;
        });
        GameState.set('playerReady', readyMap);

        saveRoomSession(data.room);
        UIManager.showWaitingPage();
        setTimeout(() => UIManager.updateWaitingPlayers(), 50);
        UIManager.addChatMessage('系统', '加入房间成功！');
    }

    /**
     * 处理房间重新加入
     * @param {Object} data
     */
    function handleRoomRejoined(data) {
        if (GameState.get('isReconnecting')) return;

        GameState.setRoom(data.room);
        GameState.setLocalPlayer(data.playerIndex);
        GameState.set('isHost', data.room.hostId === GameState.get('localPlayerId'));

        const readyMap = {};
        data.room.players.forEach(p => {
            readyMap[p.id] = p.ready === true;
        });
        GameState.set('playerReady', readyMap);

        if (data.room.status === 'playing') {
            UIManager.addChatMessage('系统', '重新连接成功！游戏进行中...');
            if (data.gameState) {
                handleGameStateFromServer({ gameState: data.gameState });
            }
            GameState.set('gameStarted', true);
            UIManager.showGamePage();
            BoardRenderer.initBoard();
            BoardRenderer.renderAllPieces();
            UIManager.updateUI();
            DiceController.updateRollButtonState();
        } else {
            UIManager.showWaitingPage();
            setTimeout(() => UIManager.updateWaitingPlayers(), 50);
            UIManager.addChatMessage('系统', '重新连接成功！');
        }
    }

    /**
     * 处理房间状态更新
     * @param {Object} data
     */
    function handleRoomStateUpdate(data) {
        if (!data?.room) return;
        GameState.setRoom(data.room);

        const readyMap = {};
        data.room.players.forEach(p => {
            readyMap[p.id] = p.ready === true;
        });
        GameState.set('playerReady', readyMap);

        if (document.getElementById('waitingPage')?.style.display !== 'none') {
            UIManager.updateWaitingPlayers();
        }
    }

    /**
     * 处理玩家加入
     * @param {Object} data
     */
    function handlePlayerJoined(data) {
        if (!GameState.get('currentRoom') || !data.player) return;

        const exists = GameState.get('currentRoom').players.some(p => p.id === data.player.id);
        if (!exists) {
            GameState.get('currentRoom').players.push(data.player);
        }

        GameState.set('playerReady', {
            ...GameState.get('playerReady'),
            [data.player.id]: data.player.ready === true
        });

        UIManager.addChatMessage('系统', `${data.player.name} 加入了房间`);
        UIManager.updateWaitingPlayers();
    }

    /**
     * 处理玩家离开
     * @param {Object} data
     */
    function handlePlayerLeft(data) {
        if (!GameState.get('currentRoom')) return;

        GameState.get('currentRoom').players = GameState.get('currentRoom').players.filter(
            p => p.id !== data.playerId
        );

        if (data.newHostId) {
            GameState.set('isHost', data.newHostId === GameState.get('localPlayerId'));
        }

        UIManager.addChatMessage('系统', `${data.playerName} 离开了房间`);
        UIManager.updateWaitingPlayers();
    }

    /**
     * 处理玩家重新连接
     * @param {Object} data
     */
    function handlePlayerReconnected(data) {
        if (!GameState.get('currentRoom')) return;

        const roomPlayer = GameState.get('currentRoom').players.find(p => p.id === data.playerId);
        if (roomPlayer) roomPlayer.connected = true;

        const gamePlayer = GameState.get('players')?.find(p => p.id === data.playerId);
        if (gamePlayer) gamePlayer.connected = true;

        UIManager.addChatMessage('系统', `${data.playerName} 重新连接了`);
        UIManager.addLog(`🟢 ${data.playerName} 重新连接成功！`, 'good');

        if (document.getElementById('waitingPage')?.style.display !== 'none') {
            UIManager.updateWaitingPlayers();
        }

        UIManager.updateUI();
        BoardRenderer.renderAllPieces();
    }

    /**
     * 处理玩家准备状态更新
     * @param {Object} data
     */
    function handlePlayerReady(data) {
        if (!GameState.get('currentRoom')) return;

        const player = GameState.get('currentRoom').players.find(p => p.id === data.playerId);
        if (player) player.ready = data.ready;

        GameState.set('playerReady', {
            ...GameState.get('playerReady'),
            [data.playerId]: data.ready
        });

        UIManager.updateWaitingPlayers();
    }

    // ==================== 从服务器处理游戏状态 ====================
    /**
     * 处理从服务器恢复的游戏状态
     * @param {Object} data
     */
    function handleGameStateFromServer(data) {
        if (!data?.gameState) return;

        const gs = data.gameState;
        const currentPlayer = gs.players[gs.currentPlayerIndex];
        const isMyTurn = currentPlayer?.id === GameState.get('localPlayerId');
        const hasRolledDice = gs.diceRolled;
        const isInJail = currentPlayer?.inJail;

        // 从后端恢复等待状态（如果有），否则根据规则计算
        let waitingForDice = gs.waitingForDice !== undefined ? gs.waitingForDice : (!hasRolledDice && isMyTurn);
        let waitingForEndTurn = gs.waitingForEndTurn !== undefined ? gs.waitingForEndTurn : (hasRolledDice && isMyTurn);

        // 如果当前玩家在狱中，不允许掷骰（需要先支付保释金）
        if (isInJail) {
            waitingForDice = false;
            // 狱中玩家总是等待结束回合（除非刚支付保释金或掷出相同点数）
            if (!gs.waitingForDice) {
                waitingForEndTurn = true;
            }
        }

        GameState.update({
            players: gs.players,
            currentPlayerIndex: gs.currentPlayerIndex,
            properties: gs.properties || {},
            mortgagedProperties: gs.mortgagedProperties || {},
            propertyHouses: gs.propertyHouses || {},
            gameStarted: true,
            diceRolled: hasRolledDice,
            pendingPropertyCellId: gs.pendingPropertyCellId || null,
            waitingForDice,
            waitingForEndTurn
        });

        // 恢复购买弹窗状态
        // 注意：双数情况下 diceRolled=false，非双数情况下 diceRolled=true
        // 所以不能依赖 diceRolled 来判断是否显示购买弹窗
        // 只要有 pendingPropertyCellId 且是当前玩家回合且地产未被购买，就显示弹窗
        const hasPendingProperty = gs.pendingPropertyCellId !== null && gs.pendingPropertyCellId !== undefined;

        if (isMyTurn && hasPendingProperty) {
            const localPlayer = GameState.get('players')?.find(p => p.id === GameState.get('localPlayerId'));
            const pendingCellId = gs.pendingPropertyCellId;
            const propKey = String(pendingCellId);
            // 只要地产未被购买，就显示购买弹窗
            const isPropertyOwned = gs.properties && (gs.properties[propKey] !== undefined || gs.properties[pendingCellId] !== undefined);

            if (localPlayer && !isPropertyOwned) {
                const cell = BOARD[pendingCellId];
                // 支持所有可购买的格子类型：land（地产）、utility（公共设施）、station（站点）、transport（交通设施）
                if (cell && (cell.type === 'land' || cell.type === 'utility' || cell.type === 'station' || cell.type === 'transport')) {
                    GameState.setWaitingForBuy(true, cell);
                    setTimeout(() => {
                        if (GameState.isWaitingForBuy() && GameState.get('pendingProperty')) {
                            PropertyManager.showBuyModal(cell);
                        }
                    }, 500);
                }
            }
        }

        // 恢复日志
        if (gs.events && gs.events.length > 0) {
            UIManager.restoreLogs(gs.events);
        }

        // 恢复拍卖状态
        if (gs.auction && gs.auction.status === 'active') {
            GameState.setAuction(gs.auction);
            AuctionManager.showAuctionModal({
                cell: gs.auction.cell,
                startPrice: gs.auction.startPrice,
                highestBid: gs.auction.highestBid,
                highestBidder: gs.auction.highestBidder,
                highestBidderId: gs.auction.highestBidderId,
                participants: gs.auction.participants?.map(pid => {
                    const p = gs.players.find(pl => pl.id === pid);
                    return p ? { id: p.id, name: p.name, money: p.money, avatar: p.avatar } : { id: pid, name: '?', money: 0 };
                }) || [],
                currentBidder: (() => {
                    const currentPid = gs.auction.participants?.[gs.auction.currentBidderIndex];
                    const p = gs.players.find(pl => pl.id === currentPid);
                    return p ? { id: p.id, name: p.name } : null;
                })(),
                countdownEnd: gs.auction.countdownEnd,
                bids: gs.auction.bids || {},
                players: gs.players.map((p, idx) => ({
                    id: p.id, name: p.name, money: p.money,
                    position: p.position, properties: p.properties, bankrupt: p.bankrupt
                }))
            });
        } else {
            AuctionManager.closeAuctionModal();
        }

        BoardRenderer.renderAllPieces();
        BoardRenderer.updateAllPropertyIndicators();
        UIManager.updateUI();
        DiceController.updateRollButtonState();
        UIManager.updateEndTurnButton();
    }

    // ==================== 公共接口 ====================
    return {
        createRoom,
        joinByCode,
        joinRoom,
        leaveRoom,
        toggleReady,
        startGame,
        checkReconnect,
        saveRoomSession,
        clearRoomSession,
        sendChat,
        handleChatKeypress,
        backToLobby,
        playAgain,
        refreshGame,
        handleRoomJoined,
        handleRoomRejoined,
        handleRoomStateUpdate,
        handlePlayerJoined,
        handlePlayerLeft,
        handlePlayerReconnected,
        handlePlayerReady,
        handleGameStateFromServer
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = RoomManager;
}
