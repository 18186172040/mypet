/**
 * 弹窗模块 - 宠物大富翁
 * =============================================
 * 处理各类弹窗的显示和交互
 * =============================================
 */

const ModalManager = (function() {
    'use strict';

    // ==================== 事件弹窗 ====================
    /**
     * 显示事件弹窗（机会卡、命运卡等）
     * @param {string} title - 标题
     * @param {string} content - 内容
     */
    function showEventModal(title, content) {
        const modal = document.getElementById('eventModal');
        const titleEl = document.getElementById('eventModalTitle');
        const contentEl = document.getElementById('eventModalContent');

        if (titleEl) titleEl.textContent = title;
        if (contentEl) contentEl.innerHTML = content;
        if (modal) modal.classList.add('show');
    }

    /**
     * 关闭事件弹窗
     */
    function closeEventModal() {
        const modal = document.getElementById('eventModal');
        if (modal) modal.classList.remove('show');
    }

    // ==================== 规则弹窗 ====================
    /**
     * 显示规则弹窗
     */
    function showRules() {
        const modal = document.getElementById('rulesModal');
        if (modal) modal.classList.add('show');

        // 默认显示基础规则标签
        switchRulesTab('basic');
    }

    /**
     * 关闭规则弹窗
     */
    function closeRulesModal() {
        const modal = document.getElementById('rulesModal');
        if (modal) modal.classList.remove('show');
    }

    /**
     * 切换规则标签
     * @param {string} tabName - 标签名
     */
    function switchRulesTab(tabName) {
        // 更新标签状态
        document.querySelectorAll('.rules-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.tab === tabName);
        });

        // 更新面板状态
        document.querySelectorAll('.rules-panel').forEach(panel => {
            panel.classList.toggle('active', panel.id === `rules-${tabName}`);
        });

        // 触发动画
        setTimeout(() => animateRulesPanel(tabName), 50);
    }

    /**
     * 动画规则面板
     * @param {string} tabName - 标签名
     */
    function animateRulesPanel(tabName) {
        const panel = document.getElementById(`rules-${tabName}`);
        if (!panel) return;

        panel.querySelectorAll('.rule-card, .highlight-box, .rent-table').forEach((el, idx) => {
            el.classList.remove('visible');
            setTimeout(() => el.classList.add('visible'), idx * 50);
        });
    }

    // ==================== 历史记录弹窗 ====================
    /**
     * 显示历史记录弹窗
     */
    function showHistoryModal() {
        const modal = document.getElementById('historyModal');
        if (modal) modal.classList.add('show');
        loadGameHistory();
    }

    /**
     * 关闭历史记录弹窗
     */
    function closeHistoryModal() {
        const modal = document.getElementById('historyModal');
        if (modal) modal.classList.remove('show');
    }

    /**
     * 加载游戏历史
     */
    async function loadGameHistory() {
        const container = document.getElementById('historyContent');
        if (!container) return;

        // 从服务器获取历史记录
        try {
            const token = Auth.getToken();
            const apiBase = window.API_BASE_URL || (location.protocol + '//' + location.host);
            const response = await fetch(`${apiBase}/api/game/history`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();

            if (result.success && result.history) {
                renderHistory(result.history);
            } else {
                container.innerHTML = '<p style="text-align: center; padding: 40px;">暂无游戏记录</p>';
            }
        } catch (e) {
            container.innerHTML = '<p style="text-align: center; padding: 40px;">加载失败，请稍后重试</p>';
        }
    }

    /**
     * 渲染历史记录
     * @param {Array} history - 历史记录数组
     */
    function renderHistory(history) {
        const container = document.getElementById('historyContent');
        if (!container) return;

        if (!history || history.length === 0) {
            container.innerHTML = '<p style="text-align: center; padding: 40px;">暂无游戏记录</p>';
            return;
        }

        container.innerHTML = history.map(record => `
            <div class="history-item">
                <div class="history-header">
                    <span class="history-date">${new Date(record.date).toLocaleDateString()}</span>
                    <span class="history-result ${record.won ? 'win' : 'loss'}">
                        ${record.won ? '🏆 获胜' : '❌ 失败'}
                    </span>
                </div>
                <div class="history-details">
                    <div>排名: ${record.rank || '-'}/${record.totalPlayers || '-'}</div>
                    <div>最终资产: $${record.finalAssets || 0}</div>
                    <div>游戏时长: ${record.duration || '-'}分钟</div>
                </div>
            </div>
        `).join('');
    }

    // ==================== 退出确认弹窗 ====================
    /**
     * 显示退出确认弹窗
     */
    function showExitConfirm() {
        const modal = document.getElementById('exitModal');
        if (modal) modal.classList.add('show');
    }

    /**
     * 关闭退出确认弹窗
     */
    function closeExitModal() {
        const modal = document.getElementById('exitModal');
        if (modal) modal.classList.remove('show');
    }

    /**
     * 确认退出
     */
    function confirmExit() {
        closeExitModal();
        UIManager.showLobbyPage();
        SocketManager.emit('room:leave', {});
    }

    // ==================== 换座位弹窗 ====================
    /**
     * 显示换座位弹窗
     */
    function showSwapSeatModal() {
        const modal = document.getElementById('swapSeatModal');
        if (modal) modal.classList.add('show');
        renderSwapSeatList();
    }

    /**
     * 关闭换座位弹窗
     */
    function closeSwapSeatModal() {
        const modal = document.getElementById('swapSeatModal');
        if (modal) modal.classList.remove('show');
    }

    /**
     * 渲染换座位列表
     */
    function renderSwapSeatList() {
        const container = document.getElementById('swapSeatList');
        if (!container) return;

        const players = GameState.get('players') || [];
        const localPlayerIdx = GameState.get('localPlayerIndex');

        container.innerHTML = players.map((player, idx) => {
            if (idx === localPlayerIdx) return '';

            const color = GameConfig.PLAYER.COLORS[idx] || '#888';
            return `
                <div class="swap-seat-item" onclick="selectSwapPlayer(${idx})">
                    <div class="swap-seat-avatar" style="color: ${color}">
                        ${player.petAvatar ? `<img src="${player.petAvatar}" alt="">` : (player.avatar || GameConfig.PLAYER.AVATARS[idx])}
                    </div>
                    <div class="swap-seat-name">${player.name || '玩家' + (idx + 1)}</div>
                    <div class="swap-seat-arrow">⇄</div>
                </div>
            `;
        }).join('');
    }

    /**
     * 选择换座位目标
     * @param {number} targetIdx - 目标玩家索引
     */
    function selectSwapPlayer(targetIdx) {
        const localPlayerIdx = GameState.get('localPlayerIndex');
        SocketManager.emit('room:swap-seat', {
            fromIndex: localPlayerIdx,
            toIndex: targetIdx
        }, (res) => {
            if (res.success) {
                UIManager.addLog('换座位请求已发送', 'info');
            } else {
                UIManager.addLog(`换座位失败: ${res.error}`, 'bad');
            }
        });
        closeSwapSeatModal();
    }

    // ==================== 破产弹窗 ====================
    /**
     * 显示破产申请弹窗
     */
    function showBankruptcyModal() {
        const modal = document.getElementById('bankruptcyModal');
        if (modal) modal.classList.add('show');
    }

    /**
     * 关闭破产申请弹窗
     */
    function closeBankruptcyModal() {
        const modal = document.getElementById('bankruptcyModal');
        if (modal) modal.classList.remove('show');
    }

    /**
     * 确认破产
     */
    async function confirmBankruptcy() {
        SocketManager.emit('game:bankruptcy', {}, (res) => {
            if (res.success) {
                UIManager.addLog('已申请破产', 'bad');
            } else {
                UIManager.addLog(`破产申请失败: ${res.error}`, 'bad');
            }
        });
        closeBankruptcyModal();
    }

    // ==================== 游戏结束通知 ====================
    /**
     * 显示游戏结束通知
     * @param {string} message - 消息
     * @param {string} reason - 原因
     * @param {number} delay - 延迟（毫秒）
     */
    function showGameEndingNotification(message, reason, delay = 5000) {
        const existing = document.querySelector('.game-ending-notification');
        if (existing) existing.remove();

        const notification = document.createElement('div');
        notification.className = 'game-ending-notification';
        notification.innerHTML = `
            <div class="game-ending-content">
                <h2>游戏即将结束</h2>
                <p>${message}</p>
                ${reason ? `<p style="color: #dc2626">原因: ${reason}</p>` : ''}
                <div class="game-ending-countdown">${Math.ceil(delay / 1000)}秒后开始结算</div>
            </div>
        `;

        document.body.appendChild(notification);

        // 倒计时
        let remaining = Math.ceil(delay / 1000);
        const countdownEl = notification.querySelector('.game-ending-countdown');

        const interval = setInterval(() => {
            remaining--;
            if (countdownEl) {
                countdownEl.textContent = `${remaining}秒后开始结算`;
            }
            if (remaining <= 0) {
                clearInterval(interval);
                notification.remove();
            }
        }, 1000);
    }

    // ==================== 公共接口 ====================
    return {
        showEventModal,
        closeEventModal,
        showRules,
        closeRulesModal,
        switchRulesTab,
        animateRulesPanel,
        showHistoryModal,
        closeHistoryModal,
        loadGameHistory,
        showExitConfirm,
        closeExitModal,
        confirmExit,
        showSwapSeatModal,
        closeSwapSeatModal,
        renderSwapSeatList,
        selectSwapPlayer,
        showBankruptcyModal,
        closeBankruptcyModal,
        confirmBankruptcy,
        showGameEndingNotification
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModalManager;
}
