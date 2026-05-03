/**
 * 自定义规则配置模块 - 宠物大富翁
 * =============================================
 * 此文件允许玩家在创建房间时自定义游戏规则
 * 房主可以调整各类游戏参数以改变游戏体验
 * =============================================
 */

/**
 * 默认规则预设
 * 包含多种预设供玩家选择
 */
const RulePresets = {
    // 标准模式 - 经典大富翁规则
    STANDARD: {
        name: '标准模式',
        description: '经典大富翁规则，适合休闲游戏',
        config: {
            START_MONEY: 1500,
            PASS_MONEY: 200,
            JAIL_FINE: 50,
            JAIL_MAX_TURNS: 3,
            MAX_DOUBLE_ROLLS: 3,
            AUTO_AUCTION: true,
            AUCTION_TURN_TIME: 20000,
            MORTGAGE_ENABLED: true,
            TRADING_ENABLED: true,
            HOUSE_BUILDING_ENABLED: true,
            TAX_MODIFIER: 1.0,
            RENT_MODIFIER: 1.0
        }
    },

    // 快速模式 - 加快游戏节奏
    FAST: {
        name: '快速模式',
        description: '降低初始资金，加快游戏节奏',
        config: {
            START_MONEY: 1000,
            PASS_MONEY: 300,
            JAIL_FINE: 30,
            JAIL_MAX_TURNS: 2,
            MAX_DOUBLE_ROLLS: 2,
            AUTO_AUCTION: true,
            AUCTION_TURN_TIME: 15000,
            MORTGAGE_ENABLED: true,
            TRADING_ENABLED: true,
            HOUSE_BUILDING_ENABLED: true,
            TAX_MODIFIER: 1.2,
            RENT_MODIFIER: 1.2
        }
    },

    // 挑战模式 - 增加难度
    CHALLENGE: {
        name: '挑战模式',
        description: '更高税收，更严格的规则',
        config: {
            START_MONEY: 1500,
            PASS_MONEY: 150,
            JAIL_FINE: 100,
            JAIL_MAX_TURNS: 5,
            MAX_DOUBLE_ROLLS: 2,
            AUTO_AUCTION: false,
            AUCTION_TURN_TIME: 30000,
            MORTGAGE_ENABLED: true,
            TRADING_ENABLED: false,
            HOUSE_BUILDING_ENABLED: true,
            TAX_MODIFIER: 1.5,
            RENT_MODIFIER: 0.8
        }
    },

    // 轻松模式 - 降低难度
    EASY: {
        name: '轻松模式',
        description: '更低税收，更宽松的规则',
        config: {
            START_MONEY: 2000,
            PASS_MONEY: 250,
            JAIL_FINE: 25,
            JAIL_MAX_TURNS: 5,
            MAX_DOUBLE_ROLLS: 4,
            AUTO_AUCTION: true,
            AUCTION_TURN_TIME: 25000,
            MORTGAGE_ENABLED: true,
            TRADING_ENABLED: true,
            HOUSE_BUILDING_ENABLED: true,
            TAX_MODIFIER: 0.5,
            RENT_MODIFIER: 1.5
        }
    },

    // 自定义模式 - 完全自定义
    CUSTOM: {
        name: '自定义模式',
        description: '完全自定义游戏规则',
        config: null // 使用用户自定义的值
    }
};

/**
 * 可自定义规则项的元数据
 * 用于UI表单生成
 */
const RuleMetadata = {
    // === 基础规则 ===
    START_MONEY: {
        name: '初始资金',
        type: 'number',
        min: 500,
        max: 5000,
        step: 100,
        default: 1500,
        category: 'basic',
        description: '游戏开始时每位玩家持有的资金'
    },
    PASS_MONEY: {
        name: '起点奖励',
        type: 'number',
        min: 0,
        max: 500,
        step: 50,
        default: 200,
        category: 'basic',
        description: '经过起点时获得的奖励'
    },
    JAIL_FINE: {
        name: '保释金',
        type: 'number',
        min: 0,
        max: 200,
        step: 10,
        default: 50,
        category: 'jail',
        description: '支付保释金出狱的金额'
    },
    JAIL_MAX_TURNS: {
        name: '最大入狱回合',
        type: 'number',
        min: 1,
        max: 10,
        step: 1,
        default: 3,
        category: 'jail',
        description: '强制支付保释金前的最大入狱回合数'
    },
    MAX_DOUBLE_ROLLS: {
        name: '连续双数上限',
        type: 'number',
        min: 1,
        max: 5,
        step: 1,
        default: 3,
        category: 'dice',
        description: '连续掷出相同点数后入狱的上限次数'
    },

    // === 拍卖规则 ===
    AUTO_AUCTION: {
        name: '自动拍卖',
        type: 'boolean',
        default: true,
        category: 'auction',
        description: '玩家放弃购买时是否自动进行拍卖'
    },
    AUCTION_TURN_TIME: {
        name: '拍卖时限',
        type: 'number',
        min: 5000,
        max: 60000,
        step: 5000,
        default: 20000,
        category: 'auction',
        format: 'time',
        description: '每位玩家出价的时限（毫秒）'
    },

    // === 功能开关 ===
    MORTGAGE_ENABLED: {
        name: '允许抵押',
        type: 'boolean',
        default: true,
        category: 'features',
        description: '是否允许玩家抵押地产'
    },
    TRADING_ENABLED: {
        name: '允许交易',
        type: 'boolean',
        default: true,
        category: 'features',
        description: '是否允许玩家之间进行交易'
    },
    HOUSE_BUILDING_ENABLED: {
        name: '允许建房',
        type: 'boolean',
        default: true,
        category: 'features',
        description: '是否允许在地产上建造房屋/酒店'
    },

    // === 数值修正 ===
    TAX_MODIFIER: {
        name: '税率倍率',
        type: 'number',
        min: 0.1,
        max: 3.0,
        step: 0.1,
        default: 1.0,
        category: 'modifier',
        description: '所有税务的倍率（1.0为原值）'
    },
    RENT_MODIFIER: {
        name: '租金倍率',
        type: 'number',
        min: 0.1,
        max: 3.0,
        step: 0.1,
        default: 1.0,
        category: 'modifier',
        description: '所有地产租金的倍率（1.0为原值）'
    }
};

/**
 * 规则分类
 */
const RuleCategories = {
    basic: {
        name: '基础规则',
        icon: '⚙️',
        order: 1
    },
    jail: {
        name: '监狱规则',
        icon: '🔒',
        order: 2
    },
    dice: {
        name: '骰子规则',
        icon: '🎲',
        order: 3
    },
    auction: {
        name: '拍卖规则',
        icon: '🏷️',
        order: 4
    },
    features: {
        name: '功能开关',
        icon: '🔧',
        order: 5
    },
    modifier: {
        name: '数值调整',
        icon: '📊',
        order: 6
    }
};

/**
 * 创建规则配置UI
 * @param {HTMLElement} container - 容器元素
 * @param {Function} onChange - 值变化时的回调
 * @returns {Object} 表单API
 */
function createRulesForm(container, onChange) {
    const values = {};
    const listeners = [];

    // 初始化默认值
    Object.keys(RuleMetadata).forEach(key => {
        values[key] = RuleMetadata[key].default;
    });

    // 按分类组织规则
    const rulesByCategory = {};
    Object.keys(RuleMetadata).forEach(key => {
        const meta = RuleMetadata[key];
        if (!rulesByCategory[meta.category]) {
            rulesByCategory[meta.category] = [];
        }
        rulesByCategory[meta.category].push({ key, ...meta });
    });

    // 渲染分类
    Object.keys(rulesByCategory).sort((a, b) => {
        return (RuleCategories[a]?.order || 0) - (RuleCategories[b]?.order || 0);
    }).forEach(category => {
        const categoryMeta = RuleCategories[category];
        const rules = rulesByCategory[category];

        const section = document.createElement('div');
        section.className = 'rules-section';

        const header = document.createElement('div');
        header.className = 'rules-section-header';
        header.innerHTML = `<span class="rules-category-icon">${categoryMeta?.icon || '📋'}</span>${categoryMeta?.name || category}`;
        section.appendChild(header);

        const content = document.createElement('div');
        content.className = 'rules-section-content';

        rules.forEach(rule => {
            const row = createRuleRow(rule, values[rule.key], (value) => {
                values[rule.key] = value;
                listeners.forEach(fn => fn(values));
                if (onChange) onChange(values);
            });
            content.appendChild(row);
        });

        section.appendChild(content);
        container.appendChild(section);
    });

    return {
        getValues: () => ({ ...values }),
        setValues: (newValues) => {
            Object.assign(values, newValues);
            // 更新UI
            Object.keys(newValues).forEach(key => {
                const input = container.querySelector(`[data-rule="${key}"]`);
                if (input) {
                    if (input.type === 'checkbox') {
                        input.checked = newValues[key];
                    } else {
                        input.value = newValues[key];
                    }
                }
            });
        },
        reset: () => {
            Object.keys(RuleMetadata).forEach(key => {
                values[key] = RuleMetadata[key].default;
            });
            listeners.forEach(fn => fn(values));
        },
        onChange: (fn) => {
            listeners.push(fn);
        },
        applyPreset: (presetKey) => {
            const preset = RulePresets[presetKey];
            if (preset && preset.config) {
                setValues(preset.config);
            }
        }
    };
}

/**
 * 创建单个规则行
 */
function createRuleRow(rule, value, onChange) {
    const row = document.createElement('div');
    row.className = 'rule-row';

    const label = document.createElement('label');
    label.className = 'rule-label';
    label.innerHTML = `<span class="rule-name">${rule.name}</span><span class="rule-desc">${rule.description}</span>`;
    row.appendChild(label);

    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'rule-input-wrapper';

    if (rule.type === 'boolean') {
        const toggle = document.createElement('label');
        toggle.className = 'toggle-switch';
        toggle.innerHTML = `
            <input type="checkbox" data-rule="${rule.key}" ${value ? 'checked' : ''}>
            <span class="toggle-slider"></span>
        `;
        const input = toggle.querySelector('input');
        input.addEventListener('change', () => onChange(input.checked));
        inputWrapper.appendChild(toggle);
    } else if (rule.type === 'number') {
        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'rule-number-input';
        input.min = rule.min;
        input.max = rule.max;
        input.step = rule.step;
        input.value = value;
        input.dataset.rule = rule.key;

        input.addEventListener('input', () => {
            let val = parseFloat(input.value);
            val = Math.max(rule.min, Math.min(rule.max, val));
            onChange(val);
        });

        // 添加滑块
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = 'rule-slider';
        slider.min = rule.min;
        slider.max = rule.max;
        slider.step = rule.step;
        slider.value = value;
        slider.dataset.rule = rule.key;

        slider.addEventListener('input', () => {
            input.value = slider.value;
            onChange(parseFloat(slider.value));
        });

        inputWrapper.appendChild(slider);
        inputWrapper.appendChild(input);
    }

    row.appendChild(inputWrapper);
    return row;
}

/**
 * 应用规则到游戏配置
 * @param {Object} customRules - 自定义规则
 * @returns {Object} 应用后的完整配置
 */
function applyCustomRules(customRules) {
    return {
        ...GameConfig,
        ...customRules
    };
}

/**
 * 验证规则配置
 * @param {Object} rules - 规则配置
 * @returns {Object} { valid: boolean, errors: string[] }
 */
function validateRules(rules) {
    const errors = [];

    // 检查必填项
    if (rules.START_MONEY < RuleMetadata.START_MONEY.min) {
        errors.push(`初始资金不能低于 ${RuleMetadata.START_MONEY.min}`);
    }
    if (rules.START_MONEY > RuleMetadata.START_MONEY.max) {
        errors.push(`初始资金不能高于 ${RuleMetadata.START_MONEY.max}`);
    }

    // 检查逻辑一致性
    if (rules.JAIL_MAX_TURNS < 1) {
        errors.push('最大入狱回合数必须至少为1');
    }

    if (rules.MAX_DOUBLE_ROLLS < 1) {
        errors.push('连续双数上限必须至少为1');
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * 序列化规则用于传输
 * @param {Object} rules - 规则配置
 * @returns {string} JSON字符串
 */
function serializeRules(rules) {
    return JSON.stringify(rules);
}

/**
 * 反序列化规则
 * @param {string} data - JSON字符串
 * @returns {Object|null} 规则配置或null
 */
function deserializeRules(data) {
    try {
        return JSON.parse(data);
    } catch (e) {
        console.error('规则解析失败:', e);
        return null;
    }
}

/**
 * 获取规则的简洁描述
 * @param {Object} rules - 规则配置
 * @returns {string} 描述文本
 */
function getRulesSummary(rules) {
    const parts = [];

    if (rules.START_MONEY !== 1500) {
        parts.push(`初始$${rules.START_MONEY}`);
    }
    if (rules.PASS_MONEY !== 200) {
        parts.push(`起点$${rules.PASS_MONEY}`);
    }
    if (rules.TAX_MODIFIER !== 1.0) {
        parts.push(`税率×${rules.TAX_MODIFIER}`);
    }
    if (rules.RENT_MODIFIER !== 1.0) {
        parts.push(`租金×${rules.RENT_MODIFIER}`);
    }
    if (!rules.HOUSE_BUILDING_ENABLED) {
        parts.push('禁止建房');
    }
    if (!rules.TRADING_ENABLED) {
        parts.push('禁止交易');
    }

    return parts.length > 0 ? parts.join(' | ') : '标准规则';
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        RulePresets,
        RuleMetadata,
        RuleCategories,
        createRulesForm,
        applyCustomRules,
        validateRules,
        serializeRules,
        deserializeRules,
        getRulesSummary
    };
}
