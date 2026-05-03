/**
 * 骰子模块 - 宠物大富翁
 * =============================================
 * 处理骰子投掷逻辑和动画
 * =============================================
 */

const DiceController = (function() {
    'use strict';

    // ==================== 骰子元素引用 ====================
    let dice1El = null;
    let dice2El = null;
    let rollButtonEl = null;

    // ==================== 初始化 ====================
    /**
     * 初始化骰子模块
     */
    function init() {
        dice1El = document.getElementById('dice1');
        dice2El = document.getElementById('dice2');
        rollButtonEl = document.getElementById('rollBtn');

        if (dice1El) {
            dice1El.addEventListener('click', roll);
        }
        if (dice2El) {
            dice2El.addEventListener('click', roll);
        }
    }

    // ==================== 掷骰子 ====================
    /**
     * 掷骰子动作
     */
    function roll() {
        if (!GameState.isWaitingForDice() || GameState.isAnimating()) {
            return;
        }

        const current = GameState.getCurrentPlayer();
        if (!current || current.id !== GameState.get('localPlayerId')) {
            return;
        }

        // 立即禁用按钮，防止重复点击
        disableRollButton();

        GameState.setWaitingForDice(false);
        GameState.setDiceRolled(true);

        // 开始滚动动画
        if (dice1El) dice1El.classList.add('rolling');
        if (dice2El) dice2El.classList.add('rolling');

        // 发送到服务器
        SocketManager.emit('game:roll-dice', {}, (res) => {
            if (!res.success) {
                // 失败时重置状态
                if (dice1El) dice1El.classList.remove('rolling');
                if (dice2El) dice2El.classList.remove('rolling');
                GameState.setWaitingForDice(true);
                GameState.setDiceRolled(false);
                updateRollButtonState();
            }
        });
    }

    // ==================== 骰子结果处理 ====================
    /**
     * 处理骰子结果（由服务器事件触发）
     * @param {Object} data - 骰子数据 { dice: [n1, n2], isDouble: boolean }
     */
    function handleDiceRolled(data) {
        // 停止滚动动画
        if (dice1El) {
            dice1El.classList.remove('rolling');
            dice1El.classList.add('result');
            dice1El.textContent = data.dice[0];
        }
        if (dice2El) {
            dice2El.classList.remove('rolling');
            dice2El.classList.add('result');
            dice2El.textContent = data.dice[1];
        }

        // 动画结束后移除结果样式
        setTimeout(() => {
            if (dice1El) dice1El.classList.remove('result');
            if (dice2El) dice2El.classList.remove('result');
            GameState.setAnimating(false);
            disableRollButton();
        }, GameConfig.ANIMATION.DICE_RESULT_DURATION || 1500);

        // 添加日志
        const current = GameState.getCurrentPlayer();
        if (current) {
            const total = data.dice[0] + data.dice[1];
            GameState.addLog(`${current.name} 掷出 ${data.dice[0]} + ${data.dice[1]} = ${total}`,
                data.isDouble ? 'good' : '');

            if (data.isDouble) {
                GameState.addLog(`${current.name} 掷出相同点数！可以继续！`, 'good');
            }

            if (data.stillInJail) {
                GameState.addLog(`${current.name} 在狱中度过了第 ${current.jailTurns || 1} 回合`, 'info');
            }
        }

        // 如果强制入狱，直接返回
        if (data.forcedToJail) return;
    }

    // ==================== 按钮状态控制 ====================
    /**
     * 更新掷骰按钮状态
     */
    function updateRollButtonState() {
        if (!rollButtonEl) return;

        const current = GameState.getCurrentPlayer();
        const isMyTurn = current && current.id === GameState.get('localPlayerId');
        const waitingForDice = GameState.isWaitingForDice();
        const notAnimating = !GameState.isAnimating();
        const notWaitingForBuy = !GameState.get('waitingForBuy');
        const diceRolled = GameState.isDiceRolled();
        
        // 玩家在狱中时可以掷骰子（出狱后需要再掷一次才能移动）
        // 但如果已经掷过骰子（出狱后第一次掷完），不能再掷
        const inJail = current?.inJail;
        
        // 条件：是我的回合、等待掷骰、未掷过、未在动画中、不等待购买
        const shouldShow = isMyTurn && waitingForDice && !diceRolled && notAnimating && notWaitingForBuy;

        rollButtonEl.style.display = shouldShow ? 'inline-block' : 'none';
        rollButtonEl.disabled = !shouldShow;
    }

    /**
     * 禁用掷骰按钮
     */
    function disableRollButton() {
        if (rollButtonEl) {
            rollButtonEl.disabled = true;
        }
    }

    /**
     * 启用掷骰按钮
     */
    function enableRollButton() {
        if (rollButtonEl) {
            rollButtonEl.disabled = false;
        }
    }

    // ==================== 重置骰子 ====================
    /**
     * 重置骰子显示
     */
    function reset() {
        if (dice1El) {
            dice1El.classList.remove('rolling', 'result');
            dice1El.textContent = '?';
        }
        if (dice2El) {
            dice2El.classList.remove('rolling', 'result');
            dice2El.textContent = '?';
        }
    }

    // ==================== 回合额外处理 ====================
    /**
     * 处理连续双数可以继续掷骰
     * @param {Object} data - 回合数据
     */
    function handleTurnExtra(data) {
        const players = data.players || [];
        players.forEach(p => {
            GameState.updatePlayer(p);
        });

        GameState.setWaitingForDice(true);
        GameState.setDiceRolled(false);
        GameState.setAnimating(false);

        updateRollButtonState();
        GameState.addLog(`${data.player?.name || '玩家'} 掷出相同点数，可以继续掷骰！`, 'good');
    }

    // ==================== 公共接口 ====================
    return {
        init,
        roll,
        handleDiceRolled,
        updateRollButtonState,
        disableRollButton,
        enableRollButton,
        reset,
        handleTurnExtra
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = DiceController;
}
