-- ============================================================
-- PetDigital 数据库初始化脚本
-- 数据库: mypet
-- ============================================================

-- 创建数据库（如不存在）
CREATE DATABASE IF NOT EXISTS mypet
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mypet;

-- ============================================================
-- 用户表 users
-- ============================================================
DROP TABLE IF EXISTS users;
CREATE TABLE users (
  id          VARCHAR(32)  PRIMARY KEY COMMENT '用户ID（时间戳）',
  username    VARCHAR(20)  NOT NULL UNIQUE            COMMENT '用户名',
  email       VARCHAR(100) NOT NULL UNIQUE            COMMENT '邮箱',
  password    VARCHAR(64)  NOT NULL                   COMMENT 'SHA256密码',
  phone       VARCHAR(20)  DEFAULT ''                 COMMENT '手机号',
  petname     VARCHAR(30)  DEFAULT ''                 COMMENT '宠物名',
  avatar      VARCHAR(255) DEFAULT ''                 COMMENT '头像URL',
  role        VARCHAR(20)  DEFAULT 'user'              COMMENT '角色（admin/user）',
  status      TINYINT(1)   DEFAULT 1                   COMMENT '状态（1=正常，0=封禁）',
  ai_ban_expires DATETIME DEFAULT NULL              COMMENT 'AI生成权限封禁过期时间（NULL=未封禁，永封用特殊值）',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP   COMMENT '注册时间',
  last_login  DATETIME     DEFAULT NULL                COMMENT '最后登录时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ============================================================
-- 宠物表 pets（暂不加外键，迁移完数据再加）
-- ============================================================
DROP TABLE IF EXISTS pets;
CREATE TABLE pets (
  id              VARCHAR(32)   PRIMARY KEY COMMENT '宠物ID',
  user_id         VARCHAR(32)   NOT NULL COMMENT '用户ID',
  name            VARCHAR(30)   NOT NULL       COMMENT '宠物名称',
  type            VARCHAR(20)   NOT NULL       COMMENT '宠物类型',
  breed           VARCHAR(50)   DEFAULT ''      COMMENT '品种',
  gender          VARCHAR(10)   DEFAULT 'unknown' COMMENT '性别',
  birthday        DATE          DEFAULT NULL    COMMENT '生日',
  weight          VARCHAR(10)   DEFAULT ''      COMMENT '体重',
  color           VARCHAR(30)   DEFAULT ''      COMMENT '毛色',
  vaccine         VARCHAR(20)   DEFAULT 'unknown' COMMENT '疫苗',
  neutered        VARCHAR(10)   DEFAULT 'unknown' COMMENT '绝育',
  `desc`          TEXT          COMMENT '描述',
  traits          TEXT          COMMENT '性格特征（JSON字符串）',
  avatar          VARCHAR(255)  DEFAULT ''      COMMENT '真实照片',
  digital_avatar  VARCHAR(255)  DEFAULT ''      COMMENT '数字形象（AI生成图片URL）',
  health_records TEXT          COMMENT '健康记录（JSON字符串）',
  is_primary     TINYINT(1)    DEFAULT 0        COMMENT '是否主要档案（1=主档案，0=次要档案）',
  created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_user_id (user_id),
  INDEX idx_user_primary (user_id, is_primary)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='宠物表';

-- ============================================================
-- 订单表 orders
-- ============================================================
DROP TABLE IF EXISTS orders;
CREATE TABLE orders (
  id          VARCHAR(32) PRIMARY KEY COMMENT '订单号',
  user_id     VARCHAR(32) DEFAULT NULL COMMENT '下单用户ID',
  username    VARCHAR(20) NOT NULL        COMMENT '下单用户名',
  phone       VARCHAR(20) DEFAULT ''      COMMENT '手机号',
  subtotal    DECIMAL(10,2) DEFAULT 0      COMMENT '商品小计',
  discount    DECIMAL(10,2) DEFAULT 0      COMMENT '优惠金额',
  total       DECIMAL(10,2) DEFAULT 0      COMMENT '实付金额',
  status      VARCHAR(20)  DEFAULT 'pending' COMMENT '订单状态：pending待发货/shipped已发货/completed已完成/refund退款',
  shipping_time DATETIME DEFAULT NULL     COMMENT '发货时间',
  completed_time DATETIME DEFAULT NULL    COMMENT '完成时间',
  refund_time  DATETIME DEFAULT NULL      COMMENT '退款时间',
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '下单时间',
  INDEX idx_user_id (user_id),
  INDEX idx_username (username),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='订单主表';

-- ============================================================
-- 订单明细表 order_items
-- ============================================================
DROP TABLE IF EXISTS order_items;
CREATE TABLE order_items (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  order_id    VARCHAR(32)   NOT NULL        COMMENT '所属订单号',
  name        VARCHAR(100)  NOT NULL        COMMENT '商品名称',
  price       DECIMAL(10,2) NOT NULL        COMMENT '单价',
  qty         INT           DEFAULT 1       COMMENT '数量',
  subtotal    DECIMAL(10,2) NOT NULL        COMMENT '小计金额',
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_order_id (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='订单明细表';

-- ============================================================
-- 迁移已有数据（users 先迁移）
-- ============================================================

INSERT INTO users (id, username, email, password, phone, petname, role, status, created_at, last_login) VALUES
('1775131026080', 'qiye',  '2739916763@qq.com', 'bcb15f821479b4d5772bd0ca866c00ad5f926e3580720659cc80d39c9d09802a', '18186172040', '三四五', 'admin', 1, '2026-04-02 11:57:06', '2026-04-08 06:01:23'),
('1775135022676', 'user',  '209916763@qq.com',  'bcb15f821479b4d5772bd0ca866c00ad5f926e3580720659cc80d39c9d09802a', '19182734657', '11',    'user',  1, '2026-04-02 13:03:42', NULL),
('1775197189357', 'qiye1', '1111@qq.com',       'bcb15f821479b4d5772bd0ca866c00ad5f926e3580720659cc80d39c9d09802a', '',          '1',     'user',  1, '2026-04-03 06:19:49', '2026-04-03 06:49:40');
ALTER TABLE users ADD COLUMN ai_ban_expires DATETIME DEFAULT NULL COMMENT 'AI生成权限封禁过期时间' AFTER status;

-- ============================================================
-- 大富翁游戏相关表
-- ============================================================

-- 游戏历史记录表
DROP TABLE IF EXISTS game_history;
CREATE TABLE game_history (
    id VARCHAR(36) PRIMARY KEY COMMENT '记录ID',
    room_code VARCHAR(10) NOT NULL COMMENT '房间码',
    winner_id VARCHAR(32) COMMENT '获胜者ID（关联users表）',
    winner_name VARCHAR(20) COMMENT '获胜者名称',
    total_turns INT DEFAULT 0 COMMENT '总回合数',
    players JSON NOT NULL COMMENT '玩家数据',
    final_assets JSON COMMENT '最终资产',
    duration BIGINT COMMENT '游戏时长(毫秒)',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_room_code (room_code),
    INDEX idx_winner (winner_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='游戏历史记录';

-- 玩家统计表（关联现有users表）
DROP TABLE IF EXISTS player_stats;
CREATE TABLE player_stats (
    id VARCHAR(36) PRIMARY KEY COMMENT '统计ID',
    user_id VARCHAR(32) NOT NULL COMMENT '用户ID（关联users表）',
    total_games INT DEFAULT 0 COMMENT '总游戏数',
    wins INT DEFAULT 0 COMMENT '获胜次数',
    losses INT DEFAULT 0 COMMENT '失败次数',
    total_money_earned BIGINT DEFAULT 0 COMMENT '累计获得金钱',
    properties_bought INT DEFAULT 0 COMMENT '购买地产数',
    total_rent_paid BIGINT DEFAULT 0 COMMENT '累计支付租金',
    total_rent_earned BIGINT DEFAULT 0 COMMENT '累计收取租金',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user (user_id),
    INDEX idx_wins (wins)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='玩家统计数据';

-- 大富翁房间表（持久化，用于API查询）
DROP TABLE IF EXISTS monopoly_rooms;
CREATE TABLE monopoly_rooms (
    id VARCHAR(36) PRIMARY KEY COMMENT '房间ID',
    code VARCHAR(10) NOT NULL COMMENT '房间码（4位大写字母）',
    name VARCHAR(50) DEFAULT '游戏房间' COMMENT '房间名称',
    host_id VARCHAR(32) NOT NULL COMMENT '房主ID（关联users表）',
    host_name VARCHAR(20) NOT NULL COMMENT '房主名称',
    max_players INT DEFAULT 4 COMMENT '最大玩家数',
    current_players INT DEFAULT 0 COMMENT '当前玩家数',
    status ENUM('waiting', 'playing', 'ended') DEFAULT 'waiting' COMMENT '房间状态',
    players JSON COMMENT '玩家数据（JSON数组）',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_code (code),
    INDEX idx_host (host_id),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='大富翁房间表';

-- 房间历史表
DROP TABLE IF EXISTS room_history;
CREATE TABLE room_history (
    id VARCHAR(36) PRIMARY KEY COMMENT '房间ID',
    code VARCHAR(10) NOT NULL COMMENT '房间码',
    name VARCHAR(50) COMMENT '房间名称',
    host_id VARCHAR(32) COMMENT '房主ID',
    max_players INT DEFAULT 4 COMMENT '最大玩家数',
    final_players INT DEFAULT 0 COMMENT '最终玩家数',
    status ENUM('abnormal', 'normal_end', 'player_left') DEFAULT 'normal_end' COMMENT '结束状态',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    ended_at DATETIME COMMENT '结束时间',
    INDEX idx_code (code),
    INDEX idx_host (host_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='房间历史记录';

-- ============================================================
-- 迁移 pets（user_id 只引用已存在的用户）
-- ============================================================

-- 为已有 pets 表添加 is_primary 字段（如果不存在）
ALTER TABLE pets ADD COLUMN IF NOT EXISTS is_primary TINYINT(1) DEFAULT 0 COMMENT '是否主要档案（1=主档案，0=次要档案）';
ALTER TABLE pets ADD COLUMN IF NOT EXISTS digital_avatar VARCHAR(255) DEFAULT '' COMMENT '数字形象（AI生成图片URL）';

INSERT INTO pets (id, user_id, name, type, breed, gender, birthday, weight, color, vaccine, neutered, `desc`, traits, avatar, digital_avatar, health_records, created_at, updated_at, is_primary) VALUES
('pet_1775195174938', '1775131026080', '三四五', 'cat',   '英短',    'female', '2026-04-07', '11', '11',   'completed', 'yes', '', '["独立自主"]', '', '', '[]', '2026-04-03 05:46:14', '2026-04-03 05:46:14', 1);

-- ============================================================
-- 迁移 orders（user_id 留空，订单不强制关联用户）
-- status: pending待发货/shipped已发货/completed已完成/refund退款
-- ============================================================

INSERT INTO orders (id, username, phone, subtotal, discount, total, status, created_at) VALUES
('PD1775031257520', 'text6', '19182734657', 598.00,   0.00,   598.00, 'completed', '2026-04-01 16:14:17'),
('PD1775031281294', 'text6', '19182734657', 1464.00, 146.40, 1317.60, 'completed', '2026-04-01 16:14:41'),
('PD1775039852903', 'text6', '19182734657', 287.00,  28.70,  258.30, 'shipped', '2026-04-01 18:37:32'),
('PD1775041583449', 'qiye',  '',            1385.00, 138.50, 1246.50, 'completed', '2026-04-01 19:06:23'),
('PD1775054621053', 'qiye',  '',            598.00,   0.00,   598.00, 'pending', '2026-04-01 22:43:41'),
('PD1775055874531', 'qiye',  '',            1196.00,  0.00,  1196.00, 'pending', '2026-04-01 23:04:34'),
('PD1775056144505', 'qiye',  '',            598.00,   0.00,   598.00, 'refund', '2026-04-01 23:09:04'),
('PD1775058573898', 'qiye',  '',            189.00,   0.00,   189.00, 'shipped', '2026-04-01 23:49:33'),
('PD1775127857310', 'qiye',  '',            458.00,   0.00,   458.00, 'pending', '2026-04-02 19:04:17'),
('PD1775202376280', 'qiye',  '18186172040', 688.00,   0.00,   688.00, 'completed', '2026-04-03 15:46:16');

INSERT INTO order_items (order_id, name, price, qty, subtotal) VALUES
('PD1775031257520', '霓虹骑士头盔',    598.00, 1, 598.00),
('PD1775031281294', '数字宇航员机能服', 329.00, 1, 329.00),
('PD1775031281294', '星际披风 (暗夜版)', 688.00, 1, 688.00),
('PD1775031281294', '彩虹水晶颈环',    258.00, 1, 258.00),
('PD1775031281294', '赛博朋克发光项圈', 189.00, 1, 189.00),
('PD1775039852903', '数字骨头玩具',    89.00,  1, 89.00),
('PD1775039852903', '能量球互动玩具',   198.00, 1, 198.00),
('PD1775041583449', '霓虹骑士头盔',    598.00, 2, 1196.00),
('PD1775041583449', '赛博朋克发光项圈', 189.00, 1, 189.00),
('PD1775054621053', '霓虹骑士头盔',    598.00, 1, 598.00),
('PD1775055874531', '霓虹骑士头盔',    598.00, 2, 1196.00),
('PD1775056144505', '霓虹骑士头盔',    598.00, 1, 598.00),
('PD1775058573898', '赛博朋克发光项圈', 189.00, 1, 189.00),
('PD1775127857310', 'AI联动战术背心',   458.00, 1, 458.00),
('PD1775202376280', '星际披风 (暗夜版)', 688.00, 1, 688.00);

-- ============================================================
-- 用户照片表 photos（含 pet_id 关联宠物档案）
-- ============================================================
DROP TABLE IF EXISTS photos;
CREATE TABLE photos (
  id          VARCHAR(32)   PRIMARY KEY COMMENT '照片ID',
  user_id     VARCHAR(32)   DEFAULT NULL COMMENT '上传用户ID',
  username    VARCHAR(20)   NOT NULL        COMMENT '上传用户名',
  pet_id      VARCHAR(32)   DEFAULT NULL    COMMENT '关联宠物ID',
  image_url   VARCHAR(512)  NOT NULL        COMMENT '图片地址',
  filename    VARCHAR(255)  DEFAULT ''      COMMENT '原始文件名',
  mood        VARCHAR(20)   DEFAULT ''      COMMENT '心情状态',
  tags        TEXT          COMMENT '标签（逗号分隔）',
  caption     TEXT          COMMENT 'AI标题',
  ai_analysis TEXT          COMMENT 'AI分析结果（JSON字符串）',
  created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP COMMENT '上传时间',
  INDEX idx_user_id (user_id),
  INDEX idx_username (username),
  INDEX idx_pet_id (pet_id),
  INDEX idx_image_url (image_url)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户照片表';

-- ============================================================
-- 建模档案动态记录表（记录每张照片的建模步骤）
-- ============================================================
DROP TABLE IF EXISTS modeling_records;
CREATE TABLE modeling_records (
  id           VARCHAR(32)  PRIMARY KEY COMMENT '记录ID',
  photo_id     VARCHAR(32)  DEFAULT NULL   COMMENT '关联照片ID',
  user_id      VARCHAR(32)  DEFAULT NULL   COMMENT '用户ID',
  username     VARCHAR(20)  NOT NULL       COMMENT '用户名',
  log_type     VARCHAR(20)  NOT NULL       COMMENT '日志类型（info/success/warn/error/ai/sys）',
  log_content  TEXT         NOT NULL       COMMENT '日志内容',
  created_at   DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '记录时间',
  INDEX idx_photo_id (photo_id),
  INDEX idx_username (username),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='建模档案动态记录表';

-- ============================================================
-- AI 生成图片记录表
-- ============================================================
DROP TABLE IF EXISTS ai_generated_images;
CREATE TABLE ai_generated_images (
  id              VARCHAR(32)  PRIMARY KEY COMMENT '图片ID',
  photo_id        VARCHAR(32)  DEFAULT NULL COMMENT '关联原照片ID',
  user_id         VARCHAR(32)  DEFAULT NULL COMMENT '用户ID',
  username        VARCHAR(20)  NOT NULL COMMENT '用户名',
  original_image  TEXT         COMMENT '原始图片(Base64)',
  prompt          TEXT         COMMENT '生成提示词',
  image_url       VARCHAR(512) COMMENT 'AI生成的图片URL',
  image_data      TEXT         COMMENT 'AI生成的图片数据(Base64)',
  status          TINYINT(1)  DEFAULT 0 COMMENT '状态: 0=历史记录, 1=已选中',
  is_selected     TINYINT(1)  DEFAULT 0 COMMENT '是否被用户选中: 0=否, 1=是',
  created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '生成时间',
  INDEX idx_photo_id (photo_id),
  INDEX idx_username (username),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI生成图片记录表';

-- ============================================================
-- AI 权限封禁表
-- ============================================================
DROP TABLE IF EXISTS ai_bans;
CREATE TABLE ai_bans (
  id           VARCHAR(32) PRIMARY KEY COMMENT '记录ID',
  username     VARCHAR(20) NOT NULL COMMENT '被封禁的用户名',
  banned_until DATETIME    NOT NULL COMMENT '封禁截止时间',
  reason       VARCHAR(255) DEFAULT '管理员操作' COMMENT '封禁原因',
  banned_at    DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '封禁开始时间',
  unbanned_at  DATETIME     DEFAULT NULL COMMENT '解封时间',
  INDEX idx_username (username),
  INDEX idx_banned_until (banned_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI生成权限封禁表';

-- ============================================================
-- 迁移 photos 数据
-- ============================================================

INSERT INTO photos (id, user_id, username, pet_id, image_url, filename, mood, tags, caption, ai_analysis, created_at) VALUES
('0bb5b52170da', '1775131026080', 'qiye', 'pet_1775195174938', '/images/socialUser/0bb5b52170da.jpeg', '0bb5b52170da.jpeg', '', '撒娇', '', '{"health":"85分，体态匀称，毛发光泽度良好，眼神清澈，无明显消瘦或肥胖迹象，但需结合具体品种和实际活动量进一步评估。","mood":"平静","trait":"温顺，专注，友善","suggestion":"建议保持当前均衡饮食与规律运动，定期进行驱虫和疫苗接种。多观察其日常行为变化，以早期发现潜在健康问题。","age_estimate":"成年","health_alert":"无"}', '2026-04-02 15:15:17'),
('96c9317689f0', '1775135022676', 'user', NULL, '/images/socialUser/96c9317689f0.png', '96c9317689f0.png', '', '', '', '', '2026-04-02 13:04:10');

-- ============================================================
-- 大富翁游戏 - 玩家统计数据（关联现有users表）
-- 玩家数据将在游戏过程中动态生成，无需初始测试数据
-- ============================================================

-- ============================================================
-- 商家表 merchants（商户入驻信息）
-- ============================================================
DROP TABLE IF EXISTS merchants;
CREATE TABLE merchants (
  id              VARCHAR(32)  PRIMARY KEY COMMENT '商家ID',
  username        VARCHAR(20)  NOT NULL              COMMENT '关联用户名',
  shop_name       VARCHAR(100) NOT NULL              COMMENT '店铺名称',
  shop_avatar     VARCHAR(255) DEFAULT ''            COMMENT '店铺头像',
  shop_banner     VARCHAR(255) DEFAULT ''            COMMENT '店铺横幅图',
  shop_desc       TEXT          COMMENT '店铺简介',
  level           INT          DEFAULT 1              COMMENT '店铺等级（1-5）',
  credit_score    DECIMAL(3,1) DEFAULT 5.0           COMMENT '信用评分（0-5）',
  total_sales     INT          DEFAULT 0             COMMENT '累计销量',
  contact_phone   VARCHAR(20)  DEFAULT ''            COMMENT '联系电话',
  contact_qq      VARCHAR(20)  DEFAULT ''            COMMENT '联系QQ',
  verified        TINYINT(1)   DEFAULT 0              COMMENT '是否认证（1=认证，0=未认证）',
  status          TINYINT(1)   DEFAULT 1              COMMENT '状态（1=正常，0=封禁）',
  created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '入驻时间',
  updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_username (username),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='商家表';

-- ============================================================
-- 商品表 products（含商家、详情等扩展字段）
-- ============================================================
DROP TABLE IF EXISTS products;
CREATE TABLE products (
  id              VARCHAR(32)  PRIMARY KEY COMMENT '商品ID',
  merchant_id     VARCHAR(32)  DEFAULT NULL          COMMENT '所属商家ID',
  name            VARCHAR(100) NOT NULL              COMMENT '商品名称',
  `desc`          VARCHAR(255) DEFAULT ''            COMMENT '商品简介',
  detail          TEXT          COMMENT '商品详情（富文本/HTML）',
  price           DECIMAL(10,2) NOT NULL            COMMENT '现价',
  old_price       DECIMAL(10,2) DEFAULT 0            COMMENT '原价',
  thumb           VARCHAR(255) DEFAULT ''            COMMENT '缩略图路径',
  preview         VARCHAR(255) DEFAULT ''            COMMENT '试穿预览图路径',
  detail_images   TEXT          COMMENT '详情图片路径列表（JSON数组）',
  category        VARCHAR(20)  NOT NULL              COMMENT '分类',
  slot            VARCHAR(20)  DEFAULT ''            COMMENT '装备槽位',
  tag             VARCHAR(20)  DEFAULT ''            COMMENT '标签（hot/new/空）',
  hot             INT          DEFAULT 0             COMMENT '热门指数',
  stock           INT          DEFAULT 999            COMMENT '库存',
  sales_count     INT          DEFAULT 0             COMMENT '累计销量',
  views           INT          DEFAULT 0             COMMENT '浏览量',
  release_date    DATE          DEFAULT NULL         COMMENT '发布日期',
  merchant_name   VARCHAR(100) DEFAULT '平台自营'    COMMENT '商家名称（冗余）',
  merchant_level  INT          DEFAULT 1              COMMENT '商家等级（冗余）',
  merchant_verified TINYINT(1) DEFAULT 0              COMMENT '是否认证（冗余）',
  discount_rate   DECIMAL(4,2) DEFAULT NULL           COMMENT '折扣系数（0-1，如0.8=8折）',
  discount_start  DATETIME     DEFAULT NULL           COMMENT '折扣开始时间',
  discount_end    DATETIME     DEFAULT NULL           COMMENT '折扣结束时间',
  enabled         TINYINT(1)   DEFAULT 1              COMMENT '是否上架',
  created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_category (category),
  INDEX idx_enabled (enabled),
  INDEX idx_hot (hot),
  INDEX idx_merchant_id (merchant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='商品表';

-- ============================================================
-- 迁移 merchants 数据（示例商家）
-- ============================================================
INSERT INTO merchants (id, username, shop_name, shop_avatar, shop_desc, level, credit_score, total_sales, contact_phone, verified, status) VALUES
('merch_001', 'qiye', '赛博宠物工坊', '', '专注数字宠物装备设计与研发，为您的爱宠打造独一无二的数字形象。所有商品均经过AI算法优化适配，支持全品种宠物。', 4, 4.8, 1280, '18186172040', 1, 1),
('merch_002', 'user',  '星际萌宠馆',   '', '来自未来的萌宠装备品牌，融合了航天级材料与人宠情感交互科技，让每一次换装都是一次星际穿越。', 3, 4.5,  560, '19182734657', 0, 1),
('merch_003', 'admin', '官方自营店',   '', '平台官方自营数字宠物装备店，品质保障，售后服务完善。所有商品均支持7天无理由退换。', 5, 5.0, 3200, '400-888-8888', 1, 1);


-- ============================================================
-- 社交圈功能相关表
-- ============================================================

-- 社交动态表（帖子）
DROP TABLE IF EXISTS social_posts;
CREATE TABLE social_posts (
    id              VARCHAR(32)   PRIMARY KEY COMMENT '帖子ID',
    user_id         VARCHAR(32)  NOT NULL COMMENT '发布用户ID',
    username        VARCHAR(20)  NOT NULL COMMENT '发布用户名',
    pet_id          VARCHAR(32)  DEFAULT NULL COMMENT '关联宠物ID（可选）',
    content         TEXT         NOT NULL COMMENT '帖子内容',
    images          LONGTEXT     COMMENT '图片URL JSON数组',
    layout          VARCHAR(20)  DEFAULT 'default' COMMENT '布局样式',
    text_style      JSON         COMMENT '文字样式JSON',
    likes_count     INT          DEFAULT 0 COMMENT '点赞数',
    comments_count  INT          DEFAULT 0 COMMENT '评论数',
    shares_count    INT          DEFAULT 0 COMMENT '分享数',
    collects_count INT          DEFAULT 0 COMMENT '收藏数',
    visibility      VARCHAR(20)  DEFAULT 'public' COMMENT '可见性：public/private/followers',
    location        VARCHAR(100) DEFAULT '' COMMENT '位置',
    latitude        DECIMAL(10,7) DEFAULT NULL COMMENT '纬度',
    longitude       DECIMAL(10,7) DEFAULT NULL COMMENT '经度',
    is_top          TINYINT(1)   DEFAULT 0 COMMENT '是否置顶',
    is_hot          TINYINT(1)   DEFAULT 0 COMMENT '是否热门',
    status          TINYINT(1)   DEFAULT 1 COMMENT '状态（1=正常，0=删除）',
    created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_user_id (user_id),
    INDEX idx_username (username),
    INDEX idx_pet_id (pet_id),
    INDEX idx_created_at (created_at),
    INDEX idx_status (status),
    INDEX idx_is_hot (is_hot),
    INDEX idx_visibility (visibility)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='社交动态表';

-- 帖子标签表
DROP TABLE IF EXISTS social_post_tags;
CREATE TABLE social_post_tags (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    post_id     VARCHAR(32)  NOT NULL COMMENT '帖子ID',
    tag         VARCHAR(50)  NOT NULL COMMENT '标签',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_post_id (post_id),
    INDEX idx_tag (tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='帖子标签表';

-- 帖子点赞表
DROP TABLE IF EXISTS social_likes;
CREATE TABLE social_likes (
    id          VARCHAR(32)  PRIMARY KEY COMMENT '点赞ID',
    post_id     VARCHAR(32)  NOT NULL COMMENT '帖子ID',
    user_id     VARCHAR(32)  NOT NULL COMMENT '点赞用户ID',
    username    VARCHAR(20)  NOT NULL COMMENT '点赞用户名',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '点赞时间',
    UNIQUE KEY uk_post_user (post_id, user_id),
    INDEX idx_post_id (post_id),
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='帖子点赞表';

-- 评论表
DROP TABLE IF EXISTS social_comments;
CREATE TABLE social_comments (
    id              VARCHAR(32)  PRIMARY KEY COMMENT '评论ID',
    post_id         VARCHAR(32)  NOT NULL COMMENT '帖子ID',
    parent_id       VARCHAR(32)  DEFAULT NULL COMMENT '父评论ID（回复）',
    user_id         VARCHAR(32)  NOT NULL COMMENT '评论用户ID',
    username        VARCHAR(20)  NOT NULL COMMENT '评论用户名',
    reply_to_username VARCHAR(20) DEFAULT NULL COMMENT '被回复的用户名',
    content         TEXT         NOT NULL COMMENT '评论内容',
    likes_count     INT          DEFAULT 0 COMMENT '点赞数',
    reply_count     INT          DEFAULT 0 COMMENT '回复数',
    status          TINYINT(1)   DEFAULT 1 COMMENT '状态（1=正常，0=删除）',
    created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_post_id (post_id),
    INDEX idx_parent_id (parent_id),
    INDEX idx_user_id (user_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论表';

-- 关注表
DROP TABLE IF EXISTS social_follows;
CREATE TABLE social_follows (
    id          VARCHAR(32)  PRIMARY KEY COMMENT '关注ID',
    follower_id VARCHAR(32)  NOT NULL COMMENT '关注者ID',
    follower_name VARCHAR(20) NOT NULL COMMENT '关注者用户名',
    following_id VARCHAR(32) NOT NULL COMMENT '被关注者ID',
    following_name VARCHAR(20) NOT NULL COMMENT '被关注者用户名',
    status      TINYINT(1)   DEFAULT 1 COMMENT '状态（1=有效，0=取消）',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '关注时间',
    UNIQUE KEY uk_follow (follower_id, following_id),
    INDEX idx_follower (follower_id),
    INDEX idx_following (following_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='关注表';

-- 评论点赞表
DROP TABLE IF EXISTS social_comment_likes;
CREATE TABLE social_comment_likes (
    id          VARCHAR(32)  PRIMARY KEY COMMENT '点赞ID',
    comment_id  VARCHAR(32)  NOT NULL COMMENT '评论ID',
    user_id     VARCHAR(32)  NOT NULL COMMENT '用户ID',
    username    VARCHAR(20)  NOT NULL COMMENT '用户名',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '点赞时间',
    UNIQUE KEY uk_comment_like (comment_id, user_id),
    INDEX idx_comment (comment_id),
    INDEX idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论点赞表';

-- 私信表
DROP TABLE IF EXISTS social_messages;
CREATE TABLE social_messages (
    id              VARCHAR(32)  PRIMARY KEY COMMENT '消息ID',
    conversation_id VARCHAR(50)  NOT NULL COMMENT '会话ID',
    sender_id       VARCHAR(32) NOT NULL COMMENT '发送者ID',
    sender_name     VARCHAR(20) NOT NULL COMMENT '发送者用户名',
    receiver_id     VARCHAR(32) NOT NULL COMMENT '接收者ID',
    receiver_name   VARCHAR(20) NOT NULL COMMENT '接收者用户名',
    content         TEXT         NOT NULL COMMENT '消息内容',
    type            VARCHAR(20)  DEFAULT 'text' COMMENT '消息类型：text/image/system',
    is_read         TINYINT(1)   DEFAULT 0 COMMENT '是否已读',
    created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_conversation (conversation_id),
    INDEX idx_sender (sender_id),
    INDEX idx_receiver (receiver_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='私信表';

-- 通知表
DROP TABLE IF EXISTS social_notifications;
CREATE TABLE social_notifications (
    id          VARCHAR(32)  PRIMARY KEY COMMENT '通知ID',
    user_id     VARCHAR(32)  NOT NULL COMMENT '接收用户ID',
    type        VARCHAR(30)  NOT NULL COMMENT '通知类型：like/comment/follow/system/mention',
    title       VARCHAR(100) DEFAULT '' COMMENT '通知标题',
    content     TEXT         COMMENT '通知内容',
    link        VARCHAR(255) DEFAULT '' COMMENT '跳转链接',
    from_user_id VARCHAR(32) DEFAULT NULL COMMENT '触发用户ID',
    from_username VARCHAR(20) DEFAULT '' COMMENT '触发用户名',
    post_id     VARCHAR(32)  DEFAULT NULL COMMENT '关联帖子ID',
    comment_id  VARCHAR(32)  DEFAULT NULL COMMENT '关联评论ID',
    is_read     TINYINT(1)   DEFAULT 0 COMMENT '是否已读',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_user_id (user_id),
    INDEX idx_type (type),
    INDEX idx_is_read (is_read),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通知表';

-- 话题/标签表
DROP TABLE IF EXISTS social_hashtags;
CREATE TABLE social_hashtags (
    id          INT          AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(50)  NOT NULL UNIQUE COMMENT '话题名称',
    description VARCHAR(255) DEFAULT '' COMMENT '话题描述',
    posts_count INT          DEFAULT 0 COMMENT '帖子数量',
    followers_count INT      DEFAULT 0 COMMENT '关注者数量',
    is_hot      TINYINT(1)   DEFAULT 0 COMMENT '是否热门',
    status      TINYINT(1)   DEFAULT 1 COMMENT '状态（1=正常，0=禁用）',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_name (name),
    INDEX idx_is_hot (is_hot),
    INDEX idx_posts_count (posts_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='话题标签表';

-- 帖子收藏/书签表
DROP TABLE IF EXISTS social_bookmarks;
CREATE TABLE social_bookmarks (
    id          VARCHAR(32)  PRIMARY KEY COMMENT '收藏ID',
    post_id     VARCHAR(32)  NOT NULL COMMENT '帖子ID',
    user_id     VARCHAR(32)  NOT NULL COMMENT '收藏用户ID',
    username    VARCHAR(20)  NOT NULL COMMENT '收藏用户名',
    created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP COMMENT '收藏时间',
    UNIQUE KEY uk_bookmark (post_id, user_id),
    INDEX idx_post_id (post_id),
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='帖子收藏表';

-- 用户社交设置表
DROP TABLE IF EXISTS social_user_settings;
CREATE TABLE social_user_settings (
    id              VARCHAR(32)  PRIMARY KEY COMMENT '用户ID',
    allow_comments  TINYINT(1)   DEFAULT 1 COMMENT '允许评论',
    allow_follow   TINYINT(1)   DEFAULT 1 COMMENT '允许关注',
    allow_dm       TINYINT(1)   DEFAULT 1 COMMENT '允许私信',
    post_visibility VARCHAR(20) DEFAULT 'public' COMMENT '默认发帖可见性',
    show_online    TINYINT(1)   DEFAULT 1 COMMENT '显示在线状态',
    show_location  TINYINT(1)   DEFAULT 1 COMMENT '显示位置',
    updated_at     DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_id (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户社交设置表';

-- ============================================================
-- 迁移社交话题初始数据
-- ============================================================
INSERT INTO social_hashtags (name, description, is_hot) VALUES
('萌宠日常', '分享你家宠物的可爱日常', 1),
('赛博宠物', 'AI数字宠物的精彩世界', 1),
('宠物穿搭', '宠物的时尚装扮分享', 1),
('宠物健康', '宠物健康护理知识', 1),
('宠物训练', '宠物行为训练技巧', 1),
('领养救助', '宠物领养与救助信息', 1),
('宠物摄影', '宠物摄影作品展示', 1),
('宠物美食', '自制宠物食品分享', 1);