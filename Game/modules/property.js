/**
 * 地产管理模块 - 宠物大富翁
 * =============================================
 * 处理地产购买、建造、出售和抵押
 * =============================================
 */

const PropertyManager = (function() {
    'use strict';

    // ==================== 购买地产 ====================
    /**
     * 购买地产
     */
    function buyProperty() {
        const cell = GameState.get('pendingProperty');
        if (!cell || !SocketManager.isConnected()) return;

        SocketManager.emit('game:buy-property', { cellId: cell.id }, (res) => {
            if (res.success) {
                GameState.addLog(`💰 购买了 ${cell.name}，花费 $${cell.price}`, 'good');
            } else {
                GameState.addLog(`购买失败: ${res.error}`, 'bad');
            }
        });

        closeBuyModal();
    }

    /**
     * 跳过购买
     */
    function skipBuyProperty() {
        if (!SocketManager.isConnected()) return;

        GameState.setWaitingForBuy(false);
        SocketManager.emit('game:skip-buy', {}, (res) => {
            if (!res.success) {
                GameState.addLog(`放弃失败: ${res.error}`, 'bad');
            }
        });

        closeBuyModal();
    }

    /**
     * 关闭购买弹窗
     */
    function closeBuyModal() {
        const modal = document.getElementById('buyModal');
        if (modal) {
            modal.classList.remove('show');
        }
        GameState.setWaitingForBuy(false);
        clearBuyModalTimeout();
    }

    // ==================== 购买弹窗超时 ====================
    let buyModalTimeout = null;

    function startBuyModalTimeout() {
        clearBuyModalTimeout();
        buyModalTimeout = setTimeout(() => {
            if (GameState.isWaitingForBuy()) {
                closeBuyModal();
                skipBuyProperty();
            }
        }, GameConfig.PURCHASE.MODAL_TIMEOUT);
    }

    function clearBuyModalTimeout() {
        if (buyModalTimeout) {
            clearTimeout(buyModalTimeout);
            buyModalTimeout = null;
        }
    }

    // ==================== 购买弹窗显示 ====================
    /**
     * 显示购买弹窗
     * @param {Object} cell - 地产数据
     */
    function showBuyModal(cell) {
        const current = GameState.getCurrentPlayer();
        if (!current) return;

        const preview = document.getElementById('propertyPreview');
        if (preview) {
            preview.innerHTML = `
                <h4>${cell.name}</h4>
                <div class="property-info">
                    <div>价格:</div><div style="color: var(--money);">$${cell.price}</div>
                    <div>租金:</div><div>$${cell.rent?.[0] || '-'}</div>
                    <div>颜色:</div><div>${cell.color || '-'}</div>
                    <div>你的余额:</div><div style="color: var(--money);">$${current.money}</div>
                </div>
            `;
        }

        const buyBtn = document.getElementById('buyBtn');
        if (buyBtn) {
            buyBtn.disabled = current.money < cell.price;
        }

        const modal = document.getElementById('buyModal');
        if (modal) {
            modal.classList.add('show');
        }

        startBuyModalTimeout();
    }

    // ==================== 房屋升级 ====================
    /**
     * 升级房屋
     * @param {number} pos - 格子位置
     */
    function upgradeHouse(pos) {
        const cell = BOARD[pos];
        if (!cell || cell.type !== 'land') return;

        const ownerIdx = GameState.getPropertyOwner(pos);
        const localPlayerIdx = GameState.get('localPlayerIndex');
        const current = GameState.getCurrentPlayer();

        if (ownerIdx !== localPlayerIdx) {
            GameState.addLog('这不是你的地产！', 'bad');
            return;
        }

        if (!canUpgradeHouse(pos)) {
            GameState.addLog('无法升级房屋！可能原因：资金不足、颜色组不完整或已达到最高级', 'bad');
            return;
        }

        SocketManager.emit('game:upgrade-house', { cellId: pos }, (res) => {
            if (!res.success) {
                GameState.addLog(`升级失败: ${res.error}`, 'bad');
            }
        });
    }

    /**
     * 检查是否可以升级房屋
     * @param {number} pos - 格子位置
     * @returns {boolean}
     */
    function canUpgradeHouse(pos) {
        const cell = BOARD[pos];
        if (!cell || cell.type !== 'land') return false;

        const ownerIdx = GameState.getPropertyOwner(pos);
        const localPlayerIdx = GameState.get('localPlayerIndex');
        const current = GameState.getCurrentPlayer();

        if (ownerIdx !== localPlayerIdx) return false;

        const currentLevel = GameState.getHouseLevel(pos);
        if (currentLevel >= 5) return false; // 已经是酒店

        // 检查资金
        const housePrice = cell.housePrice || 50;
        if (current.money < housePrice) return false;

        // 检查颜色组完整性
        if (!isColorGroupComplete(cell.color)) return false;

        // 检查邻居房屋等级（必须平衡）
        if (!areNeighborsBalanced(pos, cell.color)) return false;

        return true;
    }

    /**
     * 检查颜色组是否完整
     * @param {string} color - 颜色
     * @returns {boolean}
     */
    function isColorGroupComplete(color) {
        const group = COLOR_GROUPS[color];
        if (!group) return false;

        const ownerIdx = GameState.get('localPlayerIndex');
        return group.positions.every(pos => {
            const owner = GameState.getPropertyOwner(pos);
            return owner === ownerIdx;
        });
    }

    /**
     * 检查邻居房屋等级是否平衡
     * @param {number} pos - 格子位置
     * @param {string} color - 颜色
     * @returns {boolean}
     */
    function areNeighborsBalanced(pos, color) {
        const group = COLOR_GROUPS[color];
        if (!group) return false;

        const levels = group.positions.map(p => GameState.getHouseLevel(p));
        const currentLevel = GameState.getHouseLevel(pos);
        const maxLevel = Math.max(...levels);

        // 建造规则：新建房屋的等级不能超过邻居的最高等级
        // 即 currentLevel + 1 <= maxLevel + 1 => currentLevel <= maxLevel
        return currentLevel <= maxLevel;
    }

    // ==================== 房屋出售 ====================
    /**
     * 出售房屋
     * @param {number} pos - 格子位置
     */
    function sellHouse(pos) {
        const cell = BOARD[pos];
        if (!cell || cell.type !== 'land') return;

        const ownerIdx = GameState.getPropertyOwner(pos);
        const localPlayerIdx = GameState.get('localPlayerIndex');

        if (ownerIdx !== localPlayerIdx) {
            GameState.addLog('这不是你的地产！', 'bad');
            return;
        }

        const currentLevel = GameState.getHouseLevel(pos);
        if (currentLevel <= 0) {
            GameState.addLog('没有房屋可以出售！', 'bad');
            return;
        }

        SocketManager.emit('game:sell-house', { cellId: pos }, (res) => {
            if (!res.success) {
                GameState.addLog(`出售失败: ${res.error}`, 'bad');
            }
        });
    }

    // ==================== 抵押 ====================
    /**
     * 抵押地产
     * @param {number} pos - 格子位置
     */
    function mortgageProperty(pos) {
        const cell = BOARD[pos];
        if (!cell) return;

        const ownerIdx = GameState.getPropertyOwner(pos);
        const localPlayerIdx = GameState.get('localPlayerIndex');

        if (ownerIdx !== localPlayerIdx) {
            GameState.addLog('这不是你的地产！', 'bad');
            return;
        }

        if (GameState.isPropertyMortgaged(pos)) {
            GameState.addLog('该地产已经抵押！', 'bad');
            return;
        }

        const currentLevel = GameState.getHouseLevel(pos);
        if (currentLevel > 0) {
            GameState.addLog('请先出售所有房屋再抵押！', 'bad');
            return;
        }

        SocketManager.emit('game:mortgage-property', { cellId: pos }, (res) => {
            if (!res.success) {
                GameState.addLog(`抵押失败: ${res.error}`, 'bad');
            }
        });
    }

    /**
     * 解除抵押
     * @param {number} pos - 格子位置
     */
    function unmortgageProperty(pos) {
        const cell = BOARD[pos];
        if (!cell) return;

        const ownerIdx = GameState.getPropertyOwner(pos);
        const localPlayerIdx = GameState.get('localPlayerIndex');

        if (ownerIdx !== localPlayerIdx) {
            GameState.addLog('这不是你的地产！', 'bad');
            return;
        }

        if (!GameState.isPropertyMortgaged(pos)) {
            GameState.addLog('该地产未抵押！', 'bad');
            return;
        }

        const current = GameState.getCurrentPlayer();
        const unmortgageCost = Math.floor(cell.price * GameConfig.BUILDING.UNMORTGAGE_COST_RATIO);

        if (current.money < unmortgageCost) {
            GameState.addLog(`资金不足！需要 $${unmortgageCost}`, 'bad');
            return;
        }

        SocketManager.emit('game:unmortgage-property', { cellId: pos }, (res) => {
            if (!res.success) {
                GameState.addLog(`解除抵押失败: ${res.error}`, 'bad');
            }
        });
    }

    // ==================== 格子点击处理 ====================
    /**
     * 处理格子点击
     * @param {number} row - 行
     * @param {number} col - 列
     */
    function handleCellClick(row, col) {
        const position = BoardRenderer.getPositionFromRC(row, col);
        const cell = BOARD[position];
        if (!cell) return;

        const ownerIdx = GameState.getPropertyOwner(position);
        const localPlayerIdx = GameState.get('localPlayerIndex');
        const isMyTurn = GameState.isMyTurn();

        // 显示格子详情面板
        showBoardCenterPanel(cell, position, ownerIdx);
    }

    /**
     * 显示棋盘中心面板
     * @param {Object} cell - 格子数据
     * @param {number} pos - 格子位置
     * @param {number} ownerIdx - 业主索引
     */
    function showBoardCenterPanel(cell, pos, ownerIdx) {
        const panel = document.getElementById('board-center-panel');
        const overlay = document.getElementById('board-center-overlay');

        if (!panel) return;

        const current = GameState.getCurrentPlayer();
        const isMyTurn = GameState.isMyTurn();
        const isMyProperty = ownerIdx === GameState.get('localPlayerIndex');
        const localPlayerIdx = GameState.get('localPlayerIndex');

        // 构建面板内容
        let html = `
            <div class="panel-header">
                <h3>
                    ${cell.color ? `<span class="color-badge" style="background:${BoardRenderer.COLOR_MAP[cell.color] || '#888'}"></span>` : ''}
                    ${cell.name}
                </h3>
                <button class="close-btn" onclick="closeBoardCenterPanel()">×</button>
            </div>
            <div class="panel-body">
        `;

        // 基本信息
        if (cell.price > 0) {
            html += `
                <div class="info-row">
                    <span class="label">价格</span>
                    <span class="value">$${cell.price}</span>
                </div>
            `;
        }

        if (cell.type === 'land' && cell.rent) {
            html += `
                <div class="section-title">租金表</div>
                <table class="rent-table">
                    <thead>
                        <tr><th>状态</th><th>租金</th></tr>
                    </thead>
                    <tbody>
                        <tr><td>空地</td><td>$${cell.rent[0]}</td></tr>
                        ${cell.rent[1] ? `<tr><td>1 房</td><td>$${cell.rent[1]}</td></tr>` : ''}
                        ${cell.rent[2] ? `<tr><td>2 房</td><td>$${cell.rent[2]}</td></tr>` : ''}
                        ${cell.rent[3] ? `<tr><td>3 房</td><td>$${cell.rent[3]}</td></tr>` : ''}
                        ${cell.rent[4] ? `<tr><td>4 房</td><td>$${cell.rent[4]}</td></tr>` : ''}
                        ${cell.rent[5] ? `<tr><td>酒店</td><td>$${cell.rent[5]}</td></tr>` : ''}
                    </tbody>
                </table>
            `;

            if (cell.housePrice) {
                html += `
                    <div class="info-row">
                        <span class="label">房屋价格</span>
                        <span class="value">$${cell.housePrice}</span>
                    </div>
                `;
            }
        }

        if (cell.type === 'station') {
            html += `
                <div class="info-row">
                    <span class="label">租金</span>
                    <span class="value">根据拥有站点数计算</span>
                </div>
            `;
        }

        if (cell.type === 'utility') {
            html += `
                <div class="info-row">
                    <span class="label">租金</span>
                    <span class="value">根据骰子点数计算</span>
                </div>
            `;
        }

        // 业主信息
        if (ownerIdx !== null && ownerIdx !== undefined) {
            const players = GameState.get('players') || [];
            const owner = players[ownerIdx];
            const ownerColor = GameConfig.PLAYER.COLORS[ownerIdx] || '#888';

            html += `
                <div class="owner-info">
                    <div class="owner-avatar" style="color: ${ownerColor}">
                        ${owner?.avatar || GameConfig.PLAYER.AVATARS[ownerIdx] || '?'}
                    </div>
                    <div>
                        <div style="font-weight: bold; color: ${ownerColor}">${owner?.name || '玩家' + (ownerIdx + 1)}</div>
                        <div style="font-size: 0.85rem; color: rgba(30,41,59,0.6)">业主</div>
                    </div>
                </div>
            `;
        }

        // 操作按钮
        if (cell.type === 'land' && isMyProperty) {
            const houseLevel = GameState.getHouseLevel(pos);
            const housePrice = cell.housePrice || 50;
            const sellPrice = Math.floor(housePrice / 2);
            const isMortgaged = GameState.isPropertyMortgaged(pos);

            html += `<div class="section-title">建筑管理</div>`;
            html += `<div class="house-status">`;
            html += `<div class="house-visual">`;
            for (let i = 0; i < 5; i++) {
                if (i < houseLevel) {
                    html += `<div class="house-icon ${i === 4 ? 'hotel' : ''}">${i === 4 ? 'H' : ''}</div>`;
                } else {
                    html += `<div class="house-icon empty"></div>`;
                }
            }
            html += `</div>`;
            html += `<div class="house-level">${houseLevel === 5 ? '酒店' : houseLevel + ' 房'}</div>`;
            html += `</div>`;

            html += `<div class="house-actions">`;

            // 升级按钮
            if (!isMortgaged && houseLevel < 5 && current && current.money >= housePrice) {
                if (isColorGroupComplete(cell.color) && areNeighborsBalanced(pos, cell.color)) {
                    html += `<button class="action-btn upgrade" onclick="upgradeThisHouse(${pos})">
                        🏗️ ${houseLevel === 4 ? '建酒店' : '建房屋'} $${housePrice}
                    </button>`;
                }
            }

            // 出售按钮
            if (houseLevel > 0) {
                html += `<button class="action-btn sell" onclick="sellThisHouse(${pos})">
                    💵 卖房 +$${sellPrice}
                </button>`;
            }

            // 抵押按钮
            if (houseLevel === 0) {
                const mortgageValue = Math.floor(cell.price * GameConfig.BUILDING.MORTGAGE_VALUE_RATIO);
                if (isMortgaged) {
                    const unmortgageCost = Math.floor(cell.price * GameConfig.BUILDING.UNMORTGAGE_COST_RATIO);
                    html += `<button class="action-btn unmortgage" onclick="unmortgageProperty(${pos})">
                        🏦 解除抵押 $${unmortgageCost}
                    </button>`;
                } else {
                    html += `<button class="action-btn mortgage" onclick="mortgageProperty(${pos})">
                        🏦 抵押 +$${mortgageValue}
                    </button>`;
                }
            }

            html += `</div>`;
        }

        html += `</div>`; // panel-body
        panel.innerHTML = html;
        panel.classList.add('show');

        if (overlay) {
            overlay.classList.add('show');
        }
    }

    /**
     * 关闭棋盘中心面板
     */
    function closeBoardCenterPanel() {
        const panel = document.getElementById('board-center-panel');
        const overlay = document.getElementById('board-center-overlay');
        if (panel) panel.classList.remove('show');
        if (overlay) overlay.classList.remove('show');
    }

    // ==================== 公共接口 ====================
    return {
        buyProperty,
        skipBuyProperty,
        closeBuyModal,
        showBuyModal,
        upgradeHouse,
        sellHouse,
        mortgageProperty,
        unmortgageProperty,
        handleCellClick,
        showBoardCenterPanel,
        closeBoardCenterPanel,
        canUpgradeHouse,
        isColorGroupComplete,
        areNeighborsBalanced
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PropertyManager;
}
