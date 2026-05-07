const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function initDatabase() {
  console.log('========================================');
  console.log('  AI News 数据库初始化脚本 (MySQL)');
  console.log('========================================\n');

  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  };

  let connection;

  try {
    console.log('[1/5] 连接 MySQL 服务器...');
    connection = await mysql.createConnection(config);
    console.log('      ✓ 连接成功\n');

    console.log('[2/5] 创建数据库...');
    await connection.query(`CREATE DATABASE IF NOT EXISTS ai_news 
      DEFAULT CHARACTER SET utf8mb4 
      COLLATE utf8mb4_unicode_ci`);
    await connection.query('USE ai_news');
    console.log('      ✓ 数据库创建成功\n');

    console.log('[3/5] 创建数据表...');
    
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') DEFAULT 'user',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_username (username)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('      - users 表创建成功');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS news (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        summary TEXT NOT NULL,
        category ENUM('model', 'feature', 'event') DEFAULT 'model',
        category_name VARCHAR(50) DEFAULT '新模型发布',
        source_url VARCHAR(500) DEFAULT '',
        is_ai TINYINT(1) DEFAULT 0,
        publish_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_category (category),
        INDEX idx_publish_time (publish_time DESC)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('      - news 表创建成功');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS pending_news (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        summary TEXT NOT NULL,
        category ENUM('model', 'feature', 'event') DEFAULT 'model',
        source_url VARCHAR(500) DEFAULT '',
        submitter VARCHAR(50) DEFAULT 'anonymous',
        submitter_id VARCHAR(50) DEFAULT '',
        ai_passed TINYINT(1) DEFAULT 0,
        ai_similarity INT DEFAULT 0,
        ai_similar_news TEXT,
        ai_reason TEXT,
        ai_reviewed_at TIMESTAMP NULL,
        admin_status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
        admin_reviewed_by VARCHAR(50),
        admin_reviewed_at TIMESTAMP NULL,
        admin_comment TEXT,
        status ENUM('pending_ai', 'pending_admin', 'approved', 'rejected') DEFAULT 'pending_ai',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_status (status),
        INDEX idx_created_at (created_at DESC)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('      - pending_news 表创建成功');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS chat_records (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        role ENUM('user', 'assistant') NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('      - chat_records 表创建成功（user_id 版）\n');

    // 迁移旧数据：把 admin_id + session_id 迁移到 user_id（兼容旧版数据）
    console.log('      - 检查并迁移旧版 chat_records 数据...');
    try {
      const [cols] = await connection.query('DESCRIBE chat_records');
      const colNames = cols.map(c => c.Field);
      if (colNames.includes('admin_id') && !colNames.includes('user_id')) {
        // 老表结构：只有 admin_id（存储用户ID但叫 admin_id），需要改列名
        // 提取历史数据中 session_id = 'public_default' 的行（访客数据）改为 user_id = 0
        await connection.query(`UPDATE chat_records SET admin_id = '0' WHERE session_id = 'public_default'`);
        await connection.query(`ALTER TABLE chat_records CHANGE COLUMN admin_id user_id VARCHAR(50) NOT NULL`);
        await connection.query(`ALTER TABLE chat_records DROP COLUMN session_id`);
        console.log('      - ✓ 旧数据迁移完成（admin_id → user_id，session_id 已移除）\n');
      } else if (!colNames.includes('user_id')) {
        console.log('      - ✗ 未找到 admin_id 列，数据结构未知，请手动检查\n');
      } else {
        console.log('      - ✓ 表结构已是最新版本\n');
      }
    } catch (migErr) {
      console.warn('      - 迁移检查时出错（可能表已更新或为空）:', migErr.message, '\n');
    }

    console.log('[4/5] 创建默认管理员账号...');
    const [users] = await connection.query('SELECT id FROM users WHERE username = ?', ['admin']);
    if (users.length === 0) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await connection.query(
        'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        ['admin', hashedPassword, 'admin']
      );
      console.log('      ✓ 默认管理员账号创建成功');
      console.log('        用户名: admin');
      console.log('        密码: admin123\n');
    } else {
      console.log('      ✓ 管理员账号已存在\n');
    }

    console.log('[5/5] 检查示例新闻数据...');
    const [newsRows] = await connection.query('SELECT COUNT(*) as count FROM news');
    if (newsRows[0].count === 0) {
      await connection.query(`
        INSERT INTO news (title, summary, category, category_name, is_ai, publish_time) VALUES
        ('DeepSeek-V5 正式发布，推理能力大幅提升', 'DeepSeek 团队发布最新大语言模型 DeepSeek-V5，在数学推理、代码生成等多项基准测试中表现优异。', 'model', '新模型发布', 1, NOW()),
        ('OpenAI 推出 GPT-4 Turbo API 降价50%', 'OpenAI 宣布 GPT-4 Turbo API 价格下调50%，同时提升响应速度。', 'feature', '新功能更新', 0, NOW()),
        ('2026 全球 AI 峰会在北京召开', '2026 全球人工智能峰会于北京召开，探讨 AI 技术发展趋势。', 'event', '热点事件', 0, NOW())
      `);
      console.log('      ✓ 示例新闻数据创建成功 (3条)\n');
    } else {
      console.log('      ✓ 新闻数据已存在 (' + newsRows[0].count + '条)\n');
    }

    console.log('========================================');
    console.log('  数据库初始化完成！');
    console.log('========================================\n');

    const [stats] = await connection.query(`
      SELECT 
        (SELECT COUNT(*) FROM users) as users,
        (SELECT COUNT(*) FROM news) as news,
        (SELECT COUNT(*) FROM pending_news) as pending_news,
        (SELECT COUNT(*) FROM chat_records) as chat_records
    `);
    
    console.log('数据库统计:');
    console.log('  - 用户数量:', stats[0].users);
    console.log('  - 新闻数量:', stats[0].news);
    console.log('  - 待审核数量:', stats[0].pending_news);
    console.log('  - 聊天记录:', stats[0].chat_records);

    await connection.end();
    process.exit(0);
  } catch (error) {
    console.error('\n✗ 初始化失败:', error.message);
    console.error('\n请确保:');
    console.error('  1. MySQL 已安装并运行');
    console.error('  2. .env 文件中数据库配置正确');
    console.error('  3. 数据库用户有创建数据库的权限');
    if (connection) await connection.end();
    process.exit(1);
  }
}

initDatabase();
