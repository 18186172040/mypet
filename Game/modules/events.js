/**
 * 游戏事件处理模块 - 宠物大富翁
 * =============================================
 * 处理游戏中的各类事件（租金、税务、机会卡、命运卡等）
 * =============================================
 */

const EventHandler = (function() {
    'use strict';

    // ==================== 回合事件 ====================
    /**
     * 处理回合结束
     * @param {Object} data - 回合数据
     */
    function handleTurnEnded(data) {
        const players = GameState.get('players') || [];
        const idx = players.findIndex(p => p.id === data.nextPlayerId);
        if (idx >= 0) GameState.set('currentPlayerIndex', idx);

        if (data.players) {
            data.players.forEach(p => {
                GameState.updatePlayer(p);
            });
        }

        // 重置回合状态
        GameState.setDiceRolled(false);
        GameState.set('waitingForEndTurn', false);
        GameState.set('waitingForBuy', false);
        BoardRenderer.clearCellHighlight();

        // 新回合开始，所有玩家都可以掷骰子（入狱玩家也可以掷骰子尝试出狱）
        GameState.setWaitingForDice(true);

        BoardRenderer.renderAllPieces();
        GameActions.resetDice();
        GameActions.updateRollButtonState();
        GameActions.updateEndTurnButtonState();
        GameActions.updateJailFineButton();
        UIManager.updateUI();
    }

    /**
     * 处理回合等待结束状态
     * @param {Object} data - 等待数据
     */
    function handleTurnAwaitingEnd(data) {
        GameState.set('waitingForEndTurn', true);
        GameState.setWaitingForDice(false);

        if (data.canEndTurn) {
            GameState.addLog(`⏳ ${data.playerName} 需要选择结束回合或进行交易/抵押`, 'info');
        } else {
            GameState.addLog(`⚠️ ${data.playerName} 现金为负数，无法结束回合！`, 'bad');
        }

        UIManager.updateEndTurnButton();
        UIManager.updateUI();
    }

    /**
     * 处理回合跳过
     * @param {Object} data - 跳过数据
     */
    function handleTurnSkipped(data) {
        GameState.addLog(`⏭️ ${data.playerName} 跳过了回合`, 'info');
    }

    /**
     * 处理额外回合
     * @param {Object} data - 额外回合数据
     */
    function handleTurnExtraTurn(data) {
        GameState.setWaitingForDice(true);
        GameState.setDiceRolled(false);
        GameState.setAnimating(false);
        GameState.set('waitingForEndTurn', false);
        GameState.addLog(data.message, 'good');

        GameActions.resetDice();
        GameActions.updateRollButtonState();
        GameActions.updateEndTurnButtonState();
        UIManager.updateUI();
    }

    /**
     * 结束回合
     */
    function endTurn() {
        const current = GameState.getCurrentPlayer();
        if (!current || current.id !== GameState.get('localPlayerId')) return;

        if (GameState.isWaitingForBuy() && GameState.get('pendingProperty')) {
            GameState.addLog(`⚠️ 请先处理购买弹窗，不能直接结束回合`, 'bad');
            PropertyManager.showBuyModal(GameState.get('pendingProperty'));
            return;
        }

        const btn = document.getElementById('endTurnBtn');
        if (btn) btn.disabled = true;

        SocketManager.emit('game:end-turn', {}, (res) => {
            if (res.success) {
                GameState.addLog(`🔄 回合结束，轮到下一位玩家`, 'good');
                GameState.set('waitingForEndTurn', false);
                UIManager.updateEndTurnButton();
            } else {
                GameState.addLog(`❌ ${res.message || res.error}`, 'bad');
                if (btn) btn.disabled = false;
                UIManager.updateEndTurnButton();
            }
        });
    }

    // ==================== 玩家移动 ====================
    /**
     * 处理玩家移动
     * @param {Object} data - 移动数据
     */
    function handlePlayerMoved(data) {
        if (data.players) {
            data.players.forEach(p => {
                const existing = GameState.get('players')?.find(e => e.id === p.id);
                if (existing) Object.assign(existing, p);
            });
        }
        BoardRenderer.animatePlayerMove(data.playerId, data.from, data.to, data.path);
    }

    /**
     * 处理玩家传送
     * @param {Object} data - 传送数据
     */
    function handlePlayerTeleported(data) {
        if (data.players) {
            data.players.forEach(p => {
                const existing = GameState.get('players')?.find(e => e.id === p.id);
                if (existing) Object.assign(existing, p);
            });
        }
        const playerIdx = GameState.get('players')?.findIndex(p => p.id === data.playerId);
        if (playerIdx >= 0) {
            BoardRenderer.renderPiece(data.to, playerIdx);
        }
    }

    // ==================== 地产事件 ====================
    /**
     * 处理地产可用
     * @param {Object} data - 地产数据
     */
    function handlePropertyAvailable(data) {
        if (data.playerId === GameState.get('localPlayerId') || !data.playerId) {
            GameState.setWaitingForBuy(true, data.cell);
            GameState.set('pendingPropertyCellId', data.cell?.id);
            PropertyManager.showBuyModal(data.cell);
        }
    }

    /**
     * 处理地产购买
     * @param {Object} data - 购买数据
     */
    function handlePropertyPurchased(data) {
        GameState.addLog(`💰 ${data.ownerId} 购买了 ${data.cellName}，花费 $${data.price}`, 'good');
        GameState.setPropertyOwner(data.cellId, data.ownerIndex);
        GameState.setWaitingForBuy(false);
        GameState.set('pendingProperty', null);
        GameState.set('pendingPropertyCellId', null);

        PropertyManager.closeBuyModal();

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        } else if (GameState.get('players')?.[data.ownerIndex]) {
            const player = GameState.get('players')[data.ownerIndex];
            player.money = data.playerMoney;
            if (!player.properties) player.properties = [];
            if (!player.properties.includes(data.cellId)) {
                player.properties.push(data.cellId);
            }
        }

        GameState.setDiceRolled(false);
        GameState.setWaitingForDice(true);
        UIManager.updateUI();
        DiceController.updateRollButtonState();
        BoardRenderer.updateAllPropertyIndicators();

        if (data.cell && data.cell.type === 'station') {
            BoardRenderer.updateAllStationRentIndicators();
        }
    }

    /**
     * 处理房屋更新
     * @param {Object} data - 房屋数据
     */
    function handleHouseUpdated(data) {
        const cell = BOARD[data.cellId];
        const houseType = data.level === 5 ? '酒店' : `小屋 x${data.level}`;
        const logMsg = data.level > 0 ?
            `🏗️ ${data.playerId === GameState.get('localPlayerId') ? '你' : ''}在 ${cell?.name || data.cellId} 建造了 ${houseType}！` :
            `💵 ${data.playerId === GameState.get('localPlayerId') ? '你' : ''}从 ${cell?.name || data.cellId} 拆除了 ${houseType}！`;

        GameState.setHouseLevel(data.cellId, data.level);

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
        BoardRenderer.renderPropertyHouses();
        BoardRenderer.updateAllPropertyIndicators();
        GameState.addLog(logMsg, 'good');
    }

    /**
     * 处理抵押
     * @param {Object} data - 抵押数据
     */
    function handlePropertyMortgaged(data) {
        GameState.addLog(`🏦 ${data.playerName} 抵押了 ${data.cellName}，获得 $${data.mortgageValue}`, 'good');
        GameState.set('mortgagedProperties', data.mortgagedProperties || {});

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
        BoardRenderer.updateAllPropertyIndicators();
        BoardRenderer.updateMortgagedCellVisual(data.cellId);
    }

    /**
     * 处理解除抵押
     * @param {Object} data - 解除抵押数据
     */
    function handlePropertyUnmortgaged(data) {
        GameState.addLog(`🏦 ${data.playerName} 解除抵押 ${data.cellName}，花费 $${data.unmortgageCost}`, 'good');
        GameState.set('mortgagedProperties', data.mortgagedProperties || {});

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
        BoardRenderer.updateAllPropertyIndicators();
        BoardRenderer.updateMortgagedCellVisual(data.cellId);
    }

    // ==================== 租金事件 ====================
    /**
     * 处理租金支付
     * @param {Object} data - 租金数据
     */
    function handleRentPaid(data) {
        const player = GameState.get('players')?.find(p => p.id === data.playerId);
        const owner = GameState.get('players')?.find(p => p.id === data.ownerId);

        GameState.addLog(`💸 ${player?.name || '玩家'} 向 ${owner?.name || '玩家'} 支付了 $${data.amount} 租金`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
    }

    /**
     * 处理租金免除
     * @param {Object} data - 免除数据
     */
    function handleRentExempt(data) {
        GameState.addLog(`🏠 ${data.playerName} 不需要支付租金（地产已抵押）`, 'info');
    }

    /**
     * 处理税务支付
     * @param {Object} data - 税务数据
     */
    function handleTaxPaid(data) {
        GameState.addLog(`🏛️ ${data.playerName} 支付了 $${data.amount} 税款`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
    }

    /**
     * 处理公共设施租金
     * @param {Object} data - 公共设施数据
     */
    function handleUtilityPaid(data) {
        GameState.addLog(`⚡ ${data.playerName} 支付了 $${data.amount} 公共设施费用`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
    }

    /**
     * 处理交通设施租金
     * @param {Object} data - 交通设施数据
     */
    function handleTransportPaid(data) {
        GameState.addLog(`🚄 ${data.playerName} 支付了 $${data.amount} 交通费用`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
    }

    /**
     * 处理站点租金
     * @param {Object} data - 站点数据
     */
    function handleStationPaid(data) {
        GameState.addLog(`🚉 ${data.playerName} 支付了 $${data.amount} 站点费用`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        UIManager.updateUI();
    }

    /**
     * 处理站点所有权更新
     * @param {Object} data - 站点数据
     */
    function handleStationOwnershipUpdated(data) {
        BoardRenderer.updateStationRentIndicator(data.cellId, data.ownerIndex);
    }

    // ==================== 卡片事件 ====================
    /**
     * 处理机会卡
     * @param {Object} data - 机会卡数据
     */
    function handleChanceDrawn(data) {
        GameState.addLog(`🎴 机会卡：${data.message || data.text}`, data.type === 'good' ? 'good' : 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        ModalManager.showEventModal('🎴 机会卡', `
            <div class="event-card ${data.type}">
                <div class="event-icon">${data.type === 'good' ? '🎉' : '😢'}</div>
                <div class="event-text">${data.text}</div>
                ${data.money !== undefined ? `<div class="event-amount ${data.money >= 0 ? 'positive' : 'negative'}">${data.money >= 0 ? '+' : ''}$${data.money}</div>` : ''}
            </div>
        `);

        UIManager.updateUI();
        
        // 高亮机会格子
        const currentPlayer = GameState.getCurrentPlayer();
        if (currentPlayer && currentPlayer.position !== undefined) {
            BoardRenderer.highlightCell(currentPlayer.position);
        }
    }

    /**
     * 处理命运卡
     * @param {Object} data - 命运卡数据
     */
    function handleDestinyDrawn(data) {
        GameState.addLog(`🎲 命运卡：${data.message || data.text}`, data.cardType === 'good' ? 'good' : 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        ModalManager.showEventModal('🎲 命运卡', `
            <div class="event-card ${data.cardType}">
                <div class="event-icon">${data.cardType === 'good' ? '🌟' : '💔'}</div>
                <div class="event-text">${data.text}</div>
                ${data.money !== undefined ? `<div class="event-amount ${data.money >= 0 ? 'positive' : 'negative'}">${data.money >= 0 ? '+' : ''}$${data.money}</div>` : ''}
            </div>
        `);

        UIManager.updateUI();
        
        // 高亮命运格子
        const currentPlayer = GameState.getCurrentPlayer();
        if (currentPlayer && currentPlayer.position !== undefined) {
            BoardRenderer.highlightCell(currentPlayer.position);
        }
    }

    // ==================== 监狱事件 ====================
    /**
     * 处理玩家入狱
     * @param {Object} data - 入狱数据
     */
    function handlePlayerJailed(data) {
        GameState.addLog(`🚔 ${data.playerName} 被送入监狱！`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        BoardRenderer.renderAllPieces();
        UIManager.updateUI();
    }

    /**
     * 处理出狱
     * @param {Object} data - 出狱数据
     */
    function handleJailReleased(data) {
        const reasonText = {
            'double': '掷出双数',
            'timeout': '刑满释放',
            'paid': `支付 $${data.fine} 保释金`
        };
        GameState.addLog(`🔓 ${data.playerName} ${reasonText[data.reason] || '出狱'}！`, 'good');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        // 如果是因为掷双数或刑满出狱，需要再次掷骰子才能移动
        if (data.canRollAgain) {
            // 重置骰子状态，允许再次掷骰
            GameState.setDiceRolled(false);
            GameState.setWaitingForDice(true);
            GameState.set('waitingForEndTurn', false);
            GameState.addLog(`${data.playerName} 请再次掷骰子来移动！`, 'info');
        } else {
            // 支付保释金出狱，可以立即掷骰
            GameState.setWaitingForDice(true);
            GameState.setDiceRolled(false);
        }

        DiceController.updateRollButtonState();
        updateJailFineButton();
        UIManager.updateUI();
    }

    // ==================== 玩家状态事件 ====================
    /**
     * 处理玩家破产
     * @param {Object} data - 破产数据
     */
    function handlePlayerBankrupt(data) {
        GameState.addLog(`💔 ${data.playerName} 破产了！`, 'bad');

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        BoardRenderer.renderAllPieces();
        UIManager.updateUI();
    }

    /**
     * 处理玩家断线
     * @param {Object} data - 断线数据
     */
    function handlePlayerDisconnected(data) {
        GameState.addLog(`🔴 ${data.playerName} 断线了，等待重连...`, 'bad');
        updatePlayerConnectionStatus(data.playerId, false);
    }

    /**
     * 处理玩家离线
     * @param {Object} data - 离线数据
     */
    function handlePlayerOffline(data) {
        GameState.addLog(`🔴 ${data.message || data.playerName + ' 已掉线'}`, 'bad');
        updatePlayerConnectionStatus(data.playerId, false);
    }

    /**
     * 更新玩家连接状态
     * @param {string} playerId - 玩家ID
     * @param {boolean} isOnline - 是否在线
     */
    function updatePlayerConnectionStatus(playerId, isOnline) {
        const player = GameState.get('players')?.find(p => p.id === playerId);
        if (player) {
            player.connected = isOnline;
        }
        BoardRenderer.renderAllPieces();
    }

    /**
     * 处理破产申请
     * @param {Object} data - 破产申请数据
     */
    function handleBankruptcyRequested(data) {
        ModalManager.showBankruptcyModal();
    }

    /**
     * 处理游戏结束前提示
     * @param {Object} data - 游戏结束数据
     */
    function handleGameEnding(data) {
        ModalManager.showGameEndingNotification(
            data.message || '游戏即将结束',
            data.reason,
            GameConfig.SETTLEMENT.ENDING_NOTIFICATION_TIME
        );
    }

    /**
     * 处理游戏结束
     * @param {Object} data - 游戏结束数据
     */
    function handleGameEnded(data) {
        UIManager.showWinner(data.winner, data.rankings);
    }

    // ==================== 入狱保释 ====================
    /**
     * 支付保释金
     */
    function payJailFine() {
        const current = GameState.getCurrentPlayer();
        if (!current || current.id !== GameState.get('localPlayerId') || !current.inJail) return;

        const btn = document.getElementById('payJailFineBtn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '处理中...';
        }

        SocketManager.emit('game:pay-jail-fine', {}, (res) => {
            if (res.success) {
                GameState.addLog(`💰 支付 $${res.fine} 保释金成功出狱！`, 'good');
                GameState.setWaitingForDice(true);
                GameState.setDiceRolled(false);
                DiceController.updateRollButtonState();
                updateJailFineButton();
            } else {
                GameState.addLog(`❌ 支付失败: ${res.error}`, 'error');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = `💰 支付 $${GameConfig.JAIL_FINE} 保释金出狱`;
                }
            }
        });
    }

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

    // ==================== 游戏开始 ====================
    /**
     * 处理游戏开始
     * @param {Object} data - 游戏开始数据
     */
    function handleGameStarted(data) {
        console.log('🎮 游戏开始:', data);

        const room = GameState.get('currentRoom');
        if (room) room.status = 'playing';

        GameState.set('players', data.players);
        GameState.set('currentPlayerIndex', 0);
        GameState.set('gameStarted', true);
        GameState.setWaitingForDice(true);
        GameState.setAnimating(false);
        GameState.set('diceRolled', false);
        GameState.set('waitingForEndTurn', false);
        GameState.set('waitingForBuy', false);
        GameState.set('mortgagedProperties', {});
        GameState.set('propertyHouses', {});

        data.players.forEach((p, idx) => {
            if (!p.properties) p.properties = [];
            p.idx = idx;
        });

        UIManager.showGamePage();
        BoardRenderer.initBoard();
        BoardRenderer.renderAllPieces();

        GameActions.resetDice();
        GameActions.updateRollButtonState();
        GameActions.updateEndTurnButtonState();
        GameActions.updateJailFineButton();

        UIManager.updateUI();

        if (GameState.get('mortgagedProperties')) {
            Object.keys(GameState.get('mortgagedProperties')).forEach(cellId => {
                BoardRenderer.updateMortgagedCellVisual(cellId);
            });
        }

        GameState.addLog('🎮 游戏开始！', 'good');
    }

    // ==================== 公共接口 ====================
    return {
        // 回合
        handleTurnEnded,
        handleTurnAwaitingEnd,
        handleTurnSkipped,
        handleTurnExtraTurn,
        endTurn,

        // 移动
        handlePlayerMoved,
        handlePlayerTeleported,

        // 地产
        handlePropertyAvailable,
        handlePropertyPurchased,
        handleHouseUpdated,
        handlePropertyMortgaged,
        handlePropertyUnmortgaged,

        // 租金
        handleRentPaid,
        handleRentExempt,
        handleTaxPaid,
        handleUtilityPaid,
        handleTransportPaid,
        handleStationPaid,
        handleStationOwnershipUpdated,

        // 卡片
        handleChanceDrawn,
        handleDestinyDrawn,

        // 监狱
        handlePlayerJailed,
        handleJailReleased,
        payJailFine,
        updateJailFineButton,

        // 玩家状态
        handlePlayerBankrupt,
        handlePlayerDisconnected,
        handlePlayerOffline,
        updatePlayerConnectionStatus,

        // 破产
        handleBankruptcyRequested,
        handleGameEnding,

        // 游戏
        handleGameStarted,
        handleGameEnded
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = EventHandler;
}
