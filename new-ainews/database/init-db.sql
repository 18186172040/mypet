-- ============================================================
-- AI News 数据库初始化脚本 (MySQL)
-- ============================================================
-- 使用方法:
--   mysql -u root -p < init-db.sql
-- 或者在 MySQL 客户端中执行:
--   source /path/to/init-db.sql
-- ============================================================

-- 创建数据库
CREATE DATABASE IF NOT EXISTS ai_news 
DEFAULT CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE ai_news;

-- ============================================================
-- 1. 用户表
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
    password VARCHAR(255) NOT NULL COMMENT '密码(bcrypt加密)',
    role ENUM('admin', 'user') DEFAULT 'user' COMMENT '角色',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- ============================================================
-- 2. 新闻表
-- ============================================================
CREATE TABLE IF NOT EXISTS news (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL COMMENT '新闻标题',
    summary TEXT NOT NULL COMMENT '新闻简介',
    category ENUM('model', 'feature', 'event') DEFAULT 'model' COMMENT '分类',
    category_name VARCHAR(50) DEFAULT '新模型发布' COMMENT '分类名称',
    source_url VARCHAR(500) DEFAULT '' COMMENT '来源链接',
    is_ai TINYINT(1) DEFAULT 0 COMMENT '是否AI生成',
    publish_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '发布时间',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_category (category),
    INDEX idx_publish_time (publish_time DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='新闻表';

-- ============================================================
-- 3. 待审核新闻表
-- ============================================================
CREATE TABLE IF NOT EXISTS pending_news (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL COMMENT '新闻标题',
    summary TEXT NOT NULL COMMENT '新闻简介',
    category ENUM('model', 'feature', 'event') DEFAULT 'model' COMMENT '分类',
    source_url VARCHAR(500) DEFAULT '' COMMENT '来源链接',
    submitter VARCHAR(50) DEFAULT 'anonymous' COMMENT '提交者用户名',
    submitter_id VARCHAR(50) DEFAULT '' COMMENT '提交者ID',
    
    -- AI 审核字段
    ai_passed TINYINT(1) DEFAULT 0 COMMENT 'AI审核是否通过',
    ai_similarity INT DEFAULT 0 COMMENT '相似度百分比',
    ai_similar_news TEXT COMMENT '相似新闻列表(JSON)',
    ai_reason TEXT COMMENT 'AI审核原因',
    ai_reviewed_at TIMESTAMP NULL COMMENT 'AI审核时间',
    
    -- 管理员审核字段
    admin_status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending' COMMENT '管理员审核状态',
    admin_reviewed_by VARCHAR(50) COMMENT '审核人',
    admin_reviewed_at TIMESTAMP NULL COMMENT '审核时间',
    admin_comment TEXT COMMENT '审核备注',
    
    -- 整体状态
    status ENUM('pending_ai', 'pending_admin', 'approved', 'rejected') DEFAULT 'pending_ai' COMMENT '整体状态',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX idx_status (status),
    INDEX idx_created_at (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='待审核新闻表';

-- ============================================================
-- 4. 聊天记录表
-- ============================================================
CREATE TABLE IF NOT EXISTS chat_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id VARCHAR(50) NOT NULL COMMENT '管理员ID',
    session_id VARCHAR(100) NOT NULL COMMENT '会话ID',
    role ENUM('user', 'assistant') NOT NULL COMMENT '角色',
    content TEXT NOT NULL COMMENT '消息内容',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    INDEX idx_admin_session (admin_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='聊天记录表';

-- ============================================================
-- 插入默认数据
-- ============================================================

-- 默认管理员账号 (密码: admin123)
-- bcrypt hash for 'admin123': $2a$10$N9qo8uLOickgx2ZMRZoMyeIjZRGdjGj/n3.eG1H3IqpH1WHxQmJCe
INSERT INTO users (username, password, role) VALUES 
('admin', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZRGdjGj/n3.eG1H3IqpH1WHxQmJCe', 'admin')
ON DUPLICATE KEY UPDATE username = username;

-- 示例新闻数据
INSERT INTO news (title, summary, category, category_name, is_ai, publish_time) VALUES
('DeepSeek-V5 正式发布，推理能力大幅提升', 'DeepSeek 团队发布最新大语言模型 DeepSeek-V5，在数学推理、代码生成等多项基准测试中表现优异，采用创新的稀疏注意力机制。', 'model', '新模型发布', 1, NOW()),
('OpenAI 推出 GPT-4 Turbo API 降价50%', 'OpenAI 宣布 GPT-4 Turbo API 价格下调50%，同时提升响应速度，为开发者提供更经济的 AI 解决方案。', 'feature', '新功能更新', 0, NOW()),
('2026 全球 AI 峰会在北京召开', '2026 全球人工智能峰会于北京召开，来自全球的 AI 专家和企业代表齐聚一堂，探讨 AI 技术发展趋势与伦理问题。', 'event', '热点事件', 0, NOW())
ON DUPLICATE KEY UPDATE title = VALUES(title);

-- ============================================================
-- 显示创建结果
-- ============================================================
SELECT '数据库初始化完成!' AS message;
SELECT COUNT(*) AS user_count FROM users;
SELECT COUNT(*) AS news_count FROM news;
