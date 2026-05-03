/**
 * 游戏操作控制器 - 宠物大富翁
 * =============================================
 * 统一管理游戏中所有玩家操作按键的逻辑
 * 包括：掷骰子、结束回合、支付保释金等
 * =============================================
 */

const GameActions = (function() {
    'use strict';

    // ==================== 元素引用缓存 ====================
    let _rollBtn = null;
    let _endTurnBtn = null;
    let _endTurnHint = null;
    let _payJailFineBtn = null;
    let _dice1 = null;
    let _dice2 = null;

    // ==================== 初始化 ====================
    /**
     * 初始化游戏操作控制器
     */
    function init() {
        console.log('[GameActions.init] 开始初始化');
        _rollBtn = document.getElementById('rollBtn') || document.getElementById('rollDiceBtn');
        _endTurnBtn = document.getElementById('endTurnBtn');
        _endTurnHint = document.getElementById('endTurnHint');
        _payJailFineBtn = document.getElementById('payJailFineBtn');
        _dice1 = document.getElementById('dice1');
        _dice2 = document.getElementById('dice2');

        console.log('[GameActions.init] 元素获取结果:');
        console.log('  - _rollBtn:', _rollBtn);
        console.log('  - _endTurnBtn:', _endTurnBtn);
        console.log('  - _dice1:', _dice1);
        console.log('  - _dice2:', _dice2);

        // 注意：按钮点击事件已在 HTML 中通过 onclick 属性绑定
        // 这里不需要再添加 addEventListener，避免重复触发

        console.log('[GameActions.init] 初始化完成');
    }

    // ==================== 掷骰子操作 ====================
    /**
     * 掷骰子
     */
    function rollDice() {
        console.log('[rollDice] 点击了掷骰子按钮');

        // 检查按钮是否已禁用，防止重复触发
        if (_rollBtn && _rollBtn.disabled) {
            console.log('[rollDice] 按钮已禁用，忽略重复点击');
            return;
        }

        disableRollButton();

        const waitingForDice = GameState.isWaitingForDice();
        const isAnimating = GameState.isAnimating();
        const current = GameState.getCurrentPlayer();
        const localPlayerId = GameState.get('localPlayerId');
        const isMyTurn = current && current.id === localPlayerId;

        console.log('[rollDice] 检查条件:');
        console.log('  - waitingForDice:', waitingForDice);
        console.log('  - isAnimating:', isAnimating);
        console.log('  - current:', current?.name, current?.id);
        console.log('  - localPlayerId:', localPlayerId);
        console.log('  - isMyTurn:', isMyTurn);

        if (!waitingForDice) {
            console.log('[rollDice] ❌ 不等待掷骰，等待状态:', waitingForDice);
            enableRollButton();
            return;
        }

        if (isAnimating) {
            console.log('[rollDice] ❌ 正在动画中，无法掷骰');
            enableRollButton();
            return;
        }

        if (!current || !isMyTurn) {
            console.log('[rollDice] ❌ 不是自己的回合');
            enableRollButton();
            return;
        }

        console.log('[rollDice] ✅ 条件检查通过，准备发送请求');

        GameState.set('waitingForDice', false);
        GameState.set('diceRolled', true);

        startDiceAnimation();

        // 通过 window 对象访问全局 socket（由 monopoly.html 定义）
        const globalSocket = typeof window.socket !== 'undefined' ? window.socket : null;
        const globalSocketConnected = typeof window.socketConnected !== 'undefined' ? window.socketConnected : false;

        console.log('[rollDice] socket 检查: globalSocket:', globalSocket ? '存在' : 'null', 'globalSocketConnected:', globalSocketConnected);

        if (globalSocket && globalSocketConnected) {
            globalSocket.emit('game:roll-dice', {}, (res) => {
                console.log('[rollDice] 服务器响应:', res);
                if (!res.success) {
                    console.log('[rollDice] ❌ 服务器返回失败:', res.error);
                    stopDiceAnimation();
                    GameState.set('waitingForDice', true);
                    GameState.set('diceRolled', false);
                    updateRollButtonState();
                }
            });
        } else {
            console.log('[rollDice] ❌ socket 未连接');
            stopDiceAnimation();
            GameState.set('waitingForDice', true);
            GameState.set('diceRolled', false);
            updateRollButtonState();
        }
    }

    /**
     * 开始骰子动画
     */
    function startDiceAnimation() {
        if (_dice1) _dice1.classList.add('rolling');
        if (_dice2) _dice2.classList.add('rolling');
    }

    /**
     * 停止骰子动画
     */
    function stopDiceAnimation() {
        if (_dice1) _dice1.classList.remove('rolling');
        if (_dice2) _dice2.classList.remove('rolling');
    }

    /**
     * 显示骰子结果
     * @param {Array} dice - 骰子点数 [n1, n2]
     */
    function showDiceResult(dice) {
        if (_dice1) {
            _dice1.classList.remove('rolling');
            _dice1.classList.add('result');
            _dice1.textContent = dice[0];
        }
        if (_dice2) {
            _dice2.classList.remove('rolling');
            _dice2.classList.add('result');
            _dice2.textContent = dice[1];
        }
    }

    /**
     * 清除骰子结果显示
     */
    function clearDiceResult() {
        if (_dice1) _dice1.classList.remove('result');
        if (_dice2) _dice2.classList.remove('result');
    }

    /**
     * 重置骰子显示
     */
    function resetDice() {
        if (_dice1) {
            _dice1.classList.remove('rolling', 'result');
            _dice1.textContent = '?';
        }
        if (_dice2) {
            _dice2.classList.remove('rolling', 'result');
            _dice2.textContent = '?';
        }
    }

    // ==================== 结束回合操作 ====================
    /**
     * 结束当前回合
     */
    function endTurn() {
        const current = GameState.getCurrentPlayer();
        if (!current || current.id !== GameState.get('localPlayerId')) return;

        if (GameState.isWaitingForBuy() && GameState.get('pendingProperty')) {
            GameState.addLog(`⚠️ 请先处理购买弹窗，不能直接结束回合`, 'bad');
            PropertyManager.showBuyModal(GameState.get('pendingProperty'));
            return;
        }

        disableEndTurnButton();

        // 通过 window 对象访问全局 socket（由 monopoly.html 定义）
        const globalSocket = typeof window.socket !== 'undefined' ? window.socket : null;
        const globalSocketConnected = typeof window.socketConnected !== 'undefined' ? window.socketConnected : false;

        if (globalSocket && globalSocketConnected) {
            globalSocket.emit('game:end-turn', {}, (res) => {
                if (res.success) {
                    GameState.addLog(`🔄 回合结束，轮到下一位玩家`, 'good');
                    GameState.set('waitingForEndTurn', false);
                    hideRollButton();
                    updateEndTurnButtonState();
                } else {
                    GameState.addLog(`❌ ${res.message || res.error}`, 'bad');
                    enableEndTurnButton();
                    updateEndTurnButtonState();
                }
            });
        }
    }

    // ==================== 支付保释金操作 ====================
    /**
     * 支付保释金
     */
    function payJailFine() {
        const current = GameState.getCurrentPlayer();
        if (!current || current.id !== GameState.get('localPlayerId') || !current.inJail) return;

        if (_payJailFineBtn) {
            _payJailFineBtn.disabled = true;
            _payJailFineBtn.textContent = '处理中...';
        }

        // 通过 window 对象访问全局 socket（由 monopoly.html 定义）
        const globalSocket = typeof window.socket !== 'undefined' ? window.socket : null;
        const globalSocketConnected = typeof window.socketConnected !== 'undefined' ? window.socketConnected : false;

        if (globalSocket && globalSocketConnected) {
            globalSocket.emit('game:pay-jail-fine', {}, (res) => {
                if (res.success) {
                    GameState.addLog(`💰 支付 $${res.fine} 保释金成功出狱！`, 'good');
                    GameState.set('waitingForDice', true);
                    GameState.set('diceRolled', false);
                    updateRollButtonState();
                    updateJailFineButton();
                    updateUI();
                } else {
                    GameState.addLog(`❌ 支付失败: ${res.error}`, 'error');
                    if (_payJailFineBtn) {
                        _payJailFineBtn.disabled = false;
                        _payJailFineBtn.textContent = `💰 支付 $${GameConfig.JAIL_FINE} 保释金出狱`;
                    }
                }
            });
        } else {
            if (_payJailFineBtn) {
                _payJailFineBtn.disabled = false;
                _payJailFineBtn.textContent = `💰 支付 $${GameConfig.JAIL_FINE} 保释金出狱`;
            }
        }
    }

    // ==================== 按钮状态管理 ====================
    /**
     * 更新掷骰按钮状态
     */
    function updateRollButtonState() {
        console.log('[GameActions] updateRollButtonState 被调用');
        // 如果按钮引用失效，重新获取
        if (!_rollBtn) {
            _rollBtn = document.getElementById('rollBtn') || document.getElementById('rollDiceBtn');
            console.log('[GameActions] 重新获取 _rollBtn:', _rollBtn);
        }
        if (!_rollBtn) {
            console.log('[GameActions] _rollBtn 为 null，无法更新按钮');
            return;
        }

        const current = GameState.getCurrentPlayer();
        const localPlayerId = GameState.get('localPlayerId');
        const isMyTurn = current && current.id === localPlayerId;
        const waitingForDice = GameState.isWaitingForDice();
        const notAnimating = !GameState.isAnimating();
        const notWaitingForBuy = !GameState.get('waitingForBuy');
        const diceRolled = GameState.hasRolledDice();
        const inJail = current?.inJail;

        console.log('[GameActions] 按钮状态检查:');
        console.log('  - current:', current?.name, current?.id);
        console.log('  - localPlayerId:', localPlayerId);
        console.log('  - isMyTurn:', isMyTurn);
        console.log('  - waitingForDice:', waitingForDice);
        console.log('  - diceRolled:', diceRolled);
        console.log('  - notAnimating:', notAnimating);
        console.log('  - notWaitingForBuy:', notWaitingForBuy);
        console.log('  - inJail:', inJail);

        // 条件：是我的回合、等待掷骰、未掷过、未在动画中、不等待购买
        const shouldEnable = isMyTurn && waitingForDice && !diceRolled && notAnimating && notWaitingForBuy;

        // 只有在玩家自己的回合时才显示按钮
        const shouldShow = isMyTurn && waitingForDice && !diceRolled && notAnimating && notWaitingForBuy;

        console.log('[GameActions] shouldEnable:', shouldEnable, 'shouldShow:', shouldShow);
        console.log('[GameActions] 按钮样式设置: display=', shouldShow ? 'inline-block' : 'none', 'disabled=', !shouldEnable);

        _rollBtn.disabled = !shouldEnable;
        _rollBtn.style.display = shouldShow ? 'inline-block' : 'none';
        _rollBtn.style.pointerEvents = shouldShow ? 'auto' : 'none';

        updateEndTurnButtonState();
    }

    /**
     * 更新结束回合按钮状态
     */
    function updateEndTurnButtonState() {
        // 如果按钮引用失效，重新获取
        if (!_endTurnBtn) {
            _endTurnBtn = document.getElementById('endTurnBtn');
            _endTurnHint = document.getElementById('endTurnHint');
        }
        if (!_endTurnBtn) return;

        const current = GameState.getCurrentPlayer();
        const isMyTurn = current && current.id === GameState.get('localPlayerId');
        const inJail = current?.inJail;

        // 有待处理的购买弹窗时，禁止结束回合
        if (GameState.get('waitingForBuy') && GameState.get('pendingProperty')) {
            _endTurnBtn.disabled = true;
            _endTurnBtn.style.display = 'inline-block';
            showEndTurnHint(`请先处理购买弹窗：${GameState.get('pendingProperty').name}`, true);
            return;
        }

        // 入狱玩家在掷骰后可以直接结束回合（不需要等待格子事件）
        // 入狱玩家：waitingForEndTurn=true 时可以结束回合
        // 正常玩家：waitingForEndTurn=true 且没有购买弹窗时可以结束回合
        const canEndTurn = isMyTurn && current?.money >= 0 &&
            (GameState.get('waitingForEndTurn') || (inJail && GameState.get('diceRolled')));

        _endTurnBtn.disabled = !canEndTurn;
        // 入狱玩家掷骰后显示结束回合按钮，正常玩家等待格子事件后才显示
        const shouldShow = isMyTurn && (GameState.get('waitingForEndTurn') || (inJail && GameState.get('diceRolled')));
        _endTurnBtn.style.display = shouldShow ? 'inline-block' : 'none';

        // 更新提示文本
        if (_endTurnHint) {
            if (shouldShow) {
                if (inJail) {
                    _endTurnHint.textContent = '在狱中度过了本回合，请结束回合';
                    _endTurnHint.style.color = 'var(--info)';
                } else if (current?.money < 0) {
                    _endTurnHint.textContent = '⚠️ 现金为负！请通过交易或抵押房产使现金变为正数';
                    _endTurnHint.style.color = 'var(--bad)';
                } else {
                    _endTurnHint.textContent = '请选择结束回合';
                    _endTurnHint.style.color = 'var(--info)';
                }
                _endTurnHint.style.display = 'block';
            } else {
                _endTurnHint.style.display = 'none';
            }
        }
    }

    /**
     * 更新支付保释金按钮
     */
    function updateJailFineButton() {
        if (!_payJailFineBtn) return;

        const current = GameState.getCurrentPlayer();
        if (current && current.id === GameState.get('localPlayerId') && current.inJail) {
            _payJailFineBtn.style.display = 'block';
            _payJailFineBtn.disabled = false;
            _payJailFineBtn.textContent = `💰 支付 $${GameConfig.JAIL_FINE} 保释金出狱`;
        } else {
            _payJailFineBtn.style.display = 'none';
        }
    }

    /**
     * 显示结束回合提示
     * @param {string} text - 提示文本
     * @param {boolean} isError - 是否为错误提示
     */
    function showEndTurnHint(text, isError = false) {
        if (_endTurnHint) {
            _endTurnHint.textContent = text;
            _endTurnHint.style.color = isError ? 'var(--bad)' : 'var(--info)';
            _endTurnHint.style.display = 'block';
        }
    }

    /**
     * 隐藏结束回合提示
     */
    function hideEndTurnHint() {
        if (_endTurnHint) {
            _endTurnHint.style.display = 'none';
        }
    }

    // ==================== 按钮显示/隐藏控制 ====================
    /**
     * 显示掷骰按钮
     */
    function showRollButton() {
        if (_rollBtn) {
            _rollBtn.style.display = 'inline-block';
            _rollBtn.disabled = false;
        }
    }

    /**
     * 隐藏掷骰按钮
     */
    function hideRollButton() {
        if (_rollBtn) {
            _rollBtn.style.display = 'none';
            _rollBtn.disabled = true;
        }
    }

    /**
     * 显示结束回合按钮
     */
    function showEndTurnButton() {
        if (_endTurnBtn) {
            _endTurnBtn.style.display = 'inline-block';
        }
    }

    /**
     * 隐藏结束回合按钮
     */
    function hideEndTurnButton() {
        if (_endTurnBtn) {
            _endTurnBtn.style.display = 'none';
        }
    }

    /**
     * 禁用掷骰按钮
     */
    function disableRollButton() {
        if (_rollBtn) {
            _rollBtn.disabled = true;
            _rollBtn.style.pointerEvents = 'none';
        }
    }

    /**
     * 启用掷骰按钮
     */
    function enableRollButton() {
        if (_rollBtn) {
            _rollBtn.disabled = false;
            _rollBtn.style.pointerEvents = 'auto';
        }
    }

    /**
     * 禁用结束回合按钮
     */
    function disableEndTurnButton() {
        if (_endTurnBtn) {
            _endTurnBtn.disabled = true;
        }
    }

    /**
     * 启用结束回合按钮
     */
    function enableEndTurnButton() {
        if (_endTurnBtn) {
            _endTurnBtn.disabled = false;
        }
    }

    /**
     * 更新所有UI状态（快捷方法）
     */
    function updateUI() {
        updateRollButtonState();
        updateEndTurnButtonState();
        updateJailFineButton();
    }

    // ==================== 回合流程处理 ====================
    /**
     * 处理回合结束（接收服务器事件）
     * @param {Object} data - 回合数据
     */
    function handleTurnEnded(data) {
        hideRollButton();
        disableRollButton();

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        const idx = GameState.get('players')?.findIndex(p => p.id === data.nextPlayerId);
        if (idx >= 0) GameState.set('currentPlayerIndex', idx);

        GameState.set('diceRolled', false);
        GameState.set('waitingForEndTurn', false);
        GameState.set('waitingForBuy', false);

        GameState.set('waitingForDice', true);

        resetDice();
        updateUI();

        BoardRenderer?.renderAllPieces?.();
    }

    /**
     * 处理额外回合（掷出双数）
     * @param {Object} data - 额外回合数据
     */
    function handleTurnExtra(data) {
        hideRollButton();
        disableRollButton();

        if (data.players) {
            data.players.forEach(p => GameState.updatePlayer(p));
        }

        GameState.set('waitingForDice', true);
        GameState.set('diceRolled', false);
        GameState.set('waitingForEndTurn', false);

        updateUI();
        GameState.addLog(`${data.player?.name || '玩家'} 掷出相同点数，可以继续掷骰！`, 'good');
    }

    /**
     * 处理连续回合
     * @param {Object} data - 回合数据
     */
    function handleTurnExtraTurn(data) {
        hideRollButton();
        disableRollButton();

        GameState.set('waitingForDice', true);
        GameState.set('diceRolled', false);
        GameState.set('waitingForEndTurn', false);

        updateUI();
        GameState.addLog(data.message, 'good');
    }

    /**
     * 处理等待结束状态
     * @param {Object} data - 等待数据
     */
    function handleTurnAwaitingEnd(data) {
        GameState.set('waitingForEndTurn', true);
        GameState.set('waitingForDice', false);

        hideRollButton();

        if (data.canEndTurn) {
            GameState.addLog(`⏳ ${data.playerName} 需要选择结束回合或进行交易/抵押`, 'info');
        } else {
            GameState.addLog(`⚠️ ${data.playerName} 现金为负数，无法结束回合！`, 'bad');
        }

        updateUI();
    }

    // ==================== 公共接口 ====================
    return {
        // 初始化
        init,

        // 操作
        rollDice,
        endTurn,
        payJailFine,

        // 骰子
        startDiceAnimation,
        stopDiceAnimation,
        showDiceResult,
        clearDiceResult,
        resetDice,

        // 按钮状态
        updateRollButtonState,
        updateEndTurnButtonState,
        updateJailFineButton,
        showEndTurnHint,
        hideEndTurnHint,
        updateUI,

        // 按钮显示/隐藏
        showRollButton,
        hideRollButton,
        showEndTurnButton,
        hideEndTurnButton,

        // 按钮启用/禁用
        disableRollButton,
        enableRollButton,
        disableEndTurnButton,
        enableEndTurnButton,

        // 回合处理
        handleTurnEnded,
        handleTurnExtra,
        handleTurnExtraTurn,
        handleTurnAwaitingEnd
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameActions;
}
