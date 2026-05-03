/**
 * 交易系统模块 - 宠物大富翁
 * =============================================
 * 处理玩家之间的地产和资金交易
 * =============================================
 */

const TradeManager = (function() {
    'use strict';

    // ==================== 交易弹窗状态 ====================
    let selectedTargetIndex = null;
    let myProperties = [];
    let targetProperties = [];

    // ==================== 打开交易弹窗 ====================
    /**
     * 打开交易弹窗
     * @param {number} targetIdx - 目标玩家索引
     */
    function openTradeModal(targetIdx) {
        selectedTargetIndex = targetIdx;
        const players = GameState.get('players') || [];
        const target = players[targetIdx];

        if (!target) return;

        const localPlayerIdx = GameState.get('localPlayerIndex');
        const localPlayer = players[localPlayerIdx];

        // 获取玩家拥有的地产
        myProperties = GameState.getPlayerProperties(localPlayerIdx).map(pos => ({
            id: pos,
            ...BOARD[pos]
        }));

        targetProperties = GameState.getPlayerProperties(targetIdx).map(pos => ({
            id: pos,
            ...BOARD[pos]
        }));

        // 填充交易弹窗
        const modal = document.getElementById('tradeModal');
        if (!modal) return;

        // 交易方1：本地玩家
        const player1Section = modal.querySelector('.trade-player-section:first-child');
        if (player1Section) {
            const avatarEl = player1Section.querySelector('.trade-player-avatar');
            const nameEl = player1Section.querySelector('h4');
            const moneyEl = player1Section.querySelector('.trade-money-value');

            if (avatarEl) avatarEl.textContent = localPlayer?.avatar || GameConfig.PLAYER.AVATARS[localPlayerIdx];
            if (nameEl) nameEl.textContent = localPlayer?.name || '你';
            if (moneyEl) moneyEl.textContent = `$${localPlayer?.money || 0}`;

            // 填充地产列表
            const propsList = player1Section.querySelector('.trade-props-list');
            if (propsList) {
                propsList.innerHTML = myProperties.length > 0 ? myProperties.map(prop => `
                    <div class="trade-property-item" data-prop-id="${prop.id}" onclick="toggleTradeProp('my', ${prop.id})">
                        <span class="prop-name">${prop.name}</span>
                        <span class="prop-price">$${prop.price}</span>
                    </div>
                `).join('') : '<div class="trade-empty-hint">暂无地产</div>';
            }
        }

        // 交易方2：目标玩家
        const player2Section = modal.querySelector('.trade-player-section:last-child');
        if (player2Section) {
            const avatarEl = player2Section.querySelector('.trade-player-avatar');
            const nameEl = player2Section.querySelector('h4');
            const moneyEl = player2Section.querySelector('.trade-money-value');

            if (avatarEl) avatarEl.textContent = target.avatar || GameConfig.PLAYER.AVATARS[targetIdx];
            if (nameEl) nameEl.textContent = target.name || `玩家${targetIdx + 1}`;
            if (moneyEl) moneyEl.textContent = `$${target.money || 0}`;

            // 填充地产列表
            const propsList = player2Section.querySelector('.trade-props-list');
            if (propsList) {
                propsList.innerHTML = targetProperties.length > 0 ? targetProperties.map(prop => `
                    <div class="trade-property-item" data-prop-id="${prop.id}" onclick="toggleTradeProp('target', ${prop.id})">
                        <span class="prop-name">${prop.name}</span>
                        <span class="prop-price">$${prop.price}</span>
                    </div>
                `).join('') : '<div class="trade-empty-hint">暂无地产</div>';
            }
        }

        // 重置滑块
        const slider1 = document.getElementById('tradeMoneySlider1');
        const slider2 = document.getElementById('tradeMoneySlider2');
        if (slider1) {
            slider1.value = 0;
            updateTradeSlider('my', 0);
        }
        if (slider2) {
            slider2.value = 0;
            updateTradeSlider('target', 0);
        }

        // 显示弹窗
        modal.classList.add('show');
        updateTradePreview();
    }

    // ==================== 更新交易滑块 ====================
    /**
     * 更新交易金额滑块
     * @param {string} who - 'my' 或 'target'
     * @param {number} value - 金额
     */
    function updateTradeSlider(who, value) {
        const players = GameState.get('players') || [];
        const localPlayerIdx = GameState.get('localPlayerIndex');

        let maxMoney = 0;
        let displayEl = null;

        if (who === 'my') {
            const localPlayer = players[localPlayerIdx];
            maxMoney = localPlayer?.money || 0;
            displayEl = document.getElementById('tradeMoneyValue1');
        } else {
            const targetPlayer = players[selectedTargetIndex];
            maxMoney = targetPlayer?.money || 0;
            displayEl = document.getElementById('tradeMoneyValue2');
        }

        if (displayEl) {
            displayEl.textContent = `$${value}`;
        }

        updateTradePreview();
    }

    // ==================== 切换交易地产 ====================
    let selectedMyProps = [];
    let selectedTargetProps = [];

    /**
     * 切换交易地产选择
     * @param {string} who - 'my' 或 'target'
     * @param {number} propId - 地产ID
     */
    function toggleTradeProp(who, propId) {
        if (who === 'my') {
            const idx = selectedMyProps.indexOf(propId);
            if (idx >= 0) {
                selectedMyProps.splice(idx, 1);
            } else {
                selectedMyProps.push(propId);
            }
            // 更新UI
            const items = document.querySelectorAll('.trade-player-section:first-child .trade-property-item');
            items.forEach(item => {
                if (selectedMyProps.includes(parseInt(item.dataset.propId))) {
                    item.classList.add('selected');
                } else {
                    item.classList.remove('selected');
                }
            });
        } else {
            const idx = selectedTargetProps.indexOf(propId);
            if (idx >= 0) {
                selectedTargetProps.splice(idx, 1);
            } else {
                selectedTargetProps.push(propId);
            }
            // 更新UI
            const items = document.querySelectorAll('.trade-player-section:last-child .trade-property-item');
            items.forEach(item => {
                if (selectedTargetProps.includes(parseInt(item.dataset.propId))) {
                    item.classList.add('selected');
                } else {
                    item.classList.remove('selected');
                }
            });
        }

        updateTradePreview();
    }

    // ==================== 更新交易预览 ====================
    function updateTradePreview() {
        const players = GameState.get('players') || [];
        const localPlayerIdx = GameState.get('localPlayerIndex');
        const localPlayer = players[localPlayerIdx];
        const targetPlayer = players[selectedTargetIndex];

        const slider1 = document.getElementById('tradeMoneySlider1');
        const slider2 = document.getElementById('tradeMoneySlider2');

        const myMoney = slider1 ? parseInt(slider1.value) : 0;
        const targetMoney = slider2 ? parseInt(slider2.value) : 0;

        // 更新预览
        const previewSection = document.querySelector('.trade-preview');
        if (previewSection) {
            const myPreview = previewSection.querySelector('.trade-preview-player:first-child');
            const targetPreview = previewSection.querySelector('.trade-preview-player:last-child');

            if (myPreview) {
                const moneySpan = myPreview.querySelector('.trade-preview-money');
                const propsDiv = myPreview.querySelector('.trade-preview-props');

                if (moneySpan) moneySpan.textContent = myMoney > 0 ? `+$${myMoney}` : '';
                if (propsDiv) {
                    const props = selectedMyProps.map(id => BOARD[id]?.name || '').filter(Boolean);
                    propsDiv.innerHTML = props.length > 0 ? props.map(p => `<span class="trade-preview-prop">${p}</span>`).join('') : '<span class="trade-preview-empty">无</span>';
                }
            }

            if (targetPreview) {
                const moneySpan = targetPreview.querySelector('.trade-preview-money');
                const propsDiv = targetPreview.querySelector('.trade-preview-props');

                if (moneySpan) moneySpan.textContent = targetMoney > 0 ? `+$${targetMoney}` : '';
                if (propsDiv) {
                    const props = selectedTargetProps.map(id => BOARD[id]?.name || '').filter(Boolean);
                    propsDiv.innerHTML = props.length > 0 ? props.map(p => `<span class="trade-preview-prop">${p}</span>`).join('') : '<span class="trade-preview-empty">无</span>';
                }
            }
        }

        // 检查确认按钮状态
        const confirmBtn = document.getElementById('confirmTradeBtn');
        if (confirmBtn) {
            const hasSelection = selectedMyProps.length > 0 || selectedTargetProps.length > 0 || myMoney > 0 || targetMoney > 0;
            confirmBtn.disabled = !hasSelection;
        }
    }

    // ==================== 确认交易 ====================
    /**
     * 确认交易
     */
    function confirmTrade() {
        const slider1 = document.getElementById('tradeMoneySlider1');
        const slider2 = document.getElementById('tradeMoneySlider2');

        const myMoney = slider1 ? parseInt(slider1.value) : 0;
        const targetMoney = slider2 ? parseInt(slider2.value) : 0;

        // 检查资金是否足够
        const players = GameState.get('players') || [];
        const localPlayer = players[GameState.get('localPlayerIndex')];

        if (myMoney > (localPlayer?.money || 0)) {
            GameState.addLog('你的资金不足！', 'bad');
            return;
        }

        SocketManager.emit('trade:offer', {
            targetIndex: selectedTargetIndex,
            myProps: selectedMyProps,
            targetProps: selectedTargetProps,
            myMoney: myMoney,
            targetMoney: targetMoney
        }, (res) => {
            if (res.success) {
                GameState.addLog(`向 ${players[selectedTargetIndex]?.name} 发起了交易请求`, 'good');
                closeTradeModal();
            } else {
                GameState.addLog(`交易发起失败: ${res.error}`, 'bad');
            }
        });
    }

    // ==================== 关闭交易弹窗 ====================
    function closeTradeModal() {
        const modal = document.getElementById('tradeModal');
        if (modal) {
            modal.classList.remove('show');
        }

        // 重置选择
        selectedMyProps = [];
        selectedTargetProps = [];
        selectedTargetIndex = null;
    }

    // ==================== 显示交易通知 ====================
    /**
     * 显示交易请求通知
     * @param {Object} trade - 交易数据
     */
    function showTradeNotification(trade) {
        const area = document.getElementById('tradeNotificationArea');
        if (!area) return;

        const players = GameState.get('players') || [];
        const fromPlayer = players[trade.fromIndex];

        // 构建交易内容
        let fromContent = '';
        if (trade.myProps?.length > 0) {
            fromContent += trade.myProps.map(id => BOARD[id]?.name || '').filter(Boolean).join(', ');
        }
        if (trade.myMoney > 0) {
            fromContent += fromContent ? ` + $${trade.myMoney}` : `$${trade.myMoney}`;
        }

        let toContent = '';
        if (trade.targetProps?.length > 0) {
            toContent += trade.targetProps.map(id => BOARD[id]?.name || '').filter(Boolean).join(', ');
        }
        if (trade.targetMoney > 0) {
            toContent += toContent ? ` + $${trade.targetMoney}` : `$${trade.targetMoney}`;
        }

        area.innerHTML = `
            <h4>📋 交易请求</h4>
            <div class="trade-notification-content">
                <div class="trade-party">
                    <div style="font-weight: bold; color: #E74C3C">${fromPlayer?.name || '玩家'}</div>
                    <div class="give">${fromContent || '无'}</div>
                </div>
                <div class="trade-arrow">⇄</div>
                <div class="trade-party">
                    <div style="font-weight: bold; color: #3498DB">${GameState.get('players')?.[GameState.get('localPlayerIndex')]?.name || '你'}</div>
                    <div class="get">${toContent || '无'}</div>
                </div>
            </div>
            <div class="trade-action-buttons">
                <button class="btn btn-success" onclick="acceptTrade()">接受</button>
                <button class="btn btn-danger" onclick="rejectTrade()">拒绝</button>
            </div>
        `;

        area.classList.add('active');
        GameState.setPendingTrade(trade);
    }

    /**
     * 隐藏交易通知
     */
    function hideTradeNotification() {
        const area = document.getElementById('tradeNotificationArea');
        if (area) {
            area.classList.remove('active');
            area.innerHTML = '';
        }
        GameState.clearPendingTrade();
    }

    // ==================== 接受/拒绝交易 ====================
    function acceptTrade() {
        SocketManager.emit('trade:accept', {}, (res) => {
            if (res.success) {
                GameState.addLog('交易已接受！', 'good');
            } else {
                GameState.addLog(`接受失败: ${res.error}`, 'bad');
            }
        });
        hideTradeNotification();
    }

    function rejectTrade() {
        SocketManager.emit('trade:reject', {}, (res) => {
            if (res.success) {
                GameState.addLog('交易已拒绝', 'info');
            }
        });
        hideTradeNotification();
    }

    function cancelTrade() {
        SocketManager.emit('trade:cancel', {}, (res) => {
            if (res.success) {
                GameState.addLog('交易已取消', 'info');
            }
        });
        hideTradeNotification();
    }

    // ==================== 交易事件处理 ====================
    function handleTradeOffer(data) {
        GameState.setPendingTrade(data);
        showTradeNotification(data);
    }

    function handleTradeAccepted(data) {
        GameState.addLog(`💱 交易完成！`, 'good');
        hideTradeNotification();

        // 更新状态
        if (data.properties) {
            for (const [cellId, owner] of Object.entries(data.properties)) {
                GameState.setPropertyOwner(parseInt(cellId), owner);
            }
        }
        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        BoardRenderer.updateAllPropertyIndicators();
    }

    function handleTradeRejected(data) {
        GameState.addLog('交易被拒绝', 'info');
        hideTradeNotification();
    }

    function handleTradeCancelled(data) {
        GameState.addLog('交易已取消', 'info');
        hideTradeNotification();
    }

    function handleTradeCompleted(data) {
        GameState.addLog(`💱 交易完成！`, 'good');
        hideTradeNotification();
    }

    // ==================== 公共接口 ====================
    return {
        openTradeModal,
        updateTradeSlider,
        toggleTradeProp,
        updateTradePreview,
        confirmTrade,
        closeTradeModal,
        showTradeNotification,
        hideTradeNotification,
        acceptTrade,
        rejectTrade,
        cancelTrade,
        handleTradeOffer,
        handleTradeAccepted,
        handleTradeRejected,
        handleTradeCancelled,
        handleTradeCompleted
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TradeManager;
}
