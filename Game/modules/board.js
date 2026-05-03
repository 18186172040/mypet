/**
 * 棋盘渲染模块 - 宠物大富翁
 * =============================================
 * 处理游戏棋盘的初始化和渲染
 * =============================================
 */

const BoardRenderer = (function() {
    'use strict';

    // ==================== 棋盘位置映射 ====================
    /**
     * 将格子位置转换为棋盘行列坐标
     * 棋盘是11x11的网格，角落格子在(0,0), (0,10), (10,0), (10,10)
     * 边缘格子沿着四周排列
     * @param {number} position - 格子位置 (0-40)
     * @returns {Object} { row, col }
     */
    function getRCFromPosition(position) {
        // 棋盘布局 (11x11网格):
        // 0  -> (0, 0)  起点
        // 1-9 -> (0, 1-9) 上边
        // 10 -> (0, 10) 监狱
        // 11-19 -> (1-9, 10) 右边
        // 20 -> (10, 10) 免费停车
        // 21-29 -> (10, 9-1) 下边
        // 30 -> (10, 0) 入狱
        // 31-39 -> (9-1, 0) 左边

        if (position === 0) return { row: 0, col: 0 };
        if (position === 10) return { row: 0, col: 10 };
        if (position === 20) return { row: 10, col: 10 };
        if (position === 30) return { row: 10, col: 0 };

        if (position >= 1 && position <= 9) {
            return { row: 0, col: 10 - position };
        }
        if (position >= 11 && position <= 19) {
            return { row: position - 10, col: 10 };
        }
        if (position >= 21 && position <= 29) {
            return { row: 10, col: 30 - position };
        }
        if (position >= 31 && position <= 39) {
            return { row: 40 - position, col: 0 };
        }

        return { row: 0, col: 0 };
    }

    /**
     * 从行列坐标获取格子位置
     * @param {number} row - 行
     * @param {number} col - 列
     * @returns {number} 格子位置 (0-40)
     */
    function getPositionFromRC(row, col) {
        // 角落格子
        if (row === 0 && col === 0) return 0;
        if (row === 0 && col === 10) return 10;
        if (row === 10 && col === 10) return 20;
        if (row === 10 && col === 0) return 30;

        // 上边 (row=0, col=1-9)
        if (row === 0 && col >= 1 && col <= 9) {
            return 10 - col;
        }
        // 右边 (col=10, row=1-9)
        if (col === 10 && row >= 1 && row <= 9) {
            return 10 + row;
        }
        // 下边 (row=10, col=1-9)
        if (row === 10 && col >= 1 && col <= 9) {
            return 30 - col;
        }
        // 左边 (col=0, row=1-9)
        if (col === 0 && row >= 1 && row <= 9) {
            return 40 - row;
        }

        return 0;
    }

    // ==================== 颜色映射 ====================
    const COLOR_MAP = {
        brown: '#8B4513',
        blue: '#4A90D9',
        pink: '#FF69B4',
        orange: '#FF8C00',
        red: '#E74C3C',
        yellow: '#F1C40F',
        green: '#27AE60',
        purple: '#9B59B6',
        gold: '#FFD700',
        station: '#64748B',
        gray: '#475569'
    };

    // ==================== 初始化棋盘 ====================
    /**
     * 初始化棋盘DOM
     */
    function initBoard() {
        const boardEl = document.getElementById('board');
        if (!boardEl) return;

        boardEl.innerHTML = '';

        // 创建11x11的格子
        for (let row = 0; row < 11; row++) {
            for (let col = 0; col < 11; col++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.id = `cell-${row}-${col}`;
                cell.dataset.row = row;
                cell.dataset.col = col;

                // 检查是否是角落格子
                if ((row === 0 && col === 0) || (row === 0 && col === 10) ||
                    (row === 10 && col === 10) || (row === 10 && col === 0)) {
                    cell.classList.add('corner');
                }

                boardEl.appendChild(cell);
            }
        }

        // 填充棋盘内容
        renderBoard();
    }

    // ==================== 渲染棋盘 ====================
    /**
     * 渲染棋盘内容
     */
    function renderBoard() {
        for (let pos = 0; pos < BOARD.length; pos++) {
            const cellData = BOARD[pos];
            const { row, col } = getRCFromPosition(pos);
            const cellEl = document.getElementById(`cell-${row}-${col}`);

            if (!cellEl) continue;

            // 清除旧内容
            cellEl.innerHTML = '';
            cellEl.className = 'cell';

            // 应用格子类型样式
            applyCellStyles(cellEl, cellData);

            // 添加格子内容
            renderCellContent(cellEl, cellData, pos);

            // 添加棋子容器
            const piecesContainer = document.createElement('div');
            piecesContainer.className = 'pieces-container';
            piecesContainer.id = `pieces-${row}-${col}`;
            cellEl.appendChild(piecesContainer);
        }
    }

    // ==================== 格子类型配置 ====================
    /**
     * 格子类型样式映射表
     * 定义每种格子类型的CSS类名
     */
    const CELL_TYPE_CLASSES = {
        // 角落格子类型
        corner: ['corner'],
        
        // 入狱类型（单独样式）
        jail: ['jail'],
        
        // 地产类型
        land: ['land'],
        
        // 机会类型
        chance: ['chance'],
        
        // 命运类型
        destiny: ['destiny'],
        
        // 税务类型
        tax: ['tax'],
        
        // 公共设施类型
        utility: ['utility'],
        
        // 交通站点类型
        station: ['station'],
        
        // 交通类型
        transport: ['transport'],
        
        // 灰色地产类型
        gray: ['gray']
    };

    /**
     * 动作类型映射（角落格子的特殊动作）
     */
    const ACTION_CLASSES = {
        start: ['corner'],
        jail: ['jail'],
        parking: ['corner'],
        gotojail: ['jail']
    };

    // ==================== 应用格子样式 ====================
    /**
     * 根据格子类型应用样式
     * @param {HTMLElement} cellEl - 格子DOM元素
     * @param {Object} cellData - 格子数据
     */
    function applyCellStyles(cellEl, cellData) {
        // 移除所有类型相关样式类
        const typeClasses = [
            'corner', 'jail', 'land', 'chance', 'destiny', 
            'tax', 'utility', 'station', 'transport', 'gray',
            'brown', 'blue', 'pink', 'orange', 'red', 'yellow', 'green', 'purple'
        ];
        cellEl.classList.remove(...typeClasses);

        // 优先根据action（角落格子的特殊动作）应用样式
        if (cellData.action && ACTION_CLASSES[cellData.action]) {
            cellEl.classList.add(...ACTION_CLASSES[cellData.action]);
        }
        
        // 根据type应用基础样式
        if (cellData.type && CELL_TYPE_CLASSES[cellData.type]) {
            cellEl.classList.add(...CELL_TYPE_CLASSES[cellData.type]);
        }
        
        // 地产格子额外添加颜色类
        if (cellData.type === 'land' && cellData.color) {
            cellEl.classList.add(cellData.color);
        }
    }

    // ==================== 渲染格子内容 ====================
    /**
     * 渲染单个格子的内容
     * @param {HTMLElement} cellEl - 格子DOM元素
     * @param {Object} cellData - 格子数据
     * @param {number} pos - 格子位置
     */
    function renderCellContent(cellEl, cellData, pos) {
        // 颜色条 - 为所有可显示颜色的格子类型添加颜色条
        if ((cellData.color || cellData.type === 'chance' || cellData.type === 'destiny') && cellData.type !== 'corner') {
            const colorStrip = document.createElement('div');
            colorStrip.className = 'cell-color-strip';
            // 为机会/命运格子设置特殊颜色
            if (cellData.type === 'chance') {
                colorStrip.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
            } else if (cellData.type === 'destiny') {
                colorStrip.style.background = 'linear-gradient(135deg, #8b5cf6, #7c3aed)';
            } else {
                if (cellData.color !== 'station' && cellData.color !== 'gray') {
                    colorStrip.classList.add(cellData.color);
                }
                colorStrip.style.background = COLOR_MAP[cellData.color] || '#888';
            }
            cellEl.appendChild(colorStrip);
        }

        // 格子名称
        const nameEl = document.createElement('div');
        nameEl.className = 'cell-name';
        nameEl.textContent = cellData.name;
        cellEl.appendChild(nameEl);

        // 价格（如果是可购买的）
        if (cellData.price > 0) {
            const priceEl = document.createElement('div');
            priceEl.className = 'cell-price';
            priceEl.textContent = `$${cellData.price}`;
            cellEl.appendChild(priceEl);
        }

        // 房屋指示器
        const houseIndicator = document.createElement('div');
        houseIndicator.className = 'house-indicator';
        houseIndicator.id = `house-indicator-${pos}`;
        cellEl.appendChild(houseIndicator);

        // 业主指示器
        if (cellData.type === 'land' || cellData.type === 'station' ||
            cellData.type === 'utility') {
            const ownerIndicator = document.createElement('div');
            ownerIndicator.className = 'owner-indicator';
            ownerIndicator.id = `owner-${pos}`;
            cellEl.appendChild(ownerIndicator);
        }
    }

    // ==================== 更新格子业主显示 ====================
    /**
     * 更新格子的业主颜色指示器
     * @param {number} cellId - 格子ID
     */
    function updatePropertyIndicator(cellId) {
        const ownerIdx = GameState.getPropertyOwner(cellId);
        const cell = BOARD[cellId];
        if (!cell) return;

        const { row, col } = getRCFromPosition(cellId);
        const cellEl = document.getElementById(`cell-${row}-${col}`);
        if (!cellEl) return;

        // 移除旧的业主样式
        cellEl.classList.remove('owner-0', 'owner-1', 'owner-2', 'owner-3');
        cellEl.classList.remove('transport-owned-0', 'transport-owned-1',
            'transport-owned-2', 'transport-owned-3');
        cellEl.classList.remove('station-owned-0', 'station-owned-1',
            'station-owned-2', 'station-owned-3');

        // 添加新的业主样式
        if (ownerIdx !== null && ownerIdx !== undefined) {
            if (cell.type === 'station') {
                cellEl.classList.add(`station-owned-${ownerIdx}`);
            } else if (cell.type === 'utility') {
                cellEl.classList.add(`owner-${ownerIdx}`);
            } else {
                cellEl.classList.add(`owner-${ownerIdx}`);
            }
        }
    }

    // ==================== 更新所有地产指示器 ====================
    /**
     * 更新所有格子的地产指示器
     */
    function updateAllPropertyIndicators() {
        for (let pos = 0; pos < BOARD.length; pos++) {
            const cell = BOARD[pos];
            if (cell.type === 'land' || cell.type === 'station' || cell.type === 'utility') {
                updatePropertyIndicator(pos);
            }
        }
    }

    // ==================== 更新站点租金指示器 ====================
    /**
     * 更新站点的租金等级指示器
     * @param {number} cellId - 格子ID
     * @param {number} ownerIdx - 业主索引
     */
    function updateStationRentIndicator(cellId, ownerIdx) {
        if (!ownerIdx && ownerIdx !== 0) return;

        const cell = BOARD[cellId];
        if (!cell || cell.type !== 'station') return;

        const { row, col } = getRCFromPosition(cellId);
        const cellEl = document.getElementById(`cell-${row}-${col}`);
        if (!cellEl) return;

        // 统计该玩家拥有的站点数量
        let stationCount = 0;
        for (let pos = 0; pos < BOARD.length; pos++) {
            const c = BOARD[pos];
            if (c.type === 'station' && GameState.getPropertyOwner(pos) === ownerIdx) {
                stationCount++;
            }
        }

        // 更新站点的租金等级显示
        const indicator = cellEl.querySelector('.station-rent-indicator');
        if (!indicator && stationCount > 0) {
            const newIndicator = document.createElement('div');
            newIndicator.className = 'station-rent-indicator';
            newIndicator.innerHTML = [0, 1, 2, 3].map(i =>
                `<div class="station-rent-dot ${i < stationCount ? 'active' : ''}"></div>`
            ).join('');
            cellEl.appendChild(newIndicator);
        } else if (indicator) {
            indicator.innerHTML = [0, 1, 2, 3].map(i =>
                `<div class="station-rent-dot ${i < stationCount ? 'active' : ''}"></div>`
            ).join('');
        }
    }

    // ==================== 更新所有站点租金指示器 ====================
    function updateAllStationRentIndicators() {
        for (let pos = 0; pos < BOARD.length; pos++) {
            const cell = BOARD[pos];
            if (cell.type === 'station') {
                const ownerIdx = GameState.getPropertyOwner(pos);
                updateStationRentIndicator(pos, ownerIdx);
            }
        }
    }

    // ==================== 更新抵押格子视觉 ====================
    /**
     * 更新抵押格子的视觉标记
     * @param {number} cellId - 格子ID
     */
    function updateMortgagedCellVisual(cellId) {
        const cell = BOARD[cellId];
        if (!cell) return;

        const { row, col } = getRCFromPosition(cellId);
        const cellEl = document.getElementById(`cell-${row}-${col}`);
        if (!cellEl) return;

        const isMortgaged = GameState.isPropertyMortgaged(cellId);

        if (isMortgaged) {
            cellEl.classList.add('mortgaged');
            // 添加抵押标记
            let mortgageIndicator = cellEl.querySelector('.mortgage-indicator');
            if (!mortgageIndicator) {
                mortgageIndicator = document.createElement('div');
                mortgageIndicator.className = 'mortgage-indicator';
                mortgageIndicator.textContent = '🏦';
                cellEl.appendChild(mortgageIndicator);
            }
        } else {
            cellEl.classList.remove('mortgaged');
            const mortgageIndicator = cellEl.querySelector('.mortgage-indicator');
            if (mortgageIndicator) {
                mortgageIndicator.remove();
            }
        }
    }

    // ==================== 渲染房屋/酒店 ====================
    /**
     * 高亮指定格子
     * @param {number} position - 格子位置
     */
    function highlightCell(position) {
        // 清除所有格子的高亮
        document.querySelectorAll('.cell').forEach(el => {
            el.classList.remove('cell-highlight');
        });
        
        // 高亮目标格子
        const { row, col } = getRCFromPosition(position);
        const cellEl = document.getElementById(`cell-${row}-${col}`);
        if (cellEl) {
            cellEl.classList.add('cell-highlight');
        }
    }

    /**
     * 清除所有格子高亮
     */
    function clearCellHighlight() {
        document.querySelectorAll('.cell').forEach(el => {
            el.classList.remove('cell-highlight');
        });
    }

    /**
     * 渲染所有地产的房屋/酒店
     */
    function renderPropertyHouses() {
        for (let pos = 0; pos < BOARD.length; pos++) {
            const cell = BOARD[pos];
            if (cell.type !== 'land') continue;

            const houseLevel = GameState.getHouseLevel(pos);
            const indicator = document.getElementById(`house-indicator-${pos}`);
            if (!indicator) continue;

            indicator.innerHTML = '';

            if (houseLevel >= 5) {
                // 酒店
                const hotel = document.createElement('div');
                hotel.className = 'hotel';
                hotel.textContent = 'H';
                indicator.appendChild(hotel);
            } else {
                // 房屋
                for (let i = 0; i < houseLevel; i++) {
                    const house = document.createElement('div');
                    house.className = 'house';
                    indicator.appendChild(house);
                }
            }
        }
    }

    // ==================== 渲染棋子 ====================
    /**
     * 在指定位置渲染棋子
     * @param {number} position - 格子位置
     * @param {number} playerIndex - 玩家索引
     */
    function renderPiece(position, playerIndex) {
        const { row, col } = getRCFromPosition(position);
        const container = document.getElementById(`pieces-${row}-${col}`);
        if (!container) return;

        // 检查棋子是否已存在
        let piece = container.querySelector(`.piece.player-${playerIndex}`);
        if (!piece) {
            piece = createPiece(playerIndex);
            container.appendChild(piece);
        }

        // 计算偏移（多个棋子在同一位置时）
        const pieces = container.querySelectorAll('.piece');
        const offset = pieces.length * 6;
        piece.style.left = `${6 + offset}px`;
        piece.style.top = `${6 + offset}px`;
    }

    /**
     * 创建棋子DOM元素
     * @param {number} playerIndex - 玩家索引
     * @returns {HTMLElement} 棋子元素
     */
    function createPiece(playerIndex) {
        const piece = document.createElement('div');
        piece.className = `piece player-${playerIndex}`;

        const avatars = GameConfig.PLAYER.AVATARS || ['🐶', '🐱', '🐰', '🐻'];
        piece.textContent = avatars[playerIndex] || '?';

        return piece;
    }

    /**
     * 渲染所有玩家棋子
     */
    function renderAllPieces() {
        // 清除所有棋子
        document.querySelectorAll('.piece').forEach(p => p.remove());

        // 重新渲染
        const players = GameState.get('players') || [];
        players.forEach((player, index) => {
            if (player && player.position !== undefined && !player.bankrupt) {
                renderPiece(player.position, index);
            }
        });

        // 高亮当前回合的玩家棋子
        highlightCurrentPlayerPiece();
    }

    /**
     * 高亮当前回合的玩家棋子
     */
    function highlightCurrentPlayerPiece() {
        const currentPlayerIndex = GameState.get('currentPlayerIndex');
        document.querySelectorAll('.piece').forEach(p => {
            p.classList.remove('current-turn');
        });

        const currentPiece = document.querySelector(`.piece.player-${currentPlayerIndex}`);
        if (currentPiece) {
            currentPiece.classList.add('current-turn');
        }
    }

    // ==================== 动画移动 ====================
    /**
     * 动画移动玩家棋子
     * @param {string} playerId - 玩家ID
     * @param {number} from - 起始位置
     * @param {number} to - 目标位置
     * @param {Array} path - 路径数组
     */
    function animatePlayerMove(playerId, from, to, path) {
        const players = GameState.get('players') || [];
        const playerIndex = players.findIndex(p => p.id === playerId);
        if (playerIndex < 0) return;

        const piece = document.querySelector(`.piece.player-${playerIndex}`);
        if (!piece) return;

        GameState.setAnimating(true);
        piece.classList.add('moving');

        // 简化动画：直接移动到终点
        // 如果需要逐格动画，可以使用 path 数组
        if (!path || path.length === 0) {
            path = [to];
        }

        let step = 0;
        const animate = () => {
            if (step < path.length) {
                renderPiece(path[step], playerIndex);
                step++;
                setTimeout(animate, GameConfig.ANIMATION.PIECE_MOVE_DURATION);
            } else {
                piece.classList.remove('moving');
                GameState.setAnimating(false);
                highlightCurrentPlayerPiece();
            }
        };

        animate();
    }

    // ==================== 获取格子类型 ====================
    /**
     * 获取格子的类型
     * @param {Object} cell - 格子数据
     * @returns {string} 格子类型
     */
    function getCellType(cell) {
        if (cell.action) return cell.action;
        return cell.type;
    }

    // ==================== 公共接口 ====================
    return {
        initBoard,
        renderBoard,
        applyCellStyles,
        updatePropertyIndicator,
        updateAllPropertyIndicators,
        updateStationRentIndicator,
        updateAllStationRentIndicators,
        updateMortgagedCellVisual,
        renderPropertyHouses,
        renderPiece,
        renderAllPieces,
        animatePlayerMove,
        highlightCurrentPlayerPiece,
        getRCFromPosition,
        getPositionFromRC,
        getCellType,
        highlightCell,
        clearCellHighlight,
        COLOR_MAP,
        CELL_TYPE_CLASSES,
        ACTION_CLASSES
    };
})();

// 兼容ES6模块导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = BoardRenderer;
}
