# AI News 数据库操作教程 (MySQL)

## 目录

1. [环境准备](#环境准备)
2. [安装 MySQL](#安装-mysql)
3. [配置连接](#配置连接)
4. [初始化数据库](#初始化数据库)
5. [常用操作命令](#常用操作命令)
6. [数据备份与恢复](#数据备份与恢复)
7. [常见问题](#常见问题)

---

## 环境准备

### 系统要求

- Node.js >= 14.0.0
- MySQL >= 8.0
- npm >= 6.0.0

### 安装依赖

```bash
cd e:\pets-demo\new-ainews
npm install
```

---

## 安装 MySQL

### Windows 安装

1. **下载 MySQL**

   访问官网下载页面：https://dev.mysql.com/downloads/mysql/
   
   选择 Windows 版本，下载 MSI 安装包

2. **安装 MySQL**

   双击 .msi 文件，按照向导完成安装
   
   - 选择 "Developer Default" 或 "Server only"
   - 设置 root 密码（请记住此密码）
   - 默认端口：3306

3. **配置环境变量**

   将 MySQL 的 bin 目录添加到系统环境变量 PATH：
   ```
   C:\Program Files\MySQL\MySQL Server 8.0\bin
   ```

4. **启动 MySQL 服务**

   ```powershell
   # 方式一：使用 net 命令
   net start mysql
   
   # 方式二：使用服务管理器
   # 打开 "服务" 应用，找到 MySQL，点击启动
   ```

5. **验证安装**

   ```powershell
   mysql --version
   ```

### macOS 安装

```bash
# 使用 Homebrew 安装
brew install mysql

# 启动服务
brew services start mysql

# 安全配置
mysql_secure_installation
```

### Linux (Ubuntu) 安装

```bash
# 更新包列表
sudo apt update

# 安装 MySQL
sudo apt install mysql-server

# 安全配置
sudo mysql_secure_installation

# 启动服务
sudo systemctl start mysql
sudo systemctl enable mysql
```

---

## 配置连接

### 1. 修改 .env 文件

在项目根目录创建或修改 `.env` 文件：

```env
# 服务器端口
PORT=3000

# MySQL 数据库配置
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=你的MySQL密码
DB_NAME=ai_news

# JWT密钥
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production

# DeepSeek API 配置
LOBSTER_MODEL_API_KEY=your_api_key
LOBSTER_MODEL_API_URL=https://api.deepseek.com/v1
```

### 2. 连接配置说明

| 参数 | 说明 | 默认值 |
|------|------|--------|
| DB_HOST | 数据库主机地址 | localhost |
| DB_PORT | 数据库端口 | 3306 |
| DB_USER | 数据库用户名 | root |
| DB_PASSWORD | 数据库密码 | - |
| DB_NAME | 数据库名称 | ai_news |

---

## 初始化数据库

### 方法一：使用 SQL 脚本

```powershell
# 进入项目目录
cd e:\pets-demo\new-ainews

# 执行 SQL 脚本
mysql -u root -p < database\init-db.sql
```

### 方法二：使用 Node.js 脚本

```powershell
# 进入项目目录
cd e:\pets-demo\new-ainews

# 运行初始化脚本
node database\init-db.js
```

初始化脚本会自动：
- 创建数据库 `ai_news`
- 创建所有表（users, news, pending_news, chat_records）
- 创建默认管理员账号 (admin / admin123)
- 插入示例新闻数据

### 方法三：手动初始化

```powershell
# 连接 MySQL
mysql -u root -p

# 执行以下命令
```

```sql
-- 创建数据库
CREATE DATABASE ai_news DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 使用数据库
USE ai_news;

-- 创建用户表
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'user') DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 创建新闻表
CREATE TABLE news (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    summary TEXT NOT NULL,
    category ENUM('model', 'feature', 'event') DEFAULT 'model',
    category_name VARCHAR(50) DEFAULT '新模型发布',
    source_url VARCHAR(500) DEFAULT '',
    is_ai TINYINT(1) DEFAULT 0,
    publish_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 创建待审核新闻表
CREATE TABLE pending_news (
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
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 创建聊天记录表
CREATE TABLE chat_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id VARCHAR(50) NOT NULL,
    session_id VARCHAR(100) NOT NULL,
    role ENUM('user', 'assistant') NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建默认管理员 (密码: admin123)
INSERT INTO users (username, password, role) VALUES 
('admin', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZRGdjGj/n3.eG1H3IqpH1WHxQmJCe', 'admin');
```

---

## 常用操作命令

### 数据库操作

```powershell
# 连接 MySQL
mysql -u root -p

# 查看所有数据库
SHOW DATABASES;

# 使用数据库
USE ai_news;

# 查看当前数据库
SELECT DATABASE();

# 删除数据库（谨慎使用）
DROP DATABASE ai_news;
```

### 表操作

```powershell
# 查看所有表
SHOW TABLES;

# 查看表结构
DESCRIBE users;
DESC news;

# 查看建表语句
SHOW CREATE TABLE news;

# 删除表
DROP TABLE users;
```

### 数据操作

#### 查询

```sql
-- 查询所有用户
SELECT * FROM users;

-- 查询管理员
SELECT * FROM users WHERE role = 'admin';

-- 查询指定用户
SELECT * FROM users WHERE username = 'admin';

-- 查询新闻（按时间倒序）
SELECT * FROM news ORDER BY publish_time DESC;

-- 分页查询
SELECT * FROM news LIMIT 0, 10;

-- 统计数量
SELECT COUNT(*) FROM news;
SELECT COUNT(*) FROM news WHERE category = 'model';

-- 按分类统计
SELECT category, COUNT(*) as count FROM news GROUP BY category;
```

#### 插入

```sql
-- 插入单条新闻
INSERT INTO news (title, summary, category, category_name, is_ai) VALUES
('测试新闻标题', '这是新闻简介内容', 'model', '新模型发布', 0);

-- 插入多条新闻
INSERT INTO news (title, summary, category, category_name, is_ai) VALUES
('新闻1', '简介1', 'model', '新模型发布', 0),
('新闻2', '简介2', 'feature', '新功能更新', 1);
```

#### 更新

```sql
-- 更新单条记录
UPDATE users SET updated_at = NOW() WHERE username = 'admin';

-- 更新多条记录
UPDATE news SET category_name = '新模型发布' WHERE category = 'model';

-- 更新密码
UPDATE users SET password = '$2a$10$...' WHERE username = 'admin';
```

#### 删除

```sql
-- 删除单条记录
DELETE FROM news WHERE id = 1;

-- 删除多条记录
DELETE FROM news WHERE category = 'model';

-- 删除所有记录（谨慎使用）
DELETE FROM news;

-- 清空表（重置自增ID）
TRUNCATE TABLE news;
```

---

## 数据备份与恢复

### 备份数据库

```powershell
# 备份整个数据库
mysqldump -u root -p ai_news > backup.sql

# 备份指定表
mysqldump -u root -p ai_news users news > backup_tables.sql

# 只备份结构（不含数据）
mysqldump -u root -p --no-data ai_news > schema.sql

# 只备份数据（不含结构）
mysqldump -u root -p --no-create-info ai_news > data.sql
```

### 恢复数据库

```powershell
# 恢复数据库
mysql -u root -p ai_news < backup.sql

# 恢复到新数据库
mysql -u root -p -e "CREATE DATABASE ai_news_restore"
mysql -u root -p ai_news_restore < backup.sql
```

### 导出/导入 CSV

```sql
-- 导出为 CSV
SELECT * FROM news 
INTO OUTFILE 'C:/ProgramData/MySQL/MySQL Server 8.0/Uploads/news.csv'
FIELDS TERMINATED BY ',' 
ENCLOSED BY '"'
LINES TERMINATED BY '\n';

-- 导入 CSV
LOAD DATA INFILE 'C:/ProgramData/MySQL/MySQL Server 8.0/Uploads/news.csv'
INTO TABLE news
FIELDS TERMINATED BY ','
ENCLOSED BY '"'
LINES TERMINATED BY '\n';
```

---

## 常见问题

### 1. 连接失败

**错误信息：**
```
Error: connect ECONNREFUSED 127.0.0.1:3306
```

**解决方案：**
- 确保 MySQL 服务已启动
- 检查端口 3306 是否被占用
- 检查防火墙设置

```powershell
# Windows 启动服务
net start mysql

# 检查服务状态
sc query mysql
```

### 2. 认证失败

**错误信息：**
```
Access denied for user 'root'@'localhost'
```

**解决方案：**
- 检查用户名密码是否正确
- 检查 .env 文件中 DB_PASSWORD 配置

```powershell
# 重置 root 密码
mysql -u root
```

```sql
ALTER USER 'root'@'localhost' IDENTIFIED BY 'new_password';
FLUSH PRIVILEGES;
```

### 3. 端口被占用

**错误信息：**
```
Port 3306 is already in use
```

**解决方案：**
```powershell
# 查找占用端口的进程
netstat -ano | findstr :3306

# 结束进程（替换 PID）
taskkill /PID <PID> /F
```

### 4. 字符编码问题

**解决方案：**
```sql
-- 查看数据库编码
SHOW VARIABLES LIKE 'character%';

-- 修改数据库编码
ALTER DATABASE ai_news CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 修改表编码
ALTER TABLE news CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 5. 重置数据库

```powershell
# 警告：此操作将删除所有数据！

# 方式一：删除并重建
mysql -u root -p -e "DROP DATABASE IF EXISTS ai_news"
node database\init-db.js

# 方式二：使用 SQL
mysql -u root -p
```

```sql
DROP DATABASE IF EXISTS ai_news;
CREATE DATABASE ai_news DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## 数据库结构参考

详细数据库结构请查看：[database_design.txt](./database_design.txt)

### 表概览

| 表名 | 说明 | 主要字段 |
|------|------|----------|
| users | 用户表 | username, password, role |
| news | 新闻表 | title, summary, category |
| pending_news | 待审核新闻 | title, summary, ai_passed, status |
| chat_records | 聊天记录 | admin_id, session_id, content |

---

## 性能优化建议

1. **创建索引**
   ```sql
   CREATE INDEX idx_category ON news(category);
   CREATE INDEX idx_status ON pending_news(status);
   ```

2. **使用 EXPLAIN 分析查询**
   ```sql
   EXPLAIN SELECT * FROM news WHERE category = 'model';
   ```

3. **定期清理数据**
   ```sql
   -- 删除30天前的已处理审核记录
   DELETE FROM pending_news 
   WHERE status IN ('approved', 'rejected') 
   AND updated_at < DATE_SUB(NOW(), INTERVAL 30 DAY);
   ```

4. **优化表**
   ```sql
   OPTIMIZE TABLE news;
   OPTIMIZE TABLE pending_news;
   ```

---

## 启动项目

```powershell
# 1. 确保 MySQL 已启动
net start mysql

# 2. 初始化数据库（首次运行）
node database\init-db.js

# 3. 启动服务器
node server.js

# 4. 访问应用
# 首页：http://localhost:3000
# 管理后台：http://localhost:3000/admin/admin.html
# 默认账号：admin / admin123
```

---

## 联系支持

如有问题，请查看项目文档或提交 Issue。
