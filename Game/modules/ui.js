/**
 * UI更新模块 - 宠物大富翁
 * =============================================
 * 处理游戏界面的更新和状态显示
 * =============================================
 */

const UIManager = (function() {
    'use strict';

    // ==================== 页面切换 ====================
    /**
     * 显示大厅页面
     */
    function showLobbyPage() {
        hideAllPages();
        const lobby = document.getElementById('lobby');
        if (lobby) {
            lobby.style.display = 'flex';
        }
    }

    /**
     * 显示等待页面
     */
    function showWaitingPage() {
        hideAllPages();
        const waiting = document.getElementById('waitingPage');
        if (waiting) {
            waiting.style.display = 'flex';
        }
    }

    /**
     * 显示游戏页面
     */
    function showGamePage() {
        hideAllPages();
        const game = document.getElementById('gameRoom');
        if (game) {
            game.style.display = 'flex';
        }
    }

    /**
     * 显示结算页面
     */
    function showSettlementPage() {
        hideAllPages();
        const settlement = document.getElementById('settlementPage');
        if (settlement) {
            settlement.style.display = 'flex';
        }
    }

    /**
     * 隐藏所有页面
     */
    function hideAllPages() {
        const pages = ['lobby', 'waitingPage', 'gameRoom', 'settlementPage'];
        pages.forEach(id => {
            const page = document.getElementById(id);
            if (page) {
                page.style.display = 'none';
            }
        });
    }

    // ==================== 更新UI ====================
    /**
     * 更新游戏UI
     */
    function updateUI() {
        updatePlayerList();
        updateCurrentPlayerDisplay();
        updateConnectionStatus(SocketManager.isConnected());
    }

    /**
     * 更新玩家列表
     */
    function updatePlayerList() {
        const container = document.getElementById('playerList');
        if (!container) return;

        const players = GameState.get('players') || [];
        const currentPlayerIndex = GameState.get('currentPlayerIndex');

        container.innerHTML = players.map((player, idx) => {
            const isCurrent = idx === currentPlayerIndex;
            const isBankrupt = player.bankrupt;
            const avatar = player.avatar || GameConfig.PLAYER.AVATARS[idx] || '?';
            const color = GameConfig.PLAYER.COLORS[idx] || '#888';
            const propertyCount = GameState.getPlayerProperties(idx).length;

            return `
                <div class="player-item ${isCurrent ? 'active' : ''} ${isBankrupt ? 'bankrupt' : ''}"
                     onclick="openTradeModal(${idx})"
                     style="border-color: ${isCurrent ? '#FFD700' : 'transparent'}">
                    <div class="avatar" style="color: ${color}">
                        ${player.petAvatar ? `<img src="${player.petAvatar}" alt="">` : avatar}
                    </div>
                    <div class="info">
                        <div class="name">${player.name || '玩家' + (idx + 1)}</div>
                        <div class="money" style="color: ${player.money < 0 ? '#E74C3C' : '#27AE60'}">
                            💰 $${player.money || 0}
                        </div>
                        <div class="properties">拥有 ${propertyCount} 处地产</div>
                    </div>
                    ${isCurrent ? '<div class="turn-badge">回合中</div>' : ''}
                </div>
            `;
        }).join('');
    }

    /**
     * 更新当前玩家显示
     */
    function updateCurrentPlayerDisplay() {
        const current = GameState.getCurrentPlayer();
        if (!current) return;

        const displayEl = document.getElementById('currentPlayerDisplay');
        if (displayEl) {
            const idx = GameState.get('currentPlayerIndex');
            const color = GameConfig.PLAYER.COLORS[idx] || '#888';

            displayEl.innerHTML = `
                <div class="current-player-avatar" style="color: ${color}">
                    ${current.petAvatar ? `<img src="${current.petAvatar}" alt="">` : (current.avatar || GameConfig.PLAYER.AVATARS[idx])}
                </div>
                <div class="current-player-name">${current.name}</div>
                <div class="current-player-label">当前回合</div>
            `;
        }
    }

    /**
     * 更新玩家资金显示
     * @param {number} playerIndex - 玩家索引
     */
    function updatePlayerMoneyDisplay(playerIndex) {
        const player = GameState.get('players')?.[playerIndex];
        if (!player) return;

        const moneyEl = document.querySelector(`#playerList .player-item:nth-child(${playerIndex + 1}) .money`);
        if (moneyEl) {
            moneyEl.textContent = `💰 $${player.money || 0}`;
            moneyEl.style.color = player.money < 0 ? '#E74C3C' : '#27AE60';
        }
    }

    // ==================== 连接状态 ====================
    /**
     * 更新连接状态显示
     * @param {boolean} connected - 是否已连接
     */
    function updateConnectionStatus(connected) {
        const el = document.getElementById('connectionStatus');
        if (el) {
            el.className = 'status-indicator ' + (connected ? 'online' : 'offline');
            el.textContent = connected ? '已连接' : '未连接';
        }
    }

    // ==================== 游戏日志 ====================
    /**
     * 添加游戏日志
     * @param {string} message - 日志消息
     * @param {string} type - 日志类型 (good/bad/info)
     * @param {Object} moneyInfo - 钱财明细信息 { playerName, change, total, reason }
     */
    function addLog(message, type = '', moneyInfo = null) {
        const container = document.getElementById('gameLog');
        if (!container) return;

        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;

        let logText = message;

        // 如果有钱财信息，添加钱财明细
        if (moneyInfo) {
            const changeStr = moneyInfo.change >= 0 ? `+$${moneyInfo.change}` : `-$${Math.abs(moneyInfo.change)}`;
            logText += ` | ${changeStr} | 总计: $${moneyInfo.total}`;
        }

        entry.textContent = logText;

        // 插入到最前面（新日志在顶部）
        if (container.firstChild) {
            container.insertBefore(entry, container.firstChild);
        } else {
            container.appendChild(entry);
        }

        // 限制日志数量
        while (container.children.length > 50) {
            container.removeChild(container.lastChild);
        }

        // 同步到GameState
        GameState.addLog(logText, type);
    }

    /**
     * 清空游戏日志
     */
    function clearLogs() {
        const container = document.getElementById('gameLog');
        if (container) {
            container.innerHTML = '';
        }
        GameState.clearLogs();
    }

    /**
     * 根据事件类型获取日志样式类型
     * @param {Object} event - 事件对象
     * @returns {string} 日志类型
     */
    function getEventType(event) {
        const typeMap = {
            // 正面事件（绿色）
            'extra-turn': 'good',
            'property-bought': 'good',
            'auction-won': 'good',
            'pass-start': 'good',
            'arrive-start': 'good',
            'trade-completed': 'good',
            'jail-released': 'good',
            'property-upgraded': 'good',
            'property-sold': 'good',
            // 负面事件（红色）
            'rent-paid': 'bad',
            'tax': 'bad',
            'bankruptcy': 'bad',
            'go-to-jail': 'bad',
            'utility-paid': 'bad',
            'transport-paid': 'bad',
            'station-paid': 'bad',
            // 中性事件
            'property-skipped': '',
            'chance': '',
            'destiny': '',
            'property-mortgaged': '',
            'property-unmortgaged': '',
            'auction-started': '',
            'auction-ended': '',
            'turn-ended': '',
            'dice-rolled': '',
            'pass-jail': '',
            'free-parking': '',
            'rent-exempt': ''
        };
        return typeMap[event.type] || '';
    }

    /**
     * 恢复游戏日志
     * @param {Array} events - 事件数组
     */
    function restoreLogs(events) {
        if (!events || events.length === 0) return;

        const container = document.getElementById('gameLog');
        if (!container) return;

        // 清空现有日志
        container.innerHTML = '';

        // 显示所有保存的事件（最多200条），按时间倒序
        const recentEvents = events.slice(-200).reverse();
        recentEvents.forEach(event => {
            const entry = document.createElement('div');
            entry.className = `log-entry ${getEventType(event)}`;

            let logText = `[${event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString()}] ${event.message || ''}`;

            // 如果事件包含钱财信息，添加钱财明细
            if (event.money !== undefined && event.totalMoney !== undefined) {
                const changeStr = event.money >= 0 ? `+$${event.money}` : `-$${Math.abs(event.money)}`;
                logText += ` | ${changeStr} | 总计: $${event.totalMoney}`;
            }

            entry.textContent = logText;
            // 使用 insertBefore 将最新日志添加到开头
            if (container.firstChild) {
                container.insertBefore(entry, container.firstChild);
            } else {
                container.appendChild(entry);
            }
        });
    }

    // ==================== 回合结束按钮 ====================
    /**
     * 更新回合结束按钮状态
     */
    function updateEndTurnButton() {
        const btn = document.getElementById('endTurnBtn');
        if (!btn) return;

        const current = GameState.getCurrentPlayer();
        const isMyTurn = current && current.id === GameState.get('localPlayerId');

        // 有待处理的购买弹窗时，禁止结束回合
        if (GameState.get('waitingForBuy') && GameState.get('pendingProperty')) {
            btn.disabled = true;
            btn.style.display = 'inline-block';

            const hintEl = document.getElementById('endTurnHint');
            if (hintEl) {
                hintEl.textContent = `请先处理购买弹窗：${GameState.get('pendingProperty').name}`;
                hintEl.style.color = 'var(--bad)';
                hintEl.style.display = 'block';
            }
            return;
        }

        // 只有当玩家现金大于等于0时才允许结束回合
        const canEndTurn = isMyTurn && GameState.get('waitingForEndTurn') && current.money >= 0;

        btn.disabled = !canEndTurn;
        btn.style.display = GameState.get('waitingForEndTurn') && isMyTurn ? 'inline-block' : 'none';

        // 更新提示文本
        const hintEl = document.getElementById('endTurnHint');
        if (hintEl) {
            if (GameState.get('waitingForEndTurn') && isMyTurn) {
                if (current.money < 0) {
                    hintEl.textContent = '⚠️ 现金为负！请通过交易或抵押房产使现金变为正数';
                    hintEl.style.color = 'var(--bad)';
                } else {
                    hintEl.textContent = '请选择结束回合';
                    hintEl.style.color = 'var(--info)';
                }
                hintEl.style.display = 'block';
            } else {
                hintEl.style.display = 'none';
            }
        }
    }

    // ==================== 入狱保释按钮 ====================
    /**
     * 更新入狱保释按钮
     */
    function updateJailFineButton() {
        const btn = document.getElementById('payJailFineBtn');
        const current = GameState.getCurrentPlayer();

        if (current && current.id === GameState.get('localPlayerId') && current.inJail) {
            btn.style.display = 'block';
            btn.disabled = false;
            btn.textContent = `💰 支付 $${GameConfig.JAIL_FINE} 保释金出狱`;
        } else {
            btn.style.display = 'none';
        }
    }

    // ==================== 房间列表刷新 ====================
    let roomListRefreshInterval = null;

    function startRoomListAutoRefresh() {
        if (roomListRefreshInterval) return;
        refreshRooms();
        roomListRefreshInterval = setInterval(refreshRooms, 5000);
    }

    function stopRoomListAutoRefresh() {
        if (roomListRefreshInterval) {
            clearInterval(roomListRefreshInterval);
            roomListRefreshInterval = null;
        }
    }

    function refreshRooms() {
        SocketManager.emit('room:list', {}, (res) => {
            if (res.success) {
                renderRooms(res.rooms || []);
            }
        });
    }

    /**
     * 渲染房间列表
     * @param {Array} rooms - 房间数组
     */
    function renderRooms(rooms) {
        const list = document.getElementById('roomList');
        const countEl = document.getElementById('roomCount');

        if (!list) return;

        if (countEl) {
            countEl.textContent = rooms.length;
        }

        if (rooms.length === 0) {
            list.innerHTML = `
                <div class="empty-room-list">
                    <p>暂无房间</p>
                    <p>创建一个新房间开始游戏吧！</p>
                </div>
            `;
            return;
        }

        list.innerHTML = rooms.map(room => `
            <div class="room-item" onclick="joinRoom('${room.code}')">
                <div class="room-item-info">
                    <div class="room-item-icon">🐾</div>
                    <div>
                        <div style="font-weight: bold; margin-bottom: 4px">${room.name || '房间'}</div>
                        <div style="font-size: 0.9rem; color: rgba(30,41,59,0.6)">
                            房间码: ${room.code} | 玩家: ${room.playerCount || 0}/${GameConfig.PLAYER.MAX_PLAYERS}
                        </div>
                    </div>
                </div>
                <button class="btn btn-sm btn-primary">加入</button>
            </div>
        `).join('');
    }

    // ==================== 等待房间玩家列表 ====================
    /**
     * 更新等待房间的玩家列表
     */
    function updateWaitingPlayers() {
        const container = document.getElementById('waitingPlayers');
        const roomCodeEl = document.getElementById('roomCode');
        if (!container) return;

        const room = GameState.get('currentRoom');
        if (!room) return;

        // 显示房间码
        if (roomCodeEl) {
            roomCodeEl.textContent = `房间码: ${room.code}`;
        }

        // 渲染玩家列表
        container.innerHTML = room.players.map((player, idx) => {
            const isHost = player.id === room.hostId;
            const isReady = GameState.get('playerReady')?.[player.id];
            const avatar = player.avatar || GameConfig.PLAYER.AVATARS[idx] || '?';
            const color = GameConfig.PLAYER.COLORS[idx] || '#888';

            return `
                <div class="waiting-player-item ${isReady ? 'ready' : ''}">
                    <div class="waiting-player-avatar" style="color: ${color}">
                        ${player.petAvatar ? `<img src="${player.petAvatar}" alt="">` : avatar}
                    </div>
                    <div class="waiting-player-name">${player.name || '玩家' + (idx + 1)}</div>
                    ${isHost ? '<span class="host-badge">房主</span>' : ''}
                    <span class="ready-badge ${isReady ? 'ready' : ''}">${isReady ? '已准备' : '等待中'}</span>
                </div>
            `;
        }).join('');

        // 更新准备按钮状态
        const readyBtn = document.getElementById('readyBtn');
        if (readyBtn) {
            const localPlayerId = GameState.get('localPlayerId');
            const isReady = GameState.get('playerReady')?.[localPlayerId];
            readyBtn.textContent = isReady ? '取消准备' : '准备';
            readyBtn.className = `btn ${isReady ? 'btn-secondary' : 'btn-primary'}`;
        }

        // 更新开始游戏按钮（仅房主可见）
        const startBtn = document.getElementById('startGameBtn');
        if (startBtn) {
            const allReady = room.players.length >= GameConfig.PLAYER.MIN_PLAYERS &&
                room.players.every(p => GameState.get('playerReady')?.[p.id] || p.id === room.hostId);

            startBtn.disabled = !allReady;
            startBtn.style.display = GameState.get('isHost') ? 'inline-block' : 'none';
        }
    }

    // ==================== 聊天消息 ====================
    /**
     * 添加聊天消息
     * @param {string} sender - 发送者名称
     * @param {string} message - 消息内容
     */
    function addChatMessage(sender, message) {
        const container = document.getElementById('chatMessages');
        if (!container) return;

        const msgEl = document.createElement('div');
        msgEl.className = 'chat-message';
        msgEl.innerHTML = `<strong>${sender}:</strong> ${message}`;

        container.appendChild(msgEl);
        container.scrollTop = container.scrollHeight;
    }

    // ==================== 结算页面 ====================
    /**
     * 显示获胜者
     * @param {Object} winner - 获胜者信息
     * @param {Array} rankings - 排名数组
     */
    function showWinner(winner, rankings) {
        showSettlementPage();

        const container = document.getElementById('winnerSection');
        if (!container) return;

        const winnerColor = winner ? GameConfig.PLAYER.COLORS[winner.index] || '#FFD700' : '#FFD700';

        container.innerHTML = `
            <div class="trophy">🏆</div>
            <div class="settlement-title">游戏结束！</div>
            ${winner ? `
                <div class="winner-avatar" style="color: ${winnerColor}">
                    ${winner.petAvatar ? `<img src="${winner.petAvatar}" alt="">` : (winner.avatar || '🏆')}
                </div>
                <div class="winner-name" style="color: ${winnerColor}">${winner.name || '玩家'}</div>
            ` : ''}
        `;

        // 渲染排名
        const rankingsEl = document.getElementById('rankings');
        if (rankingsEl && rankings) {
            rankingsEl.innerHTML = rankings.map((player, idx) => {
                const color = GameConfig.PLAYER.COLORS[player.index] || '#888';
                const rankClass = idx === 0 ? 'first' : '';

                return `
                    <div class="ranking-item ${rankClass}">
                        <div class="rank-number rank-${idx + 1}">${idx + 1}</div>
                        <div class="ranking-avatar" style="color: ${color}">
                            ${player.petAvatar ? `<img src="${player.petAvatar}" alt="">` : (player.avatar || GameConfig.PLAYER.AVATARS[player.index])}
                        </div>
                        <div class="ranking-name">${player.name || '玩家'}</div>
                        <div class="ranking-money">💰 $${player.money || 0}</div>
                    </div>
                `;
            }).join('');
        }
    }

    // ==================== 公共接口 ====================
    return {
        showLobbyPage,
        showWaitingPage,
        showGamePage,
        showSettlementPage,
        hideAllPages,
        updateUI,
        updatePlayerList,
        updateCurrentPlayerDisplay,
        updatePlayerMoneyDisplay,
        updateConnectionStatus,
        addLog,
        clearLogs,
        restoreLogs,
        updateEndTurnButton,
        updateJailFineButton,
        startRoomListAutoRefresh,
        stopRoomListAutoRefresh,
        refreshRooms,
        renderRooms,
        updateWaitingPlayers,
        addChatMessage,
        showWinner
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = UIManager;
}
