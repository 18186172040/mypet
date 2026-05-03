/**
 * 游戏核心规则引擎
 * 后端权威模式：所有游戏逻辑均在服务端执行
 * 
 * 核心职责：
 * 1. 回合管理 - 轮询玩家、控制回合流程
 * 2. 骰子系统 - 生成随机数、控制移动
 * 3. 格子事件 - 处理各类格子的逻辑
 * 4. 地产系统 - 购买、租金、升级
 * 5. 破产处理 - 资产清算、债务处理
 * 6. 游戏结束 - 胜负判定、结算
 */

const { BOARD, getCell, getRandomChanceCard, getRandomDestinyCard } = require('../config/boardData');
const config = require('../config/gameConfig');
const redis = require('./redisService');
const roomService = require('./roomService');
const database = require('./database');

class GameEngine {
    constructor() {
        this.io = null; // Socket.io 实例
    }

    /**
     * 设置 Socket.io 实例
     */
    setSocketIO(io) {
        this.io = io;
    }

    /**
     * 初始化游戏
     * @param {string} roomId - 房间ID
     */
    async initGame(roomId) {
        const room = await redis.getRoom(roomId);
        if (!room) {
            throw new Error('房间不存在');
        }

        // 创建游戏状态
        const gameState = {
            roomId: roomId,
            roomCode: room.code, // 保存房间码用于历史记录
            status: 'playing', // playing, ended
            turn: 0,
            currentPlayerIndex: 0,
            diceValues: [0, 0],
            diceRolled: false,
            waitingForEndTurn: false, // 等待玩家主动结束回合
            doubleCount: 0, // 连续掷出相同点数的次数
            properties: {}, // {cellId: ownerPlayerIndex}
            propertyHouses: {}, // {cellId: houseCount} 0-5, 5=酒店
            mortgagedProperties: {}, // {cellId: true}
            pendingPropertyCellId: null, // 待购买的地产ID（刷新后恢复购买弹窗用）
            players: room.players.map((p, index) => ({
                id: p.id,
                userId: p.userId || p.id, // 保留用户ID用于关联
                name: p.name,
                avatar: p.avatar,
                avatarIndex: p.avatarIndex,
                money: config.START_MONEY,
                position: 0,
                properties: [],
                inJail: false,
                jailTurns: 0,
                bankrupt: false,
                abandoned: false,
                bankruptDebt: 0,
                consecutiveDoubles: 0,
                metadata: p.metadata // 保留元数据用于扩展
            })),
            events: [], // 游戏事件日志
            startTime: Date.now(),
            endTime: null,
            winner: null,
            auction: null // { cell, currentBid, highestBidder, bids: {}, status: 'active'|'ended', highestBid, round }
        };

        // 保存到 Redis
        await redis.saveGameState(roomId, gameState);

        // 更新房间状态
        await redis.updateRoom(roomId, { status: 'playing' });

        console.log(`[Game] 游戏初始化: ${roomId}, 玩家数: ${gameState.players.length}`);

        return gameState;
    }

    /**
     * 获取游戏状态
     */
    async getGameState(roomId) {
        return await redis.getGameState(roomId);
    }

    /**
     * 掷骰子
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     */
    async rollDice(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        
        if (!gameState || gameState.status !== 'playing') {
            return { success: false, error: 'GAME_NOT_PLAYING' };
        }

        const currentPlayer = gameState.players[gameState.currentPlayerIndex];
        
        // 验证是否是当前玩家
        if (currentPlayer.id !== playerId) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        // 检查是否已经掷过骰子
        if (gameState.diceRolled) {
            return { success: false, error: 'ALREADY_ROLLED' };
        }

        // 检查玩家是否在狱中
        if (currentPlayer.inJail) {
            return await this.handleJailRoll(roomId, gameState, currentPlayer);
        }

        // 生成随机骰子点数
        const dice1 = Math.floor(Math.random() * 6) + 1;
        const dice2 = Math.floor(Math.random() * 6) + 1;
        const total = dice1 + dice2;
        const isDouble = dice1 === dice2;

        gameState.diceValues = [dice1, dice2];
        gameState.diceRolled = true;

        // 检查是否连续三次掷出相同点数（送进监狱）
        if (isDouble) {
            currentPlayer.consecutiveDoubles++;
            if (currentPlayer.consecutiveDoubles >= 3) {
                // 送进监狱
                currentPlayer.consecutiveDoubles = 0;
                currentPlayer.inJail = true;
                currentPlayer.jailTurns = 0;
                currentPlayer.position = 10; // 监狱位置

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'dice-rolled', {
                    dice: [dice1, dice2],
                    isDouble,
                    forcedToJail: true,
                    player: this.sanitizePlayer(currentPlayer)
                });

                this.broadcastToRoom(roomId, 'player-jailed', {
                    playerId: currentPlayer.id,
                    playerName: currentPlayer.name,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });

                // 结束回合
                setTimeout(async () => {
                    await this.endTurn(roomId, false, gameState);
                }, 2000);
                return { success: true, forcedToJail: true };
            }
        } else {
            currentPlayer.consecutiveDoubles = 0;
        }

        await this.saveGameState(roomId, gameState);

        // 广播骰子结果
        this.broadcastToRoom(roomId, 'dice-rolled', {
            dice: [dice1, dice2],
            isDouble,
            total,
            playerId: currentPlayer.id
        });

        // 延迟移动（动画效果）
        setTimeout(() => this.movePlayer(roomId, total), 1000);

        return { success: true, dice: [dice1, dice2], isDouble };
    }

    /**
     * 处理狱中掷骰子
     */
    async handleJailRoll(roomId, gameState, currentPlayer) {
        const dice1 = Math.floor(Math.random() * 6) + 1;
        const dice2 = Math.floor(Math.random() * 6) + 1;
        const isDouble = dice1 === dice2;

        gameState.diceValues = [dice1, dice2];
        gameState.diceRolled = true;
        currentPlayer.jailTurns++;

        // 出狱条件：
        // 1. 掷出双数
        // 2. 入狱回合数超过 JAIL_MAX_TURNS（即度过 JAIL_MAX_TURNS 个回合后）
        // 注意：jailTurns 从 1 开始计数，所以第 3 回合结束时 jailTurns = 3
        // 第 4 次掷骰时 jailTurns = 4，此时强制出狱
        if (isDouble || currentPlayer.jailTurns > config.JAIL_MAX_TURNS) {
            // 出狱（但不立即移动，需要再次掷骰）
            currentPlayer.inJail = false;
            currentPlayer.jailTurns = 0;
            // 重置连续双数计数
            currentPlayer.consecutiveDoubles = 0;

            this.broadcastToRoom(roomId, 'dice-rolled', {
                dice: [dice1, dice2],
                isDouble,
                playerId: currentPlayer.id,
                jailReleased: true
            });

            this.broadcastToRoom(roomId, 'jail-released', {
                playerId: currentPlayer.id,
                playerName: currentPlayer.name,
                reason: isDouble ? 'double' : 'timeout',
                canRollAgain: true // 标记可以再次掷骰
            });

            await this.saveGameState(roomId, gameState);

            // 不自动移动，等待玩家再次掷骰
            // 重置状态，让玩家可以再次掷骰子
            gameState.diceRolled = false;
            gameState.waitingForDice = true;
            gameState.waitingForEndTurn = false;
            await this.saveGameState(roomId, gameState);
        } else {
            // 继续在狱中，设置为等待结束回合状态
            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'dice-rolled', {
                dice: [dice1, dice2],
                isDouble,
                playerId: currentPlayer.id,
                stillInJail: true,
                remainingTurns: config.JAIL_MAX_TURNS - currentPlayer.jailTurns
            });

            // 设置等待回合结束状态
            gameState.waitingForEndTurn = true;
            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'turn:awaiting-end', {
                playerId: currentPlayer.id,
                playerName: currentPlayer.name,
                canEndTurn: true,
                currentMoney: currentPlayer.money,
                message: '您在狱中，请选择结束回合'
            });
        }

        return { success: true };
    }

    /**
     * 移动玩家
     * @param {string} roomId - 房间ID
     * @param {number} steps - 步数
     */
    async movePlayer(roomId, steps) {
        const gameState = await this.getGameState(roomId);
        const player = gameState.players[gameState.currentPlayerIndex];

        const oldPosition = player.position;
        const newPosition = (oldPosition + steps) % config.BOARD_SIZE;

        // 检查是否经过起点
        if (newPosition < oldPosition || (oldPosition + steps) >= config.BOARD_SIZE) {
            player.money += config.PASS_MONEY;
            this.addEvent(gameState, {
                type: 'pass-start',
                playerId: player.id,
                playerName: player.name,
                message: `${player.name} 经过起点，获得 $${config.PASS_MONEY}`,
                money: config.PASS_MONEY,
                totalMoney: player.money
            });

            // 广播玩家经过起点获得奖励
            this.broadcastToRoom(roomId, 'pass-start', {
                playerId: player.id,
                playerName: player.name,
                reward: config.PASS_MONEY,
                totalMoney: player.money,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        }

        player.position = newPosition;

        await this.saveGameState(roomId, gameState);

        // 广播玩家移动
        this.broadcastToRoom(roomId, 'player-moved', {
            playerId: player.id,
            from: oldPosition,
            to: newPosition,
            steps,
            path: this.calculatePath(oldPosition, steps),
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt
            }))
        });

        // 延迟处理格子事件
        setTimeout(() => this.handleCellEvent(roomId, newPosition), 500);
    }

    /**
     * 计算移动路径（用于动画）
     */
    calculatePath(startPos, steps) {
        const path = [];
        let current = startPos;
        
        for (let i = 0; i < steps; i++) {
            current = (current + 1) % config.BOARD_SIZE;
            path.push(current);
        }
        
        return path;
    }

    /**
     * 处理格子事件
     * @param {string} roomId - 房间ID
     * @param {number} position - 格子位置
     */
    async handleCellEvent(roomId, position) {
        const gameState = await this.getGameState(roomId);
        const player = gameState.players[gameState.currentPlayerIndex];
        const cell = getCell(position);
        const isDouble = gameState.diceValues[0] === gameState.diceValues[1];

        console.log(`[Game] 玩家 ${player.name} 到达格子 ${position}: ${cell.name}`);

        // 检查是否是双数（双数可以继续掷骰，不需要点击结束回合）
        if (isDouble && !player.inJail) {
            gameState.waitingForDice = true;
            gameState.diceRolled = false;
            gameState.waitingForEndTurn = false;
            await this.saveGameState(roomId, gameState);

            // 广播额外回合状态
            this.broadcastToRoom(roomId, 'turn:extra-turn', {
                playerId: player.id,
                playerName: player.name,
                message: `🎲 ${player.name} 掷出双数，可以继续掷骰！`
            });
        } else {
            // 非双数或入狱中，需要等待玩家主动结束回合
            gameState.waitingForEndTurn = true;
            gameState.waitingForDice = false;
            await this.saveGameState(roomId, gameState);

            // 广播等待回合结束状态
            this.broadcastToRoom(roomId, 'turn:awaiting-end', {
                playerId: player.id,
                playerName: player.name,
                canEndTurn: player.money >= 0,
                currentMoney: player.money,
                message: player.money < 0
                    ? '现金为负，无法结束回合！请通过交易或抵押房产使现金变为正数。'
                    : '请选择结束回合或进行交易/抵押。'
            });
        }

        switch (cell.type) {
            case 'corner':
                await this.handleCornerEvent(roomId, gameState, player, cell);
                break;
            case 'land':
                await this.handleLandEvent(roomId, gameState, player, cell);
                break;
            case 'chance':
                await this.handleChanceEvent(roomId, gameState, player);
                break;
            case 'destiny':
                await this.handleDestinyEvent(roomId, gameState, player);
                break;
            case 'tax':
                await this.handleTaxEvent(roomId, gameState, player, cell);
                break;
            case 'utility':
                await this.handleUtilityEvent(roomId, gameState, player, cell);
                break;
            case 'transport':
                await this.handleTransportEvent(roomId, gameState, player, cell);
                break;
            case 'station':
                await this.handleStationEvent(roomId, gameState, player, cell);
                break;
            default:
                // 不自动结束回合，等待玩家主动结束
                break;
        }
    }

    /**
     * 处理角落格子
     */
    async handleCornerEvent(roomId, gameState, player, cell) {
        // 清除待处理的购买属性
        gameState.pendingPropertyCellId = null;
        
        switch (cell.action) {
            case 'start':
                this.addEvent(gameState, {
                    type: 'arrive-start',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 停留在起点`
                });
                await this.saveGameState(roomId, gameState);
                // 不自动结束回合，等待玩家主动结束
                break;

            case 'jail':
                this.addEvent(gameState, {
                    type: 'pass-jail',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 路过监狱`
                });
                await this.saveGameState(roomId, gameState);
                // 不自动结束回合，等待玩家主动结束
                break;

            case 'parking':
                this.addEvent(gameState, {
                    type: 'free-parking',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 在免费停车场休息`
                });
                await this.saveGameState(roomId, gameState);
                // 不自动结束回合，等待玩家主动结束
                break;

            case 'gotojail':
                player.position = 10;
                player.inJail = true;
                player.jailTurns = 0;

                this.addEvent(gameState, {
                    type: 'go-to-jail',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 被送进监狱！`
                });

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'player-jailed', {
                    playerId: player.id,
                    playerName: player.name,
                    forced: true,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
                // 不自动结束回合，等待玩家主动结束
                break;
        }
    }

    /**
     * 处理地产格子
     */
    async handleLandEvent(roomId, gameState, player, cell) {
        const owner = gameState.properties[cell.id];

        if (owner !== undefined && owner !== gameState.currentPlayerIndex) {
            // 已被购买且不是自己的地产
            const ownerPlayer = gameState.players[owner];

            // 检查地产是否被抵押
            if (gameState.mortgagedProperties && gameState.mortgagedProperties[cell.id]) {
                // 地产已抵押，不需要支付租金
                this.addEvent(gameState, {
                    type: 'rent-exempt',
                    playerId: player.id,
                    playerName: player.name,
                    ownerId: ownerPlayer.id,
                    ownerName: ownerPlayer.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    message: `${cell.name} 已被抵押，${player.name} 无需支付租金`
                });

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'rent-exempt', {
                    playerId: player.id,
                    ownerId: ownerPlayer.id,
                    cellId: cell.id,
                    cellName: cell.name,
                    reason: 'mortgaged',
                    message: `${cell.name} 已被抵押，无需支付租金`,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
                return;
            }

            // 地产未抵押，需要支付租金
            const rent = this.calculateRent(gameState, cell, owner);

            player.money -= rent;

            this.addEvent(gameState, {
                type: 'rent-paid',
                playerId: player.id,
                playerName: player.name,
                ownerId: ownerPlayer.id,
                ownerName: ownerPlayer.name,
                cellId: cell.id,
                cellName: cell.name,
                amount: rent,
                message: `${player.name} 向 ${ownerPlayer.name} 支付租金 $${rent}`
            });

            // 玩家资金可能为负数（允许资金为负，只能主动申请破产）
            ownerPlayer.money += rent;

            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'rent-paid', {
                playerId: player.id,
                ownerId: ownerPlayer.id,
                cellId: cell.id,
                amount: rent,
                playerMoney: player.money,
                ownerMoney: ownerPlayer.money,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        } else if (owner === undefined) {
            // 可购买，广播给前端显示购买选项
            const isDouble = gameState.diceValues[0] === gameState.diceValues[1];
            gameState.pendingPropertyCellId = cell.id;

            this.broadcastToRoom(roomId, 'property-available', {
                playerId: player.id,
                cell: cell,
                canRollAgain: isDouble
            });

            // 如果掷出双数，同时广播额外回合事件
            if (isDouble) {
                this.addEvent(gameState, {
                    type: 'extra-turn',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 掷出相同点数，可以继续！`
                });
            }

            // 无论是否双数，都需要保存 pendingPropertyCellId（用于刷新后恢复购买弹窗）
            await this.saveGameState(roomId, gameState);

            // 只有双数才广播额外回合事件
            if (isDouble) {
                this.broadcastToRoom(roomId, 'turn-extra', {
                    playerId: player.id,
                    player: this.sanitizePlayer(player),
                    waitingForPurchase: true,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
            }
            return; // 等待玩家决定
        }

        // 不自动结束回合，等待玩家主动结束
    }

    /**
     * 计算租金
     */
    calculateRent(gameState, cell, ownerIndex) {
        const owner = gameState.players[ownerIndex];

        // 获取该地产的房屋数量 (0-5, 5表示酒店)
        const houseCount = gameState.propertyHouses?.[cell.id] || 0;

        // 租金索引：0=无房子，1-4=1-4间房子，5=酒店
        const rentIndex = Math.min(houseCount, 5);
        const baseRent = cell.rent?.[rentIndex] || 0;

        return baseRent;
    }

    /**
     * 购买地产
     */
    async buyProperty(roomId, playerId, cellId) {
        const gameState = await this.getGameState(roomId);
        const player = gameState.players[gameState.currentPlayerIndex];

        // 验证是否是当前玩家
        if (player.id !== playerId) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        // 验证地产是否可购买
        if (gameState.properties[cellId] !== undefined) {
            return { success: false, error: 'PROPERTY_NOT_AVAILABLE' };
        }

        const cell = getCell(cellId);

        if (player.money < cell.price) {
            return { success: false, error: 'NOT_ENOUGH_MONEY' };
        }

        // 执行购买
        player.money -= cell.price;
        player.properties.push(cellId);
        gameState.properties[cellId] = gameState.currentPlayerIndex;
        // 清除待购买状态
        gameState.pendingPropertyCellId = null;

        this.addEvent(gameState, {
            type: 'property-bought',
            playerId: player.id,
            playerName: player.name,
            cellId: cell.id,
            cellName: cell.name,
            price: cell.price,
            message: `${player.name} 购买了 ${cell.name}，花费 $${cell.price}`
        });

        await this.saveGameState(roomId, gameState);

        // 检查是否是双数
        const isDouble = gameState.diceValues[0] === gameState.diceValues[1];

        this.broadcastToRoom(roomId, 'property-purchased', {
            playerId: player.id,
            cellId: cell.id,
            cellName: cell.name,
            price: cell.price,
            ownerId: player.id,
            ownerIndex: gameState.currentPlayerIndex,
            playerMoney: player.money,
            canRollAgain: isDouble, // 双数时可以继续掷骰
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt
            }))
        });

        // 如果是站点，广播站点拥有数量更新（影响所有站点的租金）
        if (cell.type === 'station') {
            const ownerIndex = gameState.currentPlayerIndex;
            const ownerPlayer = gameState.players[ownerIndex];
            const stationCount = Object.entries(gameState.properties)
                .filter(([id, o]) => o === ownerIndex && getCell(parseInt(id)).type === 'station')
                .length;
            const ownedStationIds = Object.entries(gameState.properties)
                .filter(([id, o]) => o === ownerIndex && getCell(parseInt(id)).type === 'station')
                .map(([id]) => parseInt(id));

            this.broadcastToRoom(roomId, 'station-ownership-updated', {
                ownerId: ownerPlayer.id,
                ownerName: ownerPlayer.name,
                ownerIndex: ownerIndex,
                stationCount: stationCount,
                ownedStationIds: ownedStationIds,
                stationRentByCount: cell.rentByCount,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        }

        // 购买后不自动结束回合，等待玩家主动结束
        // 如果是双数，玩家会在 endTurn 中处理额外回合

        return { success: true, property: cell };
    }

    /**
     * 放弃购买地产 → 触发拍卖
     * 重构版本：改进状态初始化、轮次追踪、广播数据
     */
    async skipPropertyPurchase(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        const player = gameState.players[gameState.currentPlayerIndex];

        if (player.id !== playerId) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        this.addEvent(gameState, {
            type: 'property-skipped',
            playerId: player.id,
            playerName: player.name,
            message: `${player.name} 放弃了购买`
        });

        await this.saveGameState(roomId, gameState);

        // 启动拍卖（所有未破产的玩家均可参与，包括放弃购买的玩家）
        const biddingPlayers = gameState.players.filter(p => !p.bankrupt);

        if (biddingPlayers.length === 0) {
            // 没有其他玩家可参与拍卖，设置等待结束回合状态
            gameState.pendingPropertyCellId = null;
            gameState.diceRolled = true;
            gameState.waitingForEndTurn = true;
            gameState.waitingForDice = false;
            await this.saveGameState(roomId, gameState);

            // 广播等待结束回合事件
            this.broadcastToRoom(roomId, 'turn:awaiting-end', {
                playerId: player.id,
                playerName: player.name,
                canEndTurn: true,
                currentMoney: player.money,
                message: '无人参与拍卖，请选择结束回合'
            });
            return { success: true };
        }

        if (biddingPlayers.length === 1) {
            // 只有一名玩家，自动以起始价分配给他
            const cell = getCell(gameState.pendingPropertyCellId || player.position);
            const startPrice = Math.floor(cell.price / 2);
            
            const soloWinner = biddingPlayers[0];
            if (soloWinner.money >= startPrice) {
                soloWinner.money -= startPrice;
                soloWinner.properties.push(cell.id);
                gameState.properties[cell.id] = gameState.players.indexOf(soloWinner);

                this.addEvent(gameState, {
                    type: 'auction-won',
                    playerId: soloWinner.id,
                    playerName: soloWinner.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    price: startPrice,
                    message: `${soloWinner.name} 独占拍卖以 $${startPrice} 购得 ${cell.name}`
                });

                console.log(`[Auction] 独占拍卖: ${cell.name} 被 ${soloWinner.name} 以 $${startPrice} 获得`);

                this.broadcastToRoom(roomId, 'auction-ended', {
                    success: true,
                    winner: { id: soloWinner.id, name: soloWinner.name },
                    cellId: cell.id,
                    cellName: cell.name,
                    price: startPrice,
                    properties: gameState.properties,
                    players: gameState.players.map((p) => ({
                        id: p.id, name: p.name, money: p.money,
                        position: p.position, properties: p.properties, bankrupt: p.bankrupt
                    }))
                });

                gameState.pendingPropertyCellId = null;
                gameState.diceRolled = true;
                gameState.waitingForEndTurn = true;
                gameState.waitingForDice = false;
                await this.saveGameState(roomId, gameState);

                // 广播等待结束回合事件
                this.broadcastToRoom(roomId, 'turn:awaiting-end', {
                    playerId: soloWinner.id,
                    playerName: soloWinner.name,
                    canEndTurn: true,
                    currentMoney: soloWinner.money,
                    message: '独占拍卖完成，请选择结束回合'
                });
                return { success: true };
            } else {
                // 玩家资金不足，流拍，启动正常拍卖流程
                console.log(`[Auction] 独占拍卖失败: ${soloWinner.name} 资金不足，启动正常拍卖`);
            }
        }

        const cell = getCell(gameState.pendingPropertyCellId || player.position);
        const startPrice = Math.floor(cell.price / 2); // 起始价为挂牌价一半
        const auctionTurnTime = config.AUCTION?.TURN_TIME || 15000;

        // 初始化拍卖状态
        gameState.auction = {
            cell: cell,
            cellId: cell.id,
            startPrice: startPrice,
            highestBid: startPrice,
            highestBidder: null,
            highestBidderId: null,
            bids: {}, // { playerId: bidAmount } 0 表示跳过
            participants: biddingPlayers.map(p => p.id),
            status: 'active',
            startedAt: Date.now(),
            round: 1, // 当前拍卖轮次
            currentBidderIndex: 0,
            countdownEnd: Date.now() + auctionTurnTime,
            lastBidTime: Date.now()
        };
        gameState.pendingPropertyCellId = null;

        await this.saveGameState(roomId, gameState);

        const firstBidder = biddingPlayers[0];

        // 广播拍卖开始事件
        this.broadcastToRoom(roomId, 'auction-started', {
            cell: cell,
            startPrice: startPrice,
            highestBid: startPrice,
            highestBidder: null,
            participants: biddingPlayers.map(p => ({ id: p.id, name: p.name, money: p.money, avatar: p.avatar })),
            currentBidder: firstBidder ? { id: firstBidder.id, name: firstBidder.name } : null,
            players: gameState.players.map((p) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            })),
            countdownEnd: gameState.auction.countdownEnd,
            round: 1
        });

        console.log(`[Auction] 拍卖开始: ${cell.name}, 起拍价 $${startPrice}, 参与者: ${biddingPlayers.map(p => p.name).join(', ')}`);

        // 启动倒计时定时器
        this._startAuctionCountdown(roomId);

        return { success: true, auction: gameState.auction };
    }

    /**
     * 升级房屋
     */
    async upgradeHouse(roomId, playerId, position) {
        const gameState = await this.getGameState(roomId);
        const playerIndex = gameState.players.findIndex(p => p.id === playerId);
        if (playerIndex === -1) return { success: false, error: 'PLAYER_NOT_FOUND' };

        // 检查是否是当前玩家的回合
        if (gameState.currentPlayerIndex !== playerIndex) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        const player = gameState.players[playerIndex];
        const cell = getCell(position);

        if (!cell || cell.type !== 'land') return { success: false, error: 'INVALID_CELL' };

        // 验证所有者
        if (gameState.properties[position] !== playerIndex) {
            return { success: false, error: 'NOT_OWNER' };
        }

        const currentHouses = gameState.propertyHouses[position] || 0;
        const housePrice = cell.housePrice || 50;

        // 检查资金
        if (player.money < housePrice) return { success: false, error: 'NOT_ENOUGH_MONEY' };

        // 检查是否已达最高级
        if (currentHouses >= 5) return { success: false, error: 'MAX_LEVEL' };

        // 检查同色组是否全部拥有
        const colorGroup = BOARD.filter(c => c.color === cell.color && c.type === 'land');
        const ownedInGroup = colorGroup.filter(c => gameState.properties[c.id] === playerIndex).length;
        if (ownedInGroup < colorGroup.length) return { success: false, error: 'INCOMPLETE_GROUP' };

        // 检查周围房产等级（所有同色房产等级差距不能超过1级）
        const neighborMinLevel = this.getNeighborMinHouseLevel(gameState, position, cell.color);
        if (currentHouses > neighborMinLevel) {
            return { success: false, error: 'NEIGHBOR_LEVEL_TOO_HIGH' };
        }

        // 执行升级
        player.money -= housePrice;
        gameState.propertyHouses[position] = currentHouses + 1;

        this.addEvent(gameState, {
            type: 'house-upgraded',
            playerId: player.id,
            playerName: player.name,
            cellId: position,
            cellName: cell.name,
            level: currentHouses + 1,
            message: `${player.name} 在 ${cell.name} 建造了 ${currentHouses + 1 === 5 ? '酒店' : '小屋'}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'house-updated', {
            cellId: position,
            level: currentHouses + 1,
            playerId: player.id,
            playerMoney: player.money,
            players: gameState.players.map((p, idx) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            }))
        });

        return { success: true, level: currentHouses + 1 };
    }

    /**
     * 获取相邻同色房产的最小等级（用于限制等级差距不超过1级）
     */
    getNeighborMinHouseLevel(gameState, position, color) {
        const colorGroup = BOARD.filter(c => c.color === color && c.type === 'land');
        const neighbors = colorGroup.filter(c => c.id !== position);
        let minLevel = Infinity;
        for (const neighbor of neighbors) {
            const level = gameState.propertyHouses[neighbor.id] || 0;
            if (level < minLevel) minLevel = level;
        }
        return minLevel === Infinity ? 0 : minLevel;
    }

    getNeighborMaxHouseLevel(gameState, position, color) {
        const colorGroup = BOARD.filter(c => c.color === color && c.type === 'land');
        const neighbors = colorGroup.filter(c => c.id !== position);
        let maxLevel = 0;
        for (const neighbor of neighbors) {
            const level = gameState.propertyHouses[neighbor.id] || 0;
            if (level > maxLevel) maxLevel = level;
        }
        return maxLevel;
    }

    /**
     * 出售房屋
     */
    async sellHouse(roomId, playerId, position) {
        const gameState = await this.getGameState(roomId);
        const playerIndex = gameState.players.findIndex(p => p.id === playerId);
        if (playerIndex === -1) return { success: false, error: 'PLAYER_NOT_FOUND' };

        // 检查是否是当前玩家的回合
        if (gameState.currentPlayerIndex !== playerIndex) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        const player = gameState.players[playerIndex];
        const cell = getCell(position);

        if (!cell || cell.type !== 'land') return { success: false, error: 'INVALID_CELL' };

        // 验证所有者
        if (gameState.properties[position] !== playerIndex) {
            return { success: false, error: 'NOT_OWNER' };
        }

        const currentHouses = gameState.propertyHouses[position] || 0;
        if (currentHouses <= 0) return { success: false, error: 'NO_HOUSE' };

        // 检查出售后是否会导致等级差距超过1级
        const newLevel = currentHouses - 1;
        const neighborMaxLevel = this.getNeighborMaxHouseLevel(gameState, position, cell.color);
        if (newLevel < neighborMaxLevel - 1) {
            return { success: false, error: 'WOULD_CREATE_LEVEL_GAP' };
        }

        const sellPrice = Math.floor((cell.housePrice || 50) / 2);

        // 执行出售
        gameState.propertyHouses[position] = newLevel;
        player.money += sellPrice;

        this.addEvent(gameState, {
            type: 'house-sold',
            playerId: player.id,
            playerName: player.name,
            cellId: position,
            cellName: cell.name,
            level: currentHouses - 1,
            message: `${player.name} 出售了 ${cell.name} 的房屋，获得 $${sellPrice}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'house-updated', {
            cellId: position,
            level: currentHouses - 1,
            playerId: player.id,
            playerMoney: player.money,
            players: gameState.players.map((p, idx) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            }))
        });

        return { success: true, level: currentHouses - 1 };
    }

    /**
     * 抵押房产
     */
    async mortgageProperty(roomId, playerId, position) {
        const gameState = await this.getGameState(roomId);
        const playerIndex = gameState.players.findIndex(p => p.id === playerId);
        if (playerIndex === -1) return { success: false, error: 'PLAYER_NOT_FOUND' };

        // 检查是否是当前玩家的回合
        if (gameState.currentPlayerIndex !== playerIndex) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        const player = gameState.players[playerIndex];
        const cell = getCell(position);

        if (!cell) return { success: false, error: 'INVALID_CELL' };
        // 支持所有可拥有的地产类型：土地、公共设施、站点、火车站
        const ownableTypes = ['land', 'utility', 'station', 'transport'];
        if (!ownableTypes.includes(cell.type)) return { success: false, error: 'INVALID_CELL' };

        // 验证所有者
        if (gameState.properties[position] !== playerIndex) {
            return { success: false, error: 'NOT_OWNER' };
        }

        // 只有土地类型需要检查房屋
        if (cell.type === 'land') {
            const currentHouses = gameState.propertyHouses[position] || 0;
            if (currentHouses > 0) return { success: false, error: 'HAS_HOUSES' };
        }

        // 检查是否已抵押
        if (gameState.mortgagedProperties[position]) {
            return { success: false, error: 'ALREADY_MORTGAGED' };
        }

        const mortgageValue = Math.floor((cell.price || 50) / 2);

        // 执行抵押
        gameState.mortgagedProperties[position] = true;
        player.money += mortgageValue;

        this.addEvent(gameState, {
            type: 'property-mortgaged',
            playerId: player.id,
            playerName: player.name,
            cellId: position,
            cellName: cell.name,
            message: `${player.name} 抵押了 ${cell.name}，获得 $${mortgageValue}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'property-mortgaged', {
            cellId: position,
            playerId: player.id,
            playerName: player.name,
            cellName: cell.name,
            mortgageValue: mortgageValue,
            playerMoney: player.money,
            mortgagedProperties: gameState.mortgagedProperties,
            players: gameState.players.map((p, idx) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            }))
        });

        return { success: true };
    }

    /**
     * 解除抵押
     */
    async unmortgageProperty(roomId, playerId, position) {
        const gameState = await this.getGameState(roomId);
        const playerIndex = gameState.players.findIndex(p => p.id === playerId);
        if (playerIndex === -1) return { success: false, error: 'PLAYER_NOT_FOUND' };

        // 检查是否是当前玩家的回合
        if (gameState.currentPlayerIndex !== playerIndex) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        const player = gameState.players[playerIndex];
        const cell = getCell(position);

        if (!cell) return { success: false, error: 'INVALID_CELL' };
        // 支持所有可拥有的地产类型：土地、公共设施、站点、火车站
        const ownableTypes = ['land', 'utility', 'station', 'transport'];
        if (!ownableTypes.includes(cell.type)) return { success: false, error: 'INVALID_CELL' };

        // 验证所有者
        if (gameState.properties[position] !== playerIndex) {
            return { success: false, error: 'NOT_OWNER' };
        }

        // 检查是否已抵押
        if (!gameState.mortgagedProperties[position]) {
            return { success: false, error: 'NOT_MORTGAGED' };
        }

        const mortgageValue = Math.floor((cell.price || 50) / 2);
        const unmortgageCost = Math.floor(mortgageValue * 1.1);

        // 检查资金
        if (player.money < unmortgageCost) return { success: false, error: 'NOT_ENOUGH_MONEY' };

        // 执行解除抵押
        delete gameState.mortgagedProperties[position];
        player.money -= unmortgageCost;

        this.addEvent(gameState, {
            type: 'property-unmortgaged',
            playerId: player.id,
            playerName: player.name,
            cellId: position,
            cellName: cell.name,
            message: `${player.name} 解除抵押 ${cell.name}，花费 $${unmortgageCost}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'property-unmortgaged', {
            cellId: position,
            playerId: player.id,
            playerName: player.name,
            cellName: cell.name,
            unmortgageCost: unmortgageCost,
            playerMoney: player.money,
            mortgagedProperties: gameState.mortgagedProperties,
            players: gameState.players.map((p, idx) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            }))
        });

        return { success: true };
    }

    /**
     * 玩家出价
     * 重构版本：解决竞态条件、状态同步、轮次判断问题
     */
    async placeBid(roomId, playerId, bidAmount) {
        const gameState = await this.getGameState(roomId);

        if (!gameState.auction || gameState.auction.status !== 'active') {
            return { success: false, error: 'AUCTION_NOT_ACTIVE' };
        }

        const auction = gameState.auction;
        const currentParticipantId = auction.participants[auction.currentBidderIndex];
        if (playerId !== currentParticipantId) {
            return { success: false, error: 'NOT_YOUR_BID_TURN' };
        }

        const player = gameState.players.find(p => p.id === playerId);
        if (!player) {
            return { success: false, error: 'PLAYER_NOT_FOUND' };
        }
        if (player.money < bidAmount) {
            return { success: false, error: 'NOT_ENOUGH_MONEY' };
        }

        // 验证出价：必须高于当前最高价
        if (auction.highestBidderId && bidAmount <= auction.highestBid) {
            return { success: false, error: 'BID_TOO_LOW' };
        }
        // 第一次出价必须 >= 起始价
        if (!auction.highestBidderId && bidAmount < auction.highestBid) {
            return { success: false, error: 'BID_TOO_LOW' };
        }

        // 记录出价
        auction.bids[playerId] = bidAmount;
        auction.highestBid = bidAmount;
        auction.highestBidder = { id: player.id, name: player.name, money: player.money, avatar: player.avatar };
        auction.highestBidderId = playerId;
        auction.lastBidTime = Date.now();
        auction.countdownEnd = Date.now() + (config.AUCTION?.TURN_TIME || 15000);

        // 移动到下一个玩家
        auction.currentBidderIndex = (auction.currentBidderIndex + 1) % auction.participants.length;

        // 检查是否完成了一圈（回到了第一个玩家）
        const completedRound = auction.currentBidderIndex === 0;

        // 只有完成一圈后才能决定是否结束拍卖
        if (completedRound) {
            if (!auction.highestBidderId) {
                // 没有人出价，拍卖流拍
                await this._endAuction(roomId, gameState);
                return { success: true, auctionEnded: true };
            }
            // 有人出价，检查其他玩家是否都跳过了
            const nonHighestSkipped = auction.participants.filter(pid => 
                pid !== auction.highestBidderId && auction.bids[pid] === 0
            ).length;
            
            if (nonHighestSkipped >= auction.participants.length - 1) {
                // 除了最高出价者外所有人都跳过了，拍卖结束
                await this._endAuction(roomId, gameState);
                return { success: true, auctionEnded: true };
            }
            // 还有玩家想继续竞价，进入下一轮
            auction.round++;
        }

        await this.saveGameState(roomId, gameState);

        // 广播出价事件
        this.broadcastToRoom(roomId, 'auction-bid', {
            playerId: playerId,
            playerName: player.name,
            bidAmount: bidAmount,
            highestBid: bidAmount,
            highestBidder: auction.highestBidder,
            completedRound: completedRound,
            participants: auction.participants.map(pid => {
                const pl = gameState.players.find(p => p.id === pid);
                return pl ? { id: pl.id, name: pl.name, money: pl.money, avatar: pl.avatar } : { id: pid, name: '?', money: 0 };
            }),
            players: gameState.players.map((p) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            })),
            countdownEnd: auction.countdownEnd
        });

        // 广播下一轮
        const nextParticipantId = auction.participants[auction.currentBidderIndex];
        const nextPlayer = gameState.players.find(p => p.id === nextParticipantId);

        this.broadcastToRoom(roomId, 'auction-next-turn', {
            currentBidder: nextPlayer ? { id: nextPlayer.id, name: nextPlayer.name } : null,
            highestBid: auction.highestBid,
            highestBidder: auction.highestBidder,
            participants: auction.participants.map(pid => {
                const pl = gameState.players.find(p => p.id === pid);
                return pl ? { id: pl.id, name: pl.name, money: pl.money, avatar: pl.avatar } : { id: pid, name: '?', money: 0 };
            }),
            players: gameState.players.map((p) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            })),
            countdownEnd: auction.countdownEnd
        });

        return { success: true };
    }

    /**
     * 玩家跳过（不出价）
     * 重构版本：解决状态同步和轮次判断问题
     */
    async skipBid(roomId, playerId) {
        const gameState = await this.getGameState(roomId);

        if (!gameState.auction || gameState.auction.status !== 'active') {
            return { success: false, error: 'AUCTION_NOT_ACTIVE' };
        }

        const auction = gameState.auction;
        const currentParticipantId = auction.participants[auction.currentBidderIndex];
        if (playerId !== currentParticipantId) {
            return { success: false, error: 'NOT_YOUR_BID_TURN' };
        }

        const player = gameState.players.find(p => p.id === playerId);

        // 记录跳过
        auction.bids[playerId] = 0; // 0 表示跳过

        // 移动到下一个玩家
        auction.currentBidderIndex = (auction.currentBidderIndex + 1) % auction.participants.length;

        // 检查是否完成了一圈（回到了第一个玩家）
        const completedRound = auction.currentBidderIndex === 0;

        // 只有完成一圈后才能决定是否结束拍卖
        if (completedRound) {
            if (!auction.highestBidderId) {
                // 没有人出价，拍卖流拍
                await this._endAuction(roomId, gameState);
                return { success: true, auctionEnded: true };
            }
            // 有人出价，检查其他玩家是否都跳过了
            const nonHighestSkipped = auction.participants.filter(pid => 
                pid !== auction.highestBidderId && auction.bids[pid] === 0
            ).length;
            
            if (nonHighestSkipped >= auction.participants.length - 1) {
                // 除了最高出价者外所有人都跳过了，拍卖结束
                await this._endAuction(roomId, gameState);
                return { success: true, auctionEnded: true };
            }
            // 还有玩家想继续竞价，进入下一轮
            auction.round++;
        }

        await this.saveGameState(roomId, gameState);

        // 广播跳过事件
        this.broadcastToRoom(roomId, 'auction-skip', {
            playerId: playerId,
            playerName: player?.name || '玩家',
            highestBid: auction.highestBid,
            highestBidder: auction.highestBidder,
            completedRound: completedRound,
            participants: auction.participants.map(pid => {
                const pl = gameState.players.find(p => p.id === pid);
                return pl ? { id: pl.id, name: pl.name, money: pl.money, avatar: pl.avatar } : { id: pid, name: '?', money: 0 };
            }),
            players: gameState.players.map((p) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            }))
        });

        // 广播下一轮
        const nextParticipantId = auction.participants[auction.currentBidderIndex];
        const nextPlayer = gameState.players.find(p => p.id === nextParticipantId);

        this.broadcastToRoom(roomId, 'auction-next-turn', {
            currentBidder: nextPlayer ? { id: nextPlayer.id, name: nextPlayer.name } : null,
            highestBid: auction.highestBid,
            highestBidder: auction.highestBidder,
            participants: auction.participants.map(pid => {
                const pl = gameState.players.find(p => p.id === pid);
                return pl ? { id: pl.id, name: pl.name, money: pl.money, avatar: pl.avatar } : { id: pid, name: '?', money: 0 };
            }),
            players: gameState.players.map((p) => ({
                id: p.id, name: p.name, money: p.money,
                position: p.position, properties: p.properties, bankrupt: p.bankrupt
            })),
            countdownEnd: auction.countdownEnd
        });

        return { success: true };
    }

    /**
     * 结束拍卖
     * 重构版本：修复资金处理、状态清理、竞态条件
     */
    async _endAuction(roomId, gameState) {
        const auction = gameState.auction;
        if (!auction) {
            console.log(`[Auction] 拍卖已结束或不存在: ${roomId}`);
            return;
        }

        // 标记拍卖为已结束，防止重复处理
        auction.status = 'ended';

        // 停止所有拍卖定时器
        if (this.auctionTimers && this.auctionTimers[roomId]) {
            clearTimeout(this.auctionTimers[roomId]);
            delete this.auctionTimers[roomId];
        }

        let winner = null;
        let reason = 'COMPLETED';

        if (auction.highestBidderId) {
            winner = gameState.players.find(p => p.id === auction.highestBidderId);
            const cell = auction.cell;

            if (winner && winner.money >= auction.highestBid) {
                // 扣除获胜者资金
                winner.money -= auction.highestBid;
                winner.properties.push(cell.id);
                gameState.properties[cell.id] = gameState.players.indexOf(winner);

                this.addEvent(gameState, {
                    type: 'auction-won',
                    playerId: winner.id,
                    playerName: winner.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    price: auction.highestBid,
                    message: `${winner.name} 通过拍卖以 $${auction.highestBid} 购得 ${cell.name}`
                });

                console.log(`[Auction] 拍卖结束: ${cell.name} 被 ${winner.name} 以 $${auction.highestBid} 拍得`);

                this.broadcastToRoom(roomId, 'auction-ended', {
                    success: true,
                    winner: { id: winner.id, name: winner.name, money: winner.money },
                    cellId: cell.id,
                    cellName: cell.name,
                    price: auction.highestBid,
                    properties: gameState.properties,
                    players: gameState.players.map((p) => ({
                        id: p.id, name: p.name, money: p.money,
                        position: p.position, properties: p.properties, bankrupt: p.bankrupt
                    }))
                });
            } else {
                reason = winner ? 'WINNER_NOT_ENOUGH_MONEY' : 'WINNER_NOT_FOUND';
                console.log(`[Auction] 拍卖结束: ${cell.name} 获胜者资金不足或不存在`);

                this.broadcastToRoom(roomId, 'auction-ended', {
                    success: false,
                    winner: null,
                    reason: reason,
                    cellId: cell.id,
                    cellName: cell.name,
                    properties: gameState.properties,
                    players: gameState.players.map((p) => ({
                        id: p.id, name: p.name, money: p.money,
                        position: p.position, properties: p.properties, bankrupt: p.bankrupt
                    }))
                });
            }
        } else {
            reason = 'NO_BIDS';
            console.log(`[Auction] 拍卖结束: ${auction.cell?.name || '房产'} 无人出价`);

            this.broadcastToRoom(roomId, 'auction-ended', {
                success: false,
                winner: null,
                reason: reason,
                cellId: auction.cellId,
                cellName: auction.cell?.name,
                properties: gameState.properties,
                players: gameState.players.map((p) => ({
                    id: p.id, name: p.name, money: p.money,
                    position: p.position, properties: p.properties, bankrupt: p.bankrupt
                }))
            });
        }

        // 清理拍卖状态
        gameState.auction = null;

        // 重置游戏状态
        // 拍卖视为完成格子事件，设置 diceRolled=true 表示已经处理完格子事件
        gameState.diceRolled = true;
        gameState.pendingPropertyCellId = null;

        // 设置等待结束回合状态，让玩家可以结束回合
        // 注意：这里不自动结束回合，让玩家自己点击结束回合按钮
        gameState.waitingForEndTurn = true;
        gameState.waitingForDice = false;

        await this.saveGameState(roomId, gameState);

        // 广播等待结束回合事件
        const currentPlayer = gameState.players[gameState.currentPlayerIndex];
        this.broadcastToRoom(roomId, 'turn:awaiting-end', {
            playerId: currentPlayer.id,
            playerName: currentPlayer.name,
            canEndTurn: true,
            currentMoney: currentPlayer.money,
            message: '拍卖结束，请选择结束回合'
        });
    }

    /**
     * 处理机会卡
     */
    async handleChanceEvent(roomId, gameState, player) {
        gameState.pendingPropertyCellId = null;
        
        const card = getRandomChanceCard();

        this.addEvent(gameState, {
            type: 'chance',
            playerId: player.id,
            playerName: player.name,
            card: card,
            message: `${player.name}: ${card.text}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'chance-drawn', {
            playerId: player.id,
            card: card
        });

        // 处理卡片效果
        setTimeout(async () => {
            await this.executeCardEffect(roomId, player.id, card);
        }, 1500);

        return { success: true, card };
    }

    /**
     * 处理命运卡
     */
    async handleDestinyEvent(roomId, gameState, player) {
        gameState.pendingPropertyCellId = null;
        
        const card = getRandomDestinyCard();

        this.addEvent(gameState, {
            type: 'destiny',
            playerId: player.id,
            playerName: player.name,
            card: card,
            message: `${player.name}: ${card.text}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'destiny-drawn', {
            playerId: player.id,
            card: card
        });

        // 处理卡片效果
        setTimeout(async () => {
            await this.executeCardEffect(roomId, player.id, card);
        }, 1500);

        return { success: true, card };
    }

    /**
     * 执行卡牌效果（机会/命运通用）
     */
    async executeCardEffect(roomId, playerId, card) {
        const gs = await this.getGameState(roomId);
        const player = gs.players.find(pl => pl.id === playerId);

        if (!player) return;

        // 处理金钱效果
        if (card.money) {
            player.money += card.money;
        }

        // 处理向每个玩家收取费用
        if (card.collectFromEach) {
            const amount = card.collectFromEach;
            gs.players.forEach(p => {
                if (p.id !== playerId && !p.bankrupt) {
                    p.money -= amount;
                    player.money += amount;
                }
            });
        }

        // 处理修理房屋费用
        if (card.repairHouse) {
            const houseCount = player.properties.reduce((total, propId) => {
                return total + (gs.propertyHouses[propId] || 0);
            }, 0);
            const repairCost = houseCount * card.repairHouse;
            player.money -= repairCost;
        }

        // 处理直接传送效果
        if (card.moveTo !== undefined) {
            const oldPos = player.position;
            const newPos = card.moveTo;

            // 检查是否经过起点
            if (newPos < oldPos) {
                player.money += config.PASS_MONEY;
            }

            player.position = newPos;

            await this.saveGameState(roomId, gs);

            this.broadcastToRoom(roomId, 'player-teleported', {
                playerId: player.id,
                from: oldPos,
                to: newPos,
                players: gs.players.map((pl) => ({
                    id: pl.id,
                    name: pl.name,
                    money: pl.money,
                    position: pl.position,
                    properties: pl.properties,
                    bankrupt: pl.bankrupt
                }))
            });

            setTimeout(() => this.handleCellEvent(roomId, newPos), 500);
            return;
        }

        // 处理移动到最近的特定类型格子
        if (card.moveToNearest === 'station') {
            const stations = [5, 15, 25, 35]; // 火车站位置
            let nearestStation = stations[0];
            let minDistance = 999;

            stations.forEach(station => {
                let distance = (station - player.position + config.BOARD_SIZE) % config.BOARD_SIZE;
                if (distance < minDistance) {
                    minDistance = distance;
                    nearestStation = station;
                }
            });

            const oldPos = player.position;
            const newPos = nearestStation;

            // 检查是否经过起点
            if (newPos < oldPos) {
                player.money += config.PASS_MONEY;
            }

            player.position = newPos;

            await this.saveGameState(roomId, gs);

            this.broadcastToRoom(roomId, 'player-teleported', {
                playerId: player.id,
                from: oldPos,
                to: newPos,
                players: gs.players.map((pl) => ({
                    id: pl.id,
                    name: pl.name,
                    money: pl.money,
                    position: pl.position,
                    properties: pl.properties,
                    bankrupt: pl.bankrupt
                }))
            });

            setTimeout(() => this.handleCellEvent(roomId, newPos), 500);
            return;
        }

        // 处理相对移动效果
        if (card.moveSteps) {
            const oldPos = player.position;
            const newPos = (player.position + card.moveSteps + config.BOARD_SIZE) % config.BOARD_SIZE;

            // 检查是否经过起点（只有向前移动且绕圈时才触发）
            if (card.moveSteps > 0 && newPos < oldPos) {
                player.money += config.PASS_MONEY;
            }

            player.position = newPos;

            await this.saveGameState(roomId, gs);

            this.broadcastToRoom(roomId, 'player-teleported', {
                playerId: player.id,
                from: oldPos,
                to: newPos,
                players: gs.players.map((pl) => ({
                    id: pl.id,
                    name: pl.name,
                    money: pl.money,
                    position: pl.position,
                    properties: pl.properties,
                    bankrupt: pl.bankrupt
                }))
            });

            setTimeout(() => this.handleCellEvent(roomId, newPos), 500);
            return;
        }

        // 保存状态并广播
        await this.saveGameState(roomId, gs);

        const eventName = card.type === 'chance' ? 'chance-drawn' : 'destiny-drawn';
        this.broadcastToRoom(roomId, eventName, {
            playerId: player.id,
            card: card,
            players: gs.players.map((pl) => ({
                id: pl.id,
                name: pl.name,
                money: pl.money,
                position: pl.position,
                properties: pl.properties,
                bankrupt: pl.bankrupt
            }))
        });
    }

    /**
     * 处理税收格子
     */
    async handleTaxEvent(roomId, gameState, player, cell) {
        // 清除待处理的购买属性
        gameState.pendingPropertyCellId = null;
        
        player.money -= cell.price;

        this.addEvent(gameState, {
            type: 'tax',
            playerId: player.id,
            playerName: player.name,
            cellName: cell.name,
            amount: cell.price,
            message: `${player.name} 支付 ${cell.name} $${cell.price}`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'tax-paid', {
            playerId: player.id,
            cellName: cell.name,
            amount: cell.price,
            playerMoney: player.money,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt
            }))
        });

        // 不自动结束回合，等待玩家主动结束
        // 玩家资金可能为负数（允许资金为负，只能主动申请破产）
    }

    /**
     * 处理公用事业
     */
    async handleUtilityEvent(roomId, gameState, player, cell) {
        const owner = gameState.properties[cell.id];

        if (owner !== undefined && owner !== gameState.currentPlayerIndex) {
            const ownerPlayer = gameState.players[owner];

            // 检查公共设施是否被抵押
            if (gameState.mortgagedProperties && gameState.mortgagedProperties[cell.id]) {
                // 公共设施已抵押，不需要支付租金
                this.addEvent(gameState, {
                    type: 'rent-exempt',
                    playerId: player.id,
                    playerName: player.name,
                    ownerId: ownerPlayer.id,
                    ownerName: ownerPlayer.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    message: `${cell.name} 已被抵押，${player.name} 无需支付费用`
                });

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'rent-exempt', {
                    playerId: player.id,
                    ownerId: ownerPlayer.id,
                    cellId: cell.id,
                    cellName: cell.name,
                    reason: 'mortgaged',
                    message: `${cell.name} 已被抵押，无需支付费用`,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
                return;
            }

            const dice1 = gameState.diceValues[0] || 4;
            const dice2 = gameState.diceValues[1] || 4;
            const diceTotal = dice1 + dice2;

            // 统计所有者拥有的所有公共设施数量
            const utilityCount = Object.entries(gameState.properties)
                .filter(([id, o]) => o === owner && getCell(parseInt(id)).type === 'utility')
                .length;

            // 根据拥有数量计算租金：1个=骰子×4，2个=骰子×10
            const rent = utilityCount >= 2 ? diceTotal * 10 : diceTotal * 4;

            player.money -= rent;

            this.addEvent(gameState, {
                type: 'utility-paid',
                playerId: player.id,
                playerName: player.name,
                ownerName: ownerPlayer.name,
                cellName: cell.name,
                amount: rent,
                utilityCount: utilityCount,
                message: `${player.name} 向 ${ownerPlayer.name} 支付 ${cell.name} 费用 $${rent}（骰子${diceTotal}×${utilityCount >= 2 ? '10' : '4'}）`
            });

            // 玩家资金可能为负数（允许资金为负，只能主动申请破产）
            ownerPlayer.money += rent;

            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'utility-paid', {
                playerId: player.id,
                ownerId: ownerPlayer.id,
                cellId: cell.id,
                cellName: cell.name,
                amount: rent,
                utilityCount: utilityCount,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        } else if (owner === undefined) {
            // 可购买
            const isDouble = gameState.diceValues[0] === gameState.diceValues[1];
            gameState.pendingPropertyCellId = cell.id; // 设置待购买地产ID

            this.broadcastToRoom(roomId, 'property-available', {
                playerId: player.id,
                cell: cell,
                canRollAgain: isDouble
            });

            // 如果掷出双数，同时广播额外回合事件
            if (isDouble) {
                this.addEvent(gameState, {
                    type: 'extra-turn',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 掷出相同点数，可以继续！`
                });
            }

            // 无论是否双数，都需要保存 pendingPropertyCellId（用于刷新后恢复购买弹窗）
            await this.saveGameState(roomId, gameState);

            // 只有双数才广播额外回合事件
            if (isDouble) {
                this.broadcastToRoom(roomId, 'turn-extra', {
                    playerId: player.id,
                    player: this.sanitizePlayer(player),
                    waitingForPurchase: true,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
            }
            return;
        }

        await this.saveGameState(roomId, gameState);
        // 不自动结束回合，等待玩家主动结束
    }

    /**
     * 处理交通设施
     */
    async handleTransportEvent(roomId, gameState, player, cell) {
        const owner = gameState.properties[cell.id];

        if (owner !== undefined && owner !== gameState.currentPlayerIndex) {
            const ownerPlayer = gameState.players[owner];
            
            // 检查交通设施是否被抵押
            if (gameState.mortgagedProperties && gameState.mortgagedProperties[cell.id]) {
                // 交通设施已抵押，不需要支付租金
                this.addEvent(gameState, {
                    type: 'rent-exempt',
                    playerId: player.id,
                    playerName: player.name,
                    ownerId: ownerPlayer.id,
                    ownerName: ownerPlayer.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    message: `${cell.name} 已被抵押，${player.name} 无需支付车费`
                });

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'rent-exempt', {
                    playerId: player.id,
                    ownerId: ownerPlayer.id,
                    cellId: cell.id,
                    cellName: cell.name,
                    reason: 'mortgaged',
                    message: `${cell.name} 已被抵押，无需支付车费`,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
                return;
            }

            // 统计所有者拥有的交通设施数量
            const transportCount = Object.entries(gameState.properties)
                .filter(([id, o]) => o === owner && getCell(parseInt(id)).type === 'transport')
                .length;

            const rentIndex = Math.min(transportCount - 1, 3);
            const rent = cell.rent[rentIndex];

            player.money -= rent;

            this.addEvent(gameState, {
                type: 'transport-paid',
                playerId: player.id,
                playerName: player.name,
                ownerName: ownerPlayer.name,
                cellName: cell.name,
                amount: rent,
                message: `${player.name} 向 ${ownerPlayer.name} 支付车费 $${rent}`
            });

            // 玩家资金可能为负数（允许资金为负，只能主动申请破产）
            ownerPlayer.money += rent;

            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'transport-paid', {
                playerId: player.id,
                ownerId: ownerPlayer.id,
                cellId: cell.id,
                amount: rent,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        } else if (owner === undefined) {
            // 可购买
            const isDouble = gameState.diceValues[0] === gameState.diceValues[1];
            gameState.pendingPropertyCellId = cell.id; // 设置待购买地产ID

            this.broadcastToRoom(roomId, 'property-available', {
                playerId: player.id,
                cell: cell,
                canRollAgain: isDouble
            });

            // 如果掷出双数，同时广播额外回合事件
            if (isDouble) {
                this.addEvent(gameState, {
                    type: 'extra-turn',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 掷出相同点数，可以继续！`
                });
            }

            // 无论是否双数，都需要保存 pendingPropertyCellId（用于刷新后恢复购买弹窗）
            await this.saveGameState(roomId, gameState);

            // 只有双数才广播额外回合事件
            if (isDouble) {
                this.broadcastToRoom(roomId, 'turn-extra', {
                    playerId: player.id,
                    player: this.sanitizePlayer(player),
                    waitingForPurchase: true,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
            }
            return;
        }

        await this.saveGameState(roomId, gameState);
        // 不自动结束回合，等待玩家主动结束
    }

    /**
     * 处理特殊站点（同一玩家拥有越多，租金越高）
     */
    async handleStationEvent(roomId, gameState, player, cell) {
        const owner = gameState.properties[cell.id];

        if (owner !== undefined && owner !== gameState.currentPlayerIndex) {
            const ownerPlayer = gameState.players[owner];

            // 检查站点是否被抵押
            if (gameState.mortgagedProperties && gameState.mortgagedProperties[cell.id]) {
                // 站点已抵押，不需要支付租金
                this.addEvent(gameState, {
                    type: 'rent-exempt',
                    playerId: player.id,
                    playerName: player.name,
                    ownerId: ownerPlayer.id,
                    ownerName: ownerPlayer.name,
                    cellId: cell.id,
                    cellName: cell.name,
                    message: `${cell.name} 已被抵押，${player.name} 无需支付车费`
                });

                await this.saveGameState(roomId, gameState);

                this.broadcastToRoom(roomId, 'rent-exempt', {
                    playerId: player.id,
                    ownerId: ownerPlayer.id,
                    cellId: cell.id,
                    cellName: cell.name,
                    reason: 'mortgaged',
                    message: `${cell.name} 已被抵押，无需支付车费`,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
                return;
            }

            // 统计所有者拥有的所有站点数量
            const stationCount = Object.entries(gameState.properties)
                .filter(([id, o]) => o === owner && getCell(parseInt(id)).type === 'station')
                .length;

            const rentIndex = Math.min(stationCount - 1, 3);
            const rent = cell.rentByCount[rentIndex];

            player.money -= rent;

            this.addEvent(gameState, {
                type: 'station-paid',
                playerId: player.id,
                playerName: player.name,
                ownerName: ownerPlayer.name,
                ownerId: ownerPlayer.id,
                cellName: cell.name,
                cellId: cell.id,
                amount: rent,
                stationCount: stationCount,
                message: `${player.name} 向 ${ownerPlayer.name} 支付 ${cell.name} 车费 $${rent}（${ownerPlayer.name}拥有${stationCount}个站点）`
            });

            ownerPlayer.money += rent;

            await this.saveGameState(roomId, gameState);

            this.broadcastToRoom(roomId, 'station-paid', {
                playerId: player.id,
                ownerId: ownerPlayer.id,
                cellId: cell.id,
                cellName: cell.name,
                amount: rent,
                stationCount: stationCount,
                rentIndex: rentIndex,
                players: gameState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    money: p.money,
                    position: p.position,
                    properties: p.properties,
                    bankrupt: p.bankrupt
                }))
            });
        } else if (owner === undefined) {
            // 可购买
            const isDouble = gameState.diceValues[0] === gameState.diceValues[1];
            gameState.pendingPropertyCellId = cell.id; // 设置待购买地产ID

            this.broadcastToRoom(roomId, 'property-available', {
                playerId: player.id,
                cell: cell,
                canRollAgain: isDouble
            });

            // 如果掷出双数，同时广播额外回合事件
            if (isDouble) {
                this.addEvent(gameState, {
                    type: 'extra-turn',
                    playerId: player.id,
                    playerName: player.name,
                    message: `${player.name} 掷出相同点数，可以继续！`
                });
            }

            // 无论是否双数，都需要保存 pendingPropertyCellId（用于刷新后恢复购买弹窗）
            await this.saveGameState(roomId, gameState);

            // 只有双数才广播额外回合事件
            if (isDouble) {
                this.broadcastToRoom(roomId, 'turn-extra', {
                    playerId: player.id,
                    player: this.sanitizePlayer(player),
                    waitingForPurchase: true,
                    players: gameState.players.map((p, idx) => ({
                        id: p.id,
                        name: p.name,
                        money: p.money,
                        position: p.position,
                        properties: p.properties,
                        bankrupt: p.bankrupt
                    }))
                });
            }
            return;
        }

        await this.saveGameState(roomId, gameState);
        // 不自动结束回合，等待玩家主动结束
    }

    /**
     * 处理破产
     */
    async handleBankruptcy(roomId, gameState, player, creditor, debt) {
        player.bankrupt = true;
        player.bankruptDebt = debt;
        player.money = 0;

        // 转移资产给债主
        if (creditor) {
            creditor.money += player.money;
        }

        // 清空玩家地产（返还市场或归债主）
        const lostProperties = [];
        for (const propId of player.properties) {
            lostProperties.push(propId);
            // 重置房屋状态 - 归还市场的地产需要清空房屋等级和抵押状态
            delete gameState.propertyHouses[propId];
            delete gameState.mortgagedProperties[propId];
            if (creditor) {
                creditor.properties.push(propId);
                gameState.properties[propId] = gameState.players.indexOf(creditor);
            } else {
                delete gameState.properties[propId];
            }
        }
        player.properties = [];

        this.addEvent(gameState, {
            type: 'bankruptcy',
            playerId: player.id,
            playerName: player.name,
            creditorId: creditor?.id,
            creditorName: creditor?.name,
            debt: debt,
            propertiesLost: lostProperties.length,
            message: `${player.name} 破产了！`
        });

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'player-bankrupt', {
            playerId: player.id,
            playerName: player.name,
            creditorId: creditor?.id,
            debt: debt,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt
            }))
        });

        // 检查游戏是否结束（只有一名玩家未破产才算获胜）
        const activePlayers = gameState.players.filter(p => !p.bankrupt && !p.abandoned);

        if (activePlayers.length === 1) {
            // 只有一名玩家未破产，该玩家获胜
            setTimeout(() => this.endGame(roomId, activePlayers[0]), 2000);
        } else {
            // 还有多名玩家未破产，继续游戏
            setTimeout(async () => {
                // 重新获取游戏状态，确保 diceValues 正确
                const gs = await this.getGameState(roomId);
                await this.endTurn(roomId, false, gs);
            }, 2000);
        }
    }

    /**
     * 玩家申请破产（主动投降）
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     * @param {boolean} confirm - 第一次确认
     * @param {boolean} finalConfirm - 最终确认（双重认证）
     */
    async requestBankruptcy(roomId, playerId, confirm = false, finalConfirm = false) {
        const gameState = await this.getGameState(roomId);
        
        if (!gameState || gameState.status !== 'playing') {
            return { success: false, error: 'GAME_NOT_PLAYING' };
        }

        const player = gameState.players.find(p => p.id === playerId);
        if (!player) {
            return { success: false, error: 'PLAYER_NOT_FOUND' };
        }

        if (player.bankrupt) {
            return { success: false, error: 'ALREADY_BANKRUPT' };
        }

        // 第一次确认
        if (!confirm) {
            return { 
                success: true, 
                needConfirm: true, 
                message: '确认要申请破产吗？您的所有资产将被清空！',
                playerMoney: player.money,
                playerProperties: player.properties.length
            };
        }

        // 第二次确认（双重认证）
        if (!finalConfirm) {
            // 计算玩家总资产
            const totalAssets = player.money + player.properties.reduce((sum, propId) => {
                const cell = getCell(propId);
                return sum + (cell?.price || 0);
            }, 0);

            return { 
                success: true, 
                needFinalConfirm: true, 
                message: `最终确认：您当前拥有 $${player.money} 现金和 ${player.properties.length} 处地产，总资产约 $${totalAssets}。确定要放弃所有资产并破产吗？此操作不可撤销！`,
                playerMoney: player.money,
                playerProperties: player.properties.length,
                totalAssets: totalAssets
            };
        }

        // 双重认证通过，执行破产
        // 主动破产没有债主，所有地产归还市场
        await this.handleBankruptcy(roomId, gameState, player, null, 0);

        // 广播破产申请通知
        this.broadcastToRoom(roomId, 'bankruptcy-requested', {
            playerId: player.id,
            playerName: player.name,
            message: `${player.name} 主动申请破产！`,
            timestamp: Date.now()
        });

        // 检查游戏是否结束（只有一名玩家未破产才算获胜）
        const updatedGameState = await this.getGameState(roomId);
        const nonBankruptPlayers = updatedGameState.players.filter(p => !p.bankrupt);
        
        if (nonBankruptPlayers.length === 1) {
            // 只有一名玩家未破产，该玩家获胜
            this.broadcastToRoom(roomId, 'game-ending', {
                message: '游戏即将结束...',
                reason: '只剩一名玩家',
                delay: 3000
            });
            setTimeout(() => this.endGame(roomId, nonBankruptPlayers[0]), 3000);
        } else if (nonBankruptPlayers.length === 0) {
            // 所有玩家都破产，无胜者
            this.broadcastToRoom(roomId, 'game-ending', {
                message: '游戏即将结束...',
                reason: '所有玩家破产',
                delay: 3000
            });
            setTimeout(() => this.endGame(roomId, null), 3000);
        }

        return { 
            success: true, 
            message: '破产申请已处理',
            bankrupt: true
        };
    }

    /**
     * 支付保释金出狱
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     */
    async payJailFine(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        
        if (!gameState || gameState.status !== 'playing') {
            return { success: false, error: 'GAME_NOT_PLAYING' };
        }

        const player = gameState.players.find(p => p.id === playerId);
        if (!player) {
            return { success: false, error: 'PLAYER_NOT_FOUND' };
        }

        if (!player.inJail) {
            return { success: false, error: 'NOT_IN_JAIL' };
        }

        // 检查是否有足够的钱
        if (player.money < config.JAIL_FINE) {
            return { success: false, error: 'NOT_ENOUGH_MONEY', required: config.JAIL_FINE, current: player.money };
        }

        // 扣除保释金
        player.money -= config.JAIL_FINE;
        
        // 出狱
        player.inJail = false;
        player.jailTurns = 0;

        // 添加事件
        this.addEvent(gameState, {
            type: 'jail-released',
            playerId: player.id,
            playerName: player.name,
            reason: 'paid',
            fine: config.JAIL_FINE,
            message: `${player.name} 支付 $${config.JAIL_FINE} 保释金出狱！`
        });

        await this.saveGameState(roomId, gameState);

        // 广播出狱事件
        this.broadcastToRoom(roomId, 'jail-released', {
            playerId: player.id,
            playerName: player.name,
            reason: 'paid',
            fine: config.JAIL_FINE,
            playerMoney: player.money,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt,
                inJail: p.inJail
            }))
        });

        return { 
            success: true, 
            message: `支付 $${config.JAIL_FINE} 保释金成功出狱`,
            fine: config.JAIL_FINE,
            remainingMoney: player.money
        };
    }

    /**
     * 结束回合
     * @param {boolean} skipDoubleCheck - 是否跳过双数检查（用于购买/跳过后已广播过额外回合的情况）
     * @param {boolean} skipBroadcast - 是否跳过广播事件（用于已经广播过的情况）
     */
    async endTurn(roomId, skipDoubleCheck = false, gameState = null, skipBroadcast = false) {
        // 如果没有传入游戏状态，从 Redis 获取
        if (!gameState) {
            gameState = await this.getGameState(roomId);
        }

        // 重置骰子状态和回合结束等待状态
        gameState.diceRolled = false;
        gameState.waitingForEndTurn = false;

        // 检查是否可以继续掷骰子（掷出相同点数）
        if (gameState.diceValues[0] === gameState.diceValues[1]) {
            const currentPlayer = gameState.players[gameState.currentPlayerIndex];
            if (!currentPlayer.inJail && !currentPlayer.bankrupt) {
                // 连续掷骰，保持当前玩家
                // 设置等待掷骰状态
                gameState.waitingForDice = true;

                if (!skipBroadcast) {
                    this.addEvent(gameState, {
                        type: 'extra-turn',
                        playerId: currentPlayer.id,
                        playerName: currentPlayer.name,
                        message: `${currentPlayer.name} 掷出相同点数，可以继续！`
                    });

                    this.broadcastToRoom(roomId, 'turn-extra', {
                        playerId: currentPlayer.id,
                        player: this.sanitizePlayer(currentPlayer),
                        players: gameState.players.map((p, idx) => ({
                            id: p.id,
                            name: p.name,
                            money: p.money,
                            position: p.position,
                            properties: p.properties,
                            bankrupt: p.bankrupt
                        }))
                    });
                }

                // 保存游戏状态（即使跳过广播也要保存）
                await this.saveGameState(roomId, gameState);
                return; // 等待玩家下一次掷骰
            }
        }

        // 回合数+1
        gameState.turn++;

        // 寻找下一个玩家（跳过破产和放弃的玩家）
        let nextIndex = (gameState.currentPlayerIndex + 1) % gameState.players.length;
        let attempts = 0;

        while ((gameState.players[nextIndex].bankrupt || gameState.players[nextIndex].abandoned) && attempts < gameState.players.length) {
            nextIndex = (nextIndex + 1) % gameState.players.length;
            attempts++;
        }

        // 如果所有活跃玩家只剩一个，该玩家获胜
        if (attempts >= gameState.players.length) {
            const activePlayers = gameState.players.filter(p => !p.bankrupt && !p.abandoned);
            if (activePlayers.length === 1) {
                // 只有一名玩家未破产，该玩家获胜
                await this.endGame(roomId, activePlayers[0]);
            } else {
                // 无人获胜（全部破产或全部放弃）
                await this.endGame(roomId, null);
            }
            return;
        }

        // 重置当前玩家的连续双数计数（回合结束）
        const currentPlayer = gameState.players[gameState.currentPlayerIndex];
        if (currentPlayer) {
            currentPlayer.consecutiveDoubles = 0;
        }

        gameState.currentPlayerIndex = nextIndex;
        const nextPlayer = gameState.players[nextIndex];

        // 设置新玩家的等待状态
        gameState.waitingForDice = true;
        gameState.waitingForEndTurn = false;

        await this.saveGameState(roomId, gameState);

        this.broadcastToRoom(roomId, 'turn-ended', {
            nextPlayerId: nextPlayer.id,
            nextPlayer: this.sanitizePlayer(nextPlayer),
            turn: gameState.turn,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt,
                inJail: p.inJail
            }))
        });
    }

    /**
     * 跳过当前玩家回合（超时处理）
     */
    async skipTurn(roomId, playerId) {
        const gameState = await this.getGameState(roomId);
        const currentPlayer = gameState.players[gameState.currentPlayerIndex];

        // 验证是当前玩家
        if (currentPlayer.id !== playerId) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        // 广播跳过回合
        this.broadcastToRoom(roomId, 'turn:skipped', {
            playerId: currentPlayer.id,
            playerName: currentPlayer.name
        });

        // 结束回合
        await this.endTurn(roomId);

        return { success: true };
    }

    /**
     * 玩家请求结束回合（需要检查资产状态）
     * @param {string} roomId - 房间ID
     * @param {string} playerId - 玩家ID
     */
    async requestEndTurn(roomId, playerId) {
        const gameState = await this.getGameState(roomId);

        if (!gameState || gameState.status !== 'playing') {
            return { success: false, error: 'GAME_NOT_PLAYING' };
        }

        const currentPlayer = gameState.players[gameState.currentPlayerIndex];

        // 验证是当前玩家
        if (currentPlayer.id !== playerId) {
            return { success: false, error: 'NOT_YOUR_TURN' };
        }

        // 检查玩家是否已经掷过骰子
        if (!gameState.diceRolled) {
            return { success: false, error: 'NOT_ROLLED_YET' };
        }

        // 入狱玩家在掷骰后可以直接结束回合（不需要 waitingForEndTurn）
        // 正常玩家需要等待格子事件处理后才能结束回合
        const isInJailPlayer = currentPlayer.inJail;
        if (!isInJailPlayer && !gameState.waitingForEndTurn) {
            return { success: false, error: 'NOT_IN_END_TURN_STATE' };
        }

        // 检查玩家现金是否为负数
        if (currentPlayer.money < 0) {
            return {
                success: false,
                error: 'NEGATIVE_ASSETS',
                currentMoney: currentPlayer.money,
                message: '现金为负，无法结束回合！请通过交易或抵押房产使现金变为正数。'
            };
        }

        // 重置等待状态
        gameState.waitingForEndTurn = false;
        gameState.diceRolled = false;

        // 广播回合结束事件
        this.broadcastToRoom(roomId, 'turn:ended', {
            playerId: currentPlayer.id,
            playerName: currentPlayer.name,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                name: p.name,
                money: p.money,
                position: p.position,
                properties: p.properties,
                bankrupt: p.bankrupt,
                inJail: p.inJail
            }))
        });

        // 结束回合
        await this.endTurn(roomId, false, gameState);

        return { success: true };
    }

    /**
     * 计算玩家总资产
     */
    calculateTotalAssets(gameState, player) {
        let total = player.money;

        // 计算房产价值
        const BOARD = getBoard();
        for (const propId of player.properties) {
            const cell = BOARD.find(c => c.id === propId);
            if (cell) {
                // 房产价值 = 购买价格 + 房屋价值（每间房屋半价）
                const houseCount = gameState.propertyHouses?.[propId] || 0;
                const houseValue = Math.floor((cell.housePrice || 50) / 2) * houseCount;
                total += cell.price + houseValue;
            }
        }

        return total;
    }

    /**
     * 执行交易
     * @param {string} roomId - 房间ID
     * @param {number} fromIndex - 发起方玩家索引
     * @param {number} toIndex - 接收方玩家索引
     * @param {number} fromMoney - 发起方付出的金钱
     * @param {number} toMoney - 接收方付出的金钱
     * @param {number[]} fromProperties - 发起方付出的地产ID列表
     * @param {number[]} toProperties - 接收方付出的地产ID列表
     */
    async executeTrade(roomId, fromIndex, toIndex, fromMoney, toMoney, fromProperties, toProperties) {
        const gameState = await this.getGameState(roomId);

        if (!gameState || gameState.status !== 'playing') {
            return { success: false, error: 'GAME_NOT_PLAYING' };
        }

        const fromPlayer = gameState.players[fromIndex];
        const toPlayer = gameState.players[toIndex];

        if (!fromPlayer || !toPlayer) {
            return { success: false, error: 'PLAYER_NOT_FOUND' };
        }

        if (fromPlayer.bankrupt || toPlayer.bankrupt) {
            return { success: false, error: 'PLAYER_BANKRUPT' };
        }

        // 验证金钱（只检查付出的金钱是否足够，允许资金为负数）
        if (fromMoney > 0 && fromPlayer.money < fromMoney) {
            return { success: false, error: 'INSUFFICIENT_MONEY_FROM' };
        }
        if (toMoney > 0 && toPlayer.money < toMoney) {
            return { success: false, error: 'INSUFFICIENT_MONEY_TO' };
        }

        // 验证地产归属
        for (const propId of fromProperties) {
            if (!fromPlayer.properties.includes(propId)) {
                return { success: false, error: 'PROPERTY_NOT_OWNED_FROM' };
            }
        }
        for (const propId of toProperties) {
            if (!toPlayer.properties.includes(propId)) {
                return { success: false, error: 'PROPERTY_NOT_OWNED_TO' };
            }
        }

        // 验证交易内容不为空
        if (fromMoney === 0 && toMoney === 0 && fromProperties.length === 0 && toProperties.length === 0) {
            return { success: false, error: 'EMPTY_TRADE' };
        }

        // 执行金钱交易
        fromPlayer.money -= fromMoney;
        toPlayer.money += fromMoney;
        toPlayer.money -= toMoney;
        fromPlayer.money += toMoney;

        // 执行地产交易
        fromProperties.forEach(propId => {
            fromPlayer.properties = fromPlayer.properties.filter(id => id !== propId);
            toPlayer.properties.push(propId);
            gameState.properties[propId] = toIndex;
        });

        toProperties.forEach(propId => {
            toPlayer.properties = toPlayer.properties.filter(id => id !== propId);
            fromPlayer.properties.push(propId);
            gameState.properties[propId] = fromIndex;
        });

        // 保存状态
        await this.saveGameState(roomId, gameState);

        // 广播交易完成事件，通知所有玩家更新属性显示
        this.broadcastToRoom(roomId, 'trade:completed', {
            from: fromIndex,
            to: toIndex,
            fromMoney,
            toMoney,
            fromProperties,
            toProperties,
            properties: gameState.properties,
            players: gameState.players.map((p, idx) => ({
                id: p.id,
                userId: p.userId,
                name: p.name,
                money: p.money,
                properties: p.properties,
                index: idx
            }))
        });

        console.log(`[Game] 交易执行: ${fromPlayer.name} <-> ${toPlayer.name}`);

        return { success: true };
    }

    /**
     * 结束游戏
     */
    async endGame(roomId, winner) {
        const gameState = await this.getGameState(roomId);

        if (gameState.status === 'ended') {
            console.log(`[Game] 游戏已结束，忽略重复调用: ${roomId}`);
            return;
        }

        gameState.status = 'ended';
        gameState.endTime = Date.now();
        gameState.winner = winner ? {
            id: winner.id,
            userId: winner.userId,
            name: winner.name,
            avatar: winner.avatar,
            finalMoney: winner.money,
            propertiesCount: winner.properties.length
        } : null;

        // 计算最终排名和玩家最终资产
        const rankings = gameState.players
            .map((p, idx) => {
                const totalAssets = p.money + p.properties.reduce((sum, propId) => {
                    const cell = getCell(propId);
                    return sum + (cell?.price || 0);
                }, 0);
                // 获取房产名称列表
                const propertyNames = p.properties.map(propId => {
                    const cell = getCell(propId);
                    return cell?.name || `房产${propId}`;
                });
                return {
                    id: p.id,
                    userId: p.userId,
                    name: p.name,
                    avatar: p.avatar,
                    money: p.money,
                    properties: propertyNames, // 保存房产名称数组
                    propertyIds: p.properties, // 保存房产ID数组
                    propertyCount: p.properties.length,
                    bankrupt: p.bankrupt,
                    totalAssets: totalAssets,
                    rank: 0 // 稍后计算
                };
            })
            .sort((a, b) => b.totalAssets - a.totalAssets);

        // 计算排名
        rankings.forEach((player, idx) => {
            player.rank = idx + 1;
        });

        await this.saveGameState(roomId, gameState);

        // 保存游戏历史到数据库
        try {
            const gameData = {
                id: `h_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                roomCode: gameState.roomCode || roomId,
                winnerId: winner?.userId || winner?.id || null,
                winnerName: winner?.name || null,
                totalTurns: gameState.turn,
                players: rankings.map(p => ({
                    id: p.id,
                    userId: p.userId,
                    name: p.name,
                    money: p.money,
                    properties: p.properties,
                    rank: p.rank,
                    totalAssets: p.totalAssets,
                    bankrupt: p.bankrupt
                })),
                finalAssets: rankings.reduce((acc, p) => {
                    acc[p.userId || p.id] = p.totalAssets;
                    return acc;
                }, {}),
                duration: gameState.endTime - gameState.startTime,
                createdAt: new Date()
            };
            await database.saveGameHistory(gameData);
            console.log(`[Game] 游戏历史已保存: ${gameData.id}`);
        } catch (err) {
            console.error('[Game] 保存游戏历史失败:', err);
        }

        this.broadcastToRoom(roomId, 'game-ended', {
            winner: gameState.winner,
            rankings: rankings,
            totalTurns: gameState.turn,
            duration: gameState.endTime - gameState.startTime
        });

        console.log(`[Game] 游戏结束: ${roomId}, 胜利者: ${winner?.name}`);

        // 延迟一段时间后清理房间（让玩家有时间查看结算）
        setTimeout(async () => {
            try {
                // 删除游戏状态
                await redis.deleteGameState(roomId);
                // 删除房间
                await redis.deleteRoom(roomId);
                console.log(`[Game] 房间已清理: ${roomId}`);
            } catch (error) {
                console.error(`[Game] 清理房间失败: ${roomId}`, error);
            }
        }, 30000); // 30秒后清理
    }

    /**
     * 添加游戏事件
     */
    addEvent(gameState, event) {
        gameState.events.push({
            ...event,
            timestamp: Date.now()
        });

        // 限制事件数量为500条
        if (gameState.events.length > 500) {
            gameState.events.shift();
        }
    }

    /**
     * 保存游戏状态
     */
    async saveGameState(roomId, gameState) {
        await redis.saveGameState(roomId, gameState);
    }

    /**
     * 清理玩家数据
     */
    sanitizePlayer(player) {
        return {
            id: player.id,
            userId: player.userId,
            name: player.name,
            avatar: player.avatar,
            avatarIndex: player.avatarIndex,
            money: player.money,
            position: player.position,
            properties: player.properties,
            inJail: player.inJail,
            jailTurns: player.jailTurns,
            bankrupt: player.bankrupt
        };
    }

    /**
     * 广播消息到房间
     */
    broadcastToRoom(roomId, event, data) {
        if (this.io) {
            this.io.to(roomId).emit(event, data);
        }
    }

    /**
     * 启动拍卖倒计时
     * 重构版本：改进错误处理、边界情况、倒计时精度
     */
    _startAuctionCountdown(roomId) {
        // 清除可能存在的旧定时器
        if (this.auctionTimers && this.auctionTimers[roomId]) {
            clearTimeout(this.auctionTimers[roomId]);
            delete this.auctionTimers[roomId];
        }
        
        if (!this.auctionTimers) {
            this.auctionTimers = {};
        }

        const auctionTurnTime = config.AUCTION?.TURN_TIME || 15000;

        // 每秒检查一次倒计时
        const checkCountdown = async () => {
            try {
                // 再次检查拍卖是否仍然活跃
                const gameState = await this.getGameState(roomId);
                if (!gameState || !gameState.auction || gameState.auction.status !== 'active') {
                    if (this.auctionTimers && this.auctionTimers[roomId]) {
                        delete this.auctionTimers[roomId];
                    }
                    return;
                }

                const auction = gameState.auction;
                const now = Date.now();
                const remaining = auction.countdownEnd - now;

                // 当剩余时间 <= 0 时，强制结束拍卖
                if (remaining <= 0) {
                    console.log(`[Auction] 倒计时结束: ${auction.cell?.name}`);
                    
                    // 立即刷新倒计时到0
                    this.broadcastToRoom(roomId, 'auction-countdown', {
                        remaining: 0,
                        highestBid: auction.highestBid,
                        highestBidder: auction.highestBidder
                    });

                    // 清除定时器引用
                    if (this.auctionTimers && this.auctionTimers[roomId]) {
                        delete this.auctionTimers[roomId];
                    }

                    // 结束拍卖
                    await this._endAuction(roomId, gameState);
                    return;
                }

                // 广播倒计时更新（每秒钟）
                this.broadcastToRoom(roomId, 'auction-countdown', {
                    remaining: Math.max(0, Math.ceil(remaining / 1000)),
                    highestBid: auction.highestBid,
                    highestBidder: auction.highestBidder
                });

                // 继续倒计时（使用剩余时间的一半作为下次检查间隔，但不超过1秒）
                const nextInterval = Math.min(1000, Math.max(100, remaining / 2));
                this.auctionTimers[roomId] = setTimeout(checkCountdown, nextInterval);
            } catch (error) {
                console.error(`[Auction] 倒计时错误: ${roomId}`, error);
                if (this.auctionTimers && this.auctionTimers[roomId]) {
                    delete this.auctionTimers[roomId];
                }
            }
        };

        // 启动倒计时（延迟1秒后开始检查）
        this.auctionTimers[roomId] = setTimeout(checkCountdown, 1000);
    }
}

module.exports = new GameEngine();
