/**
 * 拍卖系统模块 - 宠物大富翁
 * =============================================
 * 处理地产拍卖逻辑和UI
 * =============================================
 */

const AuctionManager = (function() {
    'use strict';

    // ==================== 拍卖配置 ====================
    const AUCTION_TURN_TIME = GameConfig.PURCHASE.AUCTION_TURN_TIME || 20000;

    // ==================== 拍卖状态 ====================
    let auctionTimeout = null;
    let countdownInterval = null;

    // ==================== 显示拍卖弹窗 ====================
    /**
     * 显示拍卖弹窗
     * @param {Object} data - 拍卖数据
     */
    function showAuctionModal(data) {
        // 合并数据
        GameState.setAuction({ ...GameState.getAuction(), ...data });
        if (data.highestBidder === null) {
            GameState.setAuction({ ...GameState.getAuction(), highestBidder: null, highestBidderId: null });
        }

        const cell = data.cell || GameState.getAuction()?.cell;
        const localPlayerId = GameState.get('localPlayerId');
        const localPlayer = GameState.get('players')?.find(p => p.id === localPlayerId);

        if (!cell) return;

        // 填充房产信息
        const cellInfoEl = document.getElementById('auctionCellInfo');
        if (cellInfoEl) {
            cellInfoEl.innerHTML = `
                <h3>${cell.name}</h3>
                <div>
                    ${cell.color ? `<span class="cell-color" style="background:${BoardRenderer.COLOR_MAP[cell.color] || '#888'}"></span>` : ''}
                    <span style="color:rgba(30,41,59,0.8)">挂牌价 $${cell.price}</span>
                </div>
            `;
        }

        // 更新价格显示
        updateAuctionBidDisplay(data);

        // 初始化倒计时
        initCountdown(data);

        // 渲染参与者列表
        renderAuctionPlayers(data.participants || [], localPlayerId);

        // 设置滑块
        setupAuctionSlider(data, localPlayer);

        // 显示弹窗
        const overlay = document.getElementById('auction-modal-overlay');
        if (overlay) {
            overlay.classList.add('show');
        }
    }

    // ==================== 更新拍卖价格显示 ====================
    /**
     * 更新拍卖价格显示
     * @param {Object} data - 拍卖数据
     */
    function updateAuctionBidDisplay(data) {
        const startPriceEl = document.getElementById('auctionStartPrice');
        const currentBidEl = document.getElementById('auctionCurrentBid');
        const highestBidderEl = document.getElementById('auctionHighestBidder');

        if (startPriceEl) {
            startPriceEl.textContent = `$${data.startPrice || GameState.getAuction()?.startPrice || 0}`;
        }
        if (currentBidEl) {
            currentBidEl.textContent = `$${data.highestBid}`;
        }
        if (highestBidderEl) {
            highestBidderEl.textContent = data.highestBidder ? data.highestBidder.name : '—';
        }
    }

    // ==================== 初始化倒计时 ====================
    function initCountdown(data) {
        const countdownEl = document.getElementById('auctionCountdown');
        if (!countdownEl) return;

        let remaining = 10;
        if (data.countdownEnd) {
            remaining = Math.max(0, Math.ceil((data.countdownEnd - Date.now()) / 1000));
        }
        countdownEl.textContent = remaining;
        countdownEl.classList.remove('urgent');
        if (remaining <= 3) {
            countdownEl.classList.add('urgent');
        }

        // 清除旧的定时器
        if (countdownInterval) {
            clearInterval(countdownInterval);
        }

        // 开始倒计时
        countdownInterval = setInterval(() => {
            remaining--;
            if (remaining < 0) remaining = 0;
            countdownEl.textContent = remaining;

            if (remaining <= 3) {
                countdownEl.classList.add('urgent');
            } else {
                countdownEl.classList.remove('urgent');
            }
        }, 1000);
    }

    // ==================== 渲染拍卖参与者 ====================
    /**
     * 渲染拍卖参与者列表
     * @param {Array} participants - 参与者列表
     * @param {string} localPlayerId - 本地玩家ID
     */
    function renderAuctionPlayers(participants, localPlayerId) {
        const listEl = document.getElementById('auctionPlayersList');
        if (!listEl) return;

        listEl.innerHTML = participants.map(p => {
            const isLocal = p.id === localPlayerId;
            const isHighestBidder = GameState.getAuction()?.highestBidderId === p.id;

            return `
                <div class="auction-player-item ${isLocal ? 'local' : ''} ${isHighestBidder ? 'highest' : ''}">
                    <span class="player-name">${p.name}${isLocal ? ' (你)' : ''}</span>
                    <span class="player-money">$${p.money}</span>
                    ${isHighestBidder ? '<span class="highest-badge">最高</span>' : ''}
                </div>
            `;
        }).join('');
    }

    // ==================== 设置拍卖滑块 ====================
    function setupAuctionSlider(data, localPlayer) {
        const slider = document.getElementById('auctionSlider');
        if (!slider) return;

        const startPrice = data.startPrice || GameState.getAuction()?.startPrice || 0;
        const hasBid = data.highestBidder !== null && data.highestBidder !== undefined &&
            data.highestBidder !== '' && data.highestBid !== startPrice;
        const sliderMin = hasBid ? data.highestBid + 10 : data.highestBid;
        const sliderMax = Math.max(localPlayer ? localPlayer.money : 1000, sliderMin);

        slider.min = sliderMin;
        slider.max = sliderMax;
        slider.value = hasBid ? data.highestBid + 10 : data.highestBid + 1;

        // 更新显示值
        updateSliderDisplay(slider.value);
    }

    /**
     * 更新滑块显示值
     * @param {number} value - 滑块值
     */
    function updateSliderDisplay(value) {
        const displayEl = document.getElementById('auctionBidAmount');
        if (displayEl) {
            displayEl.textContent = `$${value}`;
        }
    }

    // ==================== 出价 ====================
    /**
     * 出价
     */
    function placeBid() {
        const slider = document.getElementById('auctionSlider');
        if (!slider) return;

        const bidAmount = parseInt(slider.value);
        SocketManager.emit('auction:bid', { amount: bidAmount }, (res) => {
            if (!res.success) {
                GameState.addLog(`出价失败: ${res.error}`, 'bad');
            }
        });
    }

    /**
     * 跳过出价
     */
    function skipBid() {
        SocketManager.emit('auction:skip', {}, (res) => {
            if (!res.success) {
                GameState.addLog(`跳过失败: ${res.error}`, 'bad');
            }
        });
    }

    /**
     * 按金额调整出价
     * @param {number} amount - 调整金额
     */
    function adjustBidBy10(amount) {
        const slider = document.getElementById('auctionSlider');
        if (!slider) return;

        let newValue = parseInt(slider.value) + amount;
        newValue = Math.max(parseInt(slider.min), Math.min(parseInt(slider.max), newValue));
        slider.value = newValue;
        updateSliderDisplay(newValue);
    }

    // ==================== 关闭拍卖弹窗 ====================
    function closeAuctionModal() {
        const overlay = document.getElementById('auction-modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
        }

        if (countdownInterval) {
            clearInterval(countdownInterval);
            countdownInterval = null;
        }

        if (auctionTimeout) {
            clearTimeout(auctionTimeout);
            auctionTimeout = null;
        }

        GameState.clearAuction();
    }

    // ==================== 拍卖事件处理 ====================
    /**
     * 处理拍卖开始
     * @param {Object} data - 拍卖数据
     */
    function handleAuctionStarted(data) {
        const auction = data;
        const localPlayerId = GameState.get('localPlayerId');
        const localPlayer = GameState.get('players')?.find(p => p.id === localPlayerId);

        // 构建参与者列表
        const participants = (data.players || []).map(p => ({
            id: p.id,
            name: p.name,
            money: p.money,
            avatar: p.avatar
        }));

        // 确定当前出价者
        const currentBidder = participants.find(p => p.id === data.currentBidderId) || null;

        showAuctionModal({
            ...auction,
            participants,
            currentBidder,
            players: data.players
        });

        GameState.addLog(`🏷️ 拍卖开始：${data.cell.name}，起拍价 $${data.startPrice}`, 'info');
    }

    /**
     * 处理出价事件
     * @param {Object} data - 出价数据
     */
    function handleAuctionBid(data) {
        const auction = GameState.getAuction() || {};
        auction.highestBid = data.highestBid;
        auction.highestBidder = data.highestBidder;
        auction.highestBidderId = data.highestBidderId;
        auction.countdownEnd = data.countdownEnd;

        GameState.setAuction(auction);

        // 更新UI
        updateAuctionBidDisplay({ highestBid: data.highestBid, highestBidder: data.highestBidder });

        // 更新倒计时
        initCountdown({ countdownEnd: data.countdownEnd });

        // 更新参与者高亮
        const localPlayerId = GameState.get('localPlayerId');
        const participants = auction.participants || [];
        renderAuctionPlayers(participants, localPlayerId);

        // 更新滑块范围
        const slider = document.getElementById('auctionSlider');
        const localPlayer = GameState.get('players')?.find(p => p.id === localPlayerId);
        if (slider) {
            slider.min = data.highestBid + 10;
            slider.max = Math.max(localPlayer ? localPlayer.money : 1000, slider.min);
            slider.value = data.highestBid + 10;
            updateSliderDisplay(slider.value);
        }

        GameState.addLog(`💰 ${data.highestBidder?.name || '玩家'} 出价 $${data.highestBid}`, 'good');
    }

    /**
     * 处理跳过出价
     * @param {Object} data - 跳过数据
     */
    function handleAuctionSkip(data) {
        GameState.addLog(`${data.playerName || '玩家'} 跳过了出价`, 'info');
    }

    /**
     * 处理拍卖下一轮
     * @param {Object} data - 下一轮数据
     */
    function handleAuctionNextTurn(data) {
        const auction = GameState.getAuction() || {};
        auction.currentBidderIndex = data.currentBidderIndex;
        auction.countdownEnd = data.countdownEnd;

        const participants = auction.participants || [];
        const currentBidder = participants[data.currentBidderIndex];

        // 更新参与者高亮
        const localPlayerId = GameState.get('localPlayerId');
        renderAuctionPlayers(participants, localPlayerId);

        // 更新倒计时
        initCountdown({ countdownEnd: data.countdownEnd });

        GameState.addLog(`轮到 ${currentBidder?.name || '玩家'} 出价`, 'info');
    }

    /**
     * 处理拍卖倒计时更新
     * @param {Object} data - 倒计时数据
     */
    function handleAuctionCountdown(data) {
        initCountdown(data);
    }

    /**
     * 处理拍卖结束
     * @param {Object} data - 结束数据
     */
    function handleAuctionEnded(data) {
        closeAuctionModal();

        if (data.winner) {
            GameState.addLog(`🏆 拍卖结束：${data.cell.name} 由 ${data.winner.name || '玩家'} 以 $${data.price} 获得`, 'good');
        } else {
            GameState.addLog(`🏷️ 拍卖结束：${data.cell.name} 无人出价`, 'info');
        }

        // 更新地产指示器
        if (data.winner) {
            const ownerIdx = GameState.get('players')?.findIndex(p => p.id === data.winner.id);
            if (ownerIdx !== undefined && ownerIdx >= 0) {
                GameState.setPropertyOwner(data.cell.id, ownerIdx);
                BoardRenderer.updatePropertyIndicator(data.cell.id);
            }
        }
    }

    // ==================== 公共接口 ====================
    return {
        showAuctionModal,
        closeAuctionModal,
        placeBid,
        skipBid,
        adjustBidBy10,
        handleAuctionStarted,
        handleAuctionBid,
        handleAuctionSkip,
        handleAuctionNextTurn,
        handleAuctionCountdown,
        handleAuctionEnded,
        updateAuctionBidDisplay,
        updateSliderDisplay
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AuctionManager;
}
