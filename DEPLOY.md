# 服务器部署配置指南

## 问题说明

部署到服务器后，HTTPS 环境下前端无法请求后端 API，报错：
```
SyntaxError: Unexpected token '<', "<html>..." is not valid JSON
```

**原因**：`/api/*` 请求被静态文件服务器（nginx/Apache）拦截，返回了 404 HTML 页面，而不是 JSON 响应。同时，HTTP 页面无法直接请求 HTTPS 后端（混合内容限制）。

## 前端 API 地址自动切换

前端代码已内置智能检测，无需手动配置。逻辑如下：

```js
const API_BASE_URL = (function() {
    // 1. 优先使用页面注入的环境变量
    if (window.API_BASE_URL) return window.API_BASE_URL;
    // 2. 本地开发环境 → 固定 localhost 地址
    if (['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
        return 'http://localhost:3000/api';
    }
    // 3. 公网/生产环境 → 自动使用当前协议和域名
    return window.location.protocol + '//' + window.location.host + '/api';
})();
```

这样无论部署到哪个地址（IP、域名、HTTP、HTTPS），前端都会自动适配。

## 解决方案：Nginx 反向代理（推荐，同时支持 HTTP + HTTPS）

### 方案一：Nginx 配置（推荐）

```nginx
# HTTP → HTTPS 强制跳转（可选，强烈建议开启）
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

# HTTPS 主站点
server {
    listen 443 ssl;
    server_name your-domain.com;

    # SSL 证书配置（必填，Let's Encrypt 免费证书或付费证书）
    ssl_certificate     /etc/nginx/ssl/your-domain.crt;
    ssl_certificate_key /etc/nginx/ssl/your-domain.key;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    root /var/www/mypet;          # 你的项目目录
    index index.html;

    # 静态资源缓存
    location ~* \.(html|css|js|images|fonts|ico)$ {
        expires 7d;
        add_header Cache-Control "public, no-transform";
    }

    # ========== 关键：API 反向代理 ==========
    # 将 /api/* 请求转发到 Node.js 后端
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # SPA 路由支持
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

**启用 SSL 证书（Let's Encrypt 免费）：**

```bash
# 安装 certbot
sudo apt install certbot python3-certbot-nginx

# 自动申请证书并配置 nginx（交互式）
sudo certbot --nginx -d your-domain.com

# 或自动续期测试
sudo certbot renew --dry-run
```

### 方案二：仅 HTTP（无 HTTPS，仅内网使用）

如果服务器仅在内网使用，不需要 HTTPS：

```nginx
server {
    listen 80;
    server_name _;                 # 匹配所有域名
    root /var/www/mypet;
    index index.html;

    location ~* \.(html|css|js|images|fonts|ico)$ {
        expires 7d;
        add_header Cache-Control "public, no-transform";
    }

    # API 反向代理
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto http;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### 方案三：Apache 配置

如果使用 Apache，创建 `.htaccess` 文件：

```apache
RewriteEngine On

# API 请求转发到后端（需要启用 mod_proxy）
RewriteRule ^api/(.*)$ http://127.0.0.1:3000/api/$1 [P,L]

# SPA 支持
RewriteBase /
RewriteRule ^index\.html$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
```

### 方案四：直接使用 Node.js 服务器（仅内网，不推荐公网）

Node.js 服务器监听所有接口（`0.0.0.0:3000`），不推荐直接暴露到公网（无 SSL）：

```bash
# 直接运行
npm start

# 或使用 PM2 进程管理
npm install -g pm2
pm2 start js/server.js --name mypet
```

## 部署检查清单

1. [ ] Node.js 后端正在运行（端口 3000）
2. [ ] SSL 证书已配置（443 端口）
3. [ ] `/api/` 路径已配置反向代理
4. [ ] 测试 `https://your-domain.com/api/health` 返回 JSON
5. [ ] 清除浏览器缓存后重试

## 测试 API 是否正常工作

```bash
# 测试后端健康检查
curl http://localhost:3000/api/health
# 应返回：{"success":true,"message":"服务器运行正常",...}

# 测试 nginx 代理（HTTP）
curl http://localhost/api/health

# 测试 HTTPS + 代理
curl -k https://localhost/api/health
# -k 参数忽略自签名证书警告
```
