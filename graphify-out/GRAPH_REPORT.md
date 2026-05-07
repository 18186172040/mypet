# Graph Report - E:/pets-demo/mypet  (2026-05-03)

## Corpus Check
- Large corpus: 143 files · ~1,573,938 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder, or use --no-semantic to run AST-only.

## Summary
- 603 nodes · 1058 edges · 33 communities detected
- Extraction: 94% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 58 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_大富翁棋盘数据|大富翁棋盘数据]]
- [[_COMMUNITY_社交API|社交API]]
- [[_COMMUNITY_核心架构与认证|核心架构与认证]]
- [[_COMMUNITY_API路由端点|API路由端点]]
- [[_COMMUNITY_前端HTML页面|前端HTML页面]]
- [[_COMMUNITY_Redis缓存服务|Redis缓存服务]]
- [[_COMMUNITY_AI图像生成(豆包)|AI图像生成(豆包)]]
- [[_COMMUNITY_AI宠物聊天组件|AI宠物聊天组件]]
- [[_COMMUNITY_图片尺寸与变体|图片尺寸与变体]]
- [[_COMMUNITY_照片上传处理|照片上传处理]]
- [[_COMMUNITY_大富翁房间管理|大富翁房间管理]]
- [[_COMMUNITY_管理后台API|管理后台API]]
- [[_COMMUNITY_商品与商家管理|商品与商家管理]]
- [[_COMMUNITY_用户数据管理层|用户数据管理层]]
- [[_COMMUNITY_Socket.io实时通信|Socket.io实时通信]]
- [[_COMMUNITY_宠物档案管理|宠物档案管理]]
- [[_COMMUNITY_游戏数据库服务|游戏数据库服务]]
- [[_COMMUNITY_社交用户头像|社交用户头像]]
- [[_COMMUNITY_像素宠物缓存|像素宠物缓存]]
- [[_COMMUNITY_前端认证模块(Auth)|前端认证模块(Auth)]]
- [[_COMMUNITY_服务器核心入口|服务器核心入口]]
- [[_COMMUNITY_MySQL连接池|MySQL连接池]]
- [[_COMMUNITY_用户资料API|用户资料API]]
- [[_COMMUNITY_用户内部操作|用户内部操作]]
- [[_COMMUNITY_商城商品图片|商城商品图片]]
- [[_COMMUNITY_密码哈希与验证|密码哈希与验证]]
- [[_COMMUNITY_密码重置|密码重置]]
- [[_COMMUNITY_用户CRUD基础|用户CRUD基础]]
- [[_COMMUNITY_宠物前端模块|宠物前端模块]]
- [[_COMMUNITY_共享导航UI|共享导航UI]]
- [[_COMMUNITY_用户前端模块|用户前端模块]]
- [[_COMMUNITY_Token生成工具|Token生成工具]]
- [[_COMMUNITY_用户搜索工具|用户搜索工具]]

## God Nodes (most connected - your core abstractions)
1. `GameEngine` - 45 edges
2. `sendJson()` - 33 edges
3. `RedisService` - 28 edges
4. `AI智能互动中心 ai-center.html` - 27 edges
5. `RoomService` - 22 edges
6. `豆包 Seedream 4.0 图生图模型 (doubao-seedream-4-0-250828)` - 20 edges
7. `sendJson()` - 16 edges
8. `SocketService` - 14 edges
9. `setHeaders()` - 14 edges
10. `sendJson()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Vortex.vue — Canvas 粒子涡旋特效组件` --semantically_similar_to--> `modeling.html — AI 创作工坊页面`  [INFERRED] [semantically similar]
  src/components/ui/vortex/Vortex.vue → modeling.html
- `README.md 早期文件存储架构 (已废弃)` --conceptually_related_to--> `db.js MySQL连接池`  [AMBIGUOUS]
  README.md → js/db.js
- `README.md 早期文件存储架构 (已废弃)` --conceptually_related_to--> `init-db.sql 数据库初始化`  [AMBIGUOUS]
  README.md → init-db.sql
- `端口配置不一致（DEPLOY.md 与 CLAUDE.md 用 3000，实际 3001）` --semantically_similar_to--> `README.md — 已废弃的早期文档（文本文件存储架构/端口3000）`  [INFERRED] [semantically similar]
  DEPLOY.md → README.md
- `Nginx 反向代理部署` --references--> `server.js 主HTTP服务器`  [EXTRACTED]
  DEPLOY.md → js/server.js

## Hyperedges (group relationships)
- **服务器6步启动流程** — server_js, db_js, game_database_js, game_redis_service_js, socket_io, game_engine_js, room_service_js [EXTRACTED 1.00]
- **大富翁游戏核心服务层** — game_engine_js, room_service_js, game_socket_service_js, game_redis_service_js, game_database_js, game_config_js, board_data_js [EXTRACTED 1.00]
- **P0最高优先级新功能** — pet_breeding_system, digital_dressup_editor, pixel_pet, vue3_cdn, new_features_proposal [EXTRACTED 1.00]
- **认证流程三页面 (登录→注册→找回密码) 共享样式、API和localStorage模式** — page_login, page_register, page_lostpw [EXTRACTED 1.00]
- **毛玻璃设计系统页面群 (pet, user, mall, modeling, ai-center) 共享glass-ios + scroll-progress + 粒子画布** — ui_glass_design, page_pet, page_user, page_mall, page_modeling [EXTRACTED 1.00]
- **侧边栏管理布局模式 (admin + merchant) 共享sidebar固定布局 + ECharts + 数据报表** — page_admin, page_merchant, ui_sidebar_layout, cdn_echarts [EXTRACTED 1.00]
- **后端认证管道（User API -> UserManager -> DB）** — user_handleGetUserInfo, user_handleUpdateUser, user_handleChangePassword, user_handleLostPassword, usermanager_verifyToken, usermanager_findUserById, usermanager_updateUserById, usermanager_hashPassword, usermanager_verifyPassword, usermanager_resetPasswordByThreeFactors [INFERRED 0.85]
- **前端认证页面组（共用 Auth 模块 + config.js）** — login_html, register_html, lostpw_html, admin_html, merchant_html, ai_center_html, modeling_html, frontend_auth_system, frontend_config [EXTRACTED 1.00]
- **AI 服务集成（DeepSeek 对话 + 豆包图像生成）** — deepseek_api, doubao_api, ai_center_html, modeling_html, api_key_plaintext, frontend_config [EXTRACTED 1.00]
- **豆包 Seedream 图生图批量生成集群 — 18张图片均通过同一API/模型/参数配置生成** — doubao_img_13d8c4a93259, doubao_img_13e2c77d5892, doubao_img_1701ee84e368, doubao_img_30c30d27ed5d, doubao_img_50f921f610aa, doubao_img_6262eb13d776, doubao_img_666374c2a444, doubao_img_77ccdaf2ba35, doubao_img_7f7c67c9d4b4, doubao_img_8d92c02c8962, doubao_img_973b1a473db8, doubao_img_b29592ff0ed9, doubao_img_bff50ac1257e, doubao_img_cbea4f60da7a, doubao_img_d6824edfbcee, doubao_img_e6df895c87d6, doubao_img_ea17c83dfd3d, doubao_img_f4b4bee4f1f2, concept_doubao_seedream_model [EXTRACTED 1.00]
- **NexPet AI数字穿搭完整工作流 — 建模页触发→豆包API生成→本地存储→AI中心画廊展示** — concept_modeling_page, concept_img2img_pipeline, concept_doubao_images_dir, concept_nexpet_ai_center, concept_ai_generated_images_db [EXTRACTED 1.00]
- **豆包API配置三要素 — API端点/认证密钥/模型标识共同构成生成服务配置** — concept_doubao_api, concept_doubao_seedream_model, concept_jpeg_watermark [EXTRACTED 1.00]
- **三重复图标: 0798/1984/c4004 同一张图片被三次哈希重命名上传** — pets_icon_07980877b7ca, pets_icon_19845fb39df0, pets_icon_c4004f82dc95 [INFERRED 0.95]
- **GD库生成重复: 3dfc和5cea均为PHP GD库 quality=95 处理输出的同一图像** — pets_icon_3dfc376611b4, pets_icon_5cea5af0a6c9, gd_lib_processing [EXTRACTED 1.00]
- **跨目录尺寸碰撞: 图标e062/f680与商品t2xcck均为1220x2712/406KB, 疑似同一上传源** — pets_icon_e06221da2aba, pets_icon_f68039cbdf2d, product_img_t2xcck [INFERRED 0.65]
- **商城商品预览-缩略图配对模式** — mall_product_a22557dbd2e1, mall_product_ec4ea18ea52d, mall_product_prod_001 [EXTRACTED 1.00]
- **社交用户头像画廊（10位用户）** — socialuser_0c2d2fa61bcf, socialuser_1820ee0f67f5, socialuser_243f9e0b4556 [EXTRACTED 1.00]

## Communities

### Community 0 - "大富翁棋盘数据"
Cohesion: 0.14
Nodes (5): getBoard(), getCell(), getRandomChanceCard(), getRandomDestinyCard(), GameEngine

### Community 1 - "社交API"
Cohesion: 0.12
Nodes (36): generateId(), getConversationId(), handleAddComment(), handleCheckCommentLike(), handleCheckFollow(), handleCheckLike(), handleCreatePost(), handleDeleteComment() (+28 more)

### Community 2 - "核心架构与认证"
Cohesion: 0.07
Nodes (38): admin.js 管理后台API, AR宠物展示 (P2提案), Auth 全局前端认证模块, 权威服务器模式, boardData.js 40格棋盘数据, 社区协作照料宠物 (P1提案), db.js MySQL连接池, 宠物数字穿搭编辑器 (P0提案) (+30 more)

### Community 3 - "API路由端点"
Cohesion: 0.14
Nodes (37): 管理后台API端点集群 /api/admin/*, AI封禁检查端点 /api/ai/check-ban, 认证API端点集群 /api/login + /api/register + /api/lost-password, API Base URL自动检测模式 (localhost判断 + window.API_PORT), DeepSeek AI API, 商家API端点集群 /api/merchant/* + /api/products, 宠物API端点 /api/pets, 照片API端点集群 /api/photos + /api/photo/* (+29 more)

### Community 4 - "前端HTML页面"
Cohesion: 0.08
Nodes (31): admin.html — 管理后台页面, ai-center.html — AI 智能互动中心, AI 对话四种运行模式（陪伴/情感/行为/健康）, 宠物档案注入 AI 系统提示词, AI宠物情绪识别 (P2提案), 硬编码明文 API 密钥（安全风险）, api.txt 明文API密钥泄露, CLAUDE.md 安全警告 — 密钥泄露与 .env 追踪 (+23 more)

### Community 5 - "Redis缓存服务"
Cohesion: 0.15
Nodes (1): RedisService

### Community 6 - "AI图像生成(豆包)"
Cohesion: 0.11
Nodes (27): ai_generated_images 数据库表 - 存储AI生成图片的URL、prompt、选中状态, 豆包/火山引擎 Ark API 图像生成端点, images/doubaoAiMages 本地存储目录, 豆包 Seedream 4.0 图生图模型 (doubao-seedream-4-0-250828), 图生图生成流水线 (Img2Img Pipeline) - 上传宠物照片→AI分析→用户Prompt→豆包生成→本地保存, JPEG格式带水印输出 (2K分辨率, watermark=true), NexPet 数字建模页 - 照片上传与AI生成触发入口, NexPet AI中心 - AI图像展示与管理画廊 (+19 more)

### Community 7 - "AI宠物聊天组件"
Cohesion: 0.19
Nodes (24): $(), addMsg(), addTyping(), animateTogWalk(), askDS(), bind(), closePnl(), doAction() (+16 more)

### Community 8 - "图片尺寸与变体"
Cohesion: 0.12
Nodes (26): 1220x2712 尺寸共享模式 (2张图标+1张商品图同尺寸406KB, 疑似同源模板), 二重复高竖版图标组 (e062/f680, 1220x2712, 各406KB), 二重复GD生成图标组 (3dfc/5cea, 1920x1200, 各240KB, gd-jpeg v1.0), 二重复图标组 (38a7/4976, 809x1024, 各517KB, 72DPI), 三重复图标组 (0798/1984/c4004, 1884x1279, 各177KB), GD库服务端图像处理 (PHP gd-jpeg v1.0, quality=95), 图标格式多样性 (JPEG为主, 1张PNG, 横版/竖版/方形混合), 图片去重需求 (12张图标中仅6-7张为独立图片, 其余为哈希重命名重复) (+18 more)

### Community 9 - "照片上传处理"
Cohesion: 0.13
Nodes (18): handleAiCaption(), handleAnalyzePhoto(), handleCheckAiBan(), handleDeleteAiImage(), handleDeleteModelingLog(), handleDeletePhoto(), handleDoubaoGenerate(), handleGetAiImages() (+10 more)

### Community 10 - "大富翁房间管理"
Cohesion: 0.22
Nodes (1): RoomService

### Community 11 - "管理后台API"
Cohesion: 0.29
Nodes (19): ensureAdminUploadDir(), handleAdminAiImages(), handleAdminGameHistory(), handleAdminGameHistoryDetail(), handleAdminMerchants(), handleAdminOrders(), handleAdminPets(), handleAdminPhotos() (+11 more)

### Community 13 - "商品与商家管理"
Cohesion: 0.23
Nodes (13): handleApplyMerchant(), handleCreateProduct(), handleDeleteProduct(), handleGetCategories(), handleGetMerchantById(), handleGetMerchantProducts(), handleGetMerchants(), handleGetProduct() (+5 more)

### Community 14 - "用户数据管理层"
Cohesion: 0.18
Nodes (7): createUser(), findUserByEmail(), findUserByUsername(), hashPassword(), loginUser(), resetPasswordByThreeFactors(), verifyPassword()

### Community 15 - "Socket.io实时通信"
Cohesion: 0.14
Nodes (1): SocketService

### Community 16 - "宠物档案管理"
Cohesion: 0.31
Nodes (12): handleAddHealthRecord(), handleCreatePet(), handleDeletePet(), handleGetPetById(), handleGetPets(), handlePetAvatarUpload(), handleSetPrimaryPet(), handleUpdatePet() (+4 more)

### Community 18 - "游戏数据库服务"
Cohesion: 0.27
Nodes (1): Database

### Community 19 - "社交用户头像"
Cohesion: 0.17
Nodes (12): NexPet 社交模块, 社交用户头像集合, 社交用户头像 0c2d2fa61bcf (JPEG), 社交用户头像 1820ee0f67f5 (JPEG), 社交用户头像 243f9e0b4556 (JPEG), 社交用户头像 32accedaa0ea (JPEG), 社交用户头像 3a5b57a38b82 (PNG，含透明通道可能), 社交用户头像 549c847fe5f4 (JPEG) (+4 more)

### Community 20 - "像素宠物缓存"
Cohesion: 0.47
Nodes (10): cacheInteractions(), cachePixelPet(), cachePixelPetDesign(), _ensureConnection(), getCachedInteractions(), getCachedPixelPet(), getCachedPixelPetDesign(), invalidateInteractions() (+2 more)

### Community 21 - "前端认证模块(Auth)"
Cohesion: 0.27
Nodes (7): getToken(), getUserData(), getUsername(), getUserPetInfo(), loadUserPets(), loginSuccess(), notifyPetsUpdated()

### Community 23 - "服务器核心入口"
Cohesion: 0.25
Nodes (2): getIO(), startServer()

### Community 25 - "MySQL连接池"
Cohesion: 0.48
Nodes (4): getConnection(), getPool(), query(), testConnection()

### Community 26 - "用户资料API"
Cohesion: 0.6
Nodes (5): handleChangePassword(), handleGetUserInfo(), handleLostPassword(), handleUpdateUser(), setHeaders()

### Community 27 - "用户内部操作"
Cohesion: 0.33
Nodes (6): handleGetUserInfo — 获取用户信息 API, handleUpdateUser — 更新用户档案 API, findUserById — 按 ID 查找用户, updateUserById — 按 ID 更新用户字段, verifyToken — 同步 Token 验证, verifyTokenAsync — 异步 Token 验证（含封禁检查）

### Community 28 - "商城商品图片"
Cohesion: 0.53
Nodes (6): 商城商品 a22557dbd2e1, 商城商品 ec4ea18ea52d, 商城商品 prod_001, preview/thumb 双尺寸图片模式, NexPet 宠物服饰商城, NexPet 商品管理模块

### Community 30 - "密码哈希与验证"
Cohesion: 0.67
Nodes (4): handleChangePassword — 修改密码 API, hashPassword — SHA256 密码哈希, loginUser — 用户登录验证, verifyPassword — 密码明文比对

### Community 33 - "密码重置"
Cohesion: 1.0
Nodes (2): handleLostPassword — 忘记密码/三要素重置 API, resetPasswordByThreeFactors — 三要素密码重置

### Community 34 - "用户CRUD基础"
Cohesion: 1.0
Nodes (2): createUser — 注册新用户, findUserByUsername — 按用户名查找用户

### Community 57 - "宠物前端模块"
Cohesion: 1.0
Nodes (1): pet.js 宠物CRUD模块

### Community 58 - "共享导航UI"
Cohesion: 1.0
Nodes (1): 全局共享导航栏 (NexPet logo + 页面链接)

### Community 59 - "用户前端模块"
Cohesion: 1.0
Nodes (1): user.js — 用户 API 控制器

### Community 60 - "Token生成工具"
Cohesion: 1.0
Nodes (1): generateToken — Base64 编码 JSON Token

### Community 61 - "用户搜索工具"
Cohesion: 1.0
Nodes (1): searchUsers — 按关键词搜索用户（@提及）

## Ambiguous Edges - Review These
- `db.js MySQL连接池` → `README.md 早期文件存储架构 (已废弃)`  [AMBIGUOUS]
  README.md · relation: conceptually_related_to
- `init-db.sql 数据库初始化` → `README.md 早期文件存储架构 (已废弃)`  [AMBIGUOUS]
  README.md · relation: conceptually_related_to
- `注册页面 register.html` → `找回密码页面 LostPw.html`  [AMBIGUOUS]
  None · relation: references

## Knowledge Gaps
- **55 isolated node(s):** `social-api.js 社交API模块`, `pet.js 宠物CRUD模块`, `admin.js 管理后台API`, `Auth 全局前端认证模块`, `gameConfig.js 游戏常量配置` (+50 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Redis缓存服务`** (29 nodes): `redisService.js`, `RedisService`, `.acquireLock()`, `.close()`, `.constructor()`, `.createRoom()`, `._deleteFromMemory()`, `.deleteGameState()`, `.deleteRoom()`, `.deleteUserSession()`, `.getDisconnectedPlayerState()`, `._getFromMemory()`, `.getGameState()`, `._getMemoryKey()`, `._getMemoryWaitingRooms()`, `.getRoom()`, `.getUserSession()`, `.getWaitingRooms()`, `.init()`, `.isConnected()`, `.markPlayerDisconnected()`, `.markPlayerReconnected()`, `._parseRoomData()`, `.releaseLock()`, `.saveGameState()`, `.saveUserSession()`, `._setToMemory()`, `.updateRoom()`, `.updateUserActivity()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `大富翁房间管理`** (23 nodes): `roomService.js`, `RoomService`, `.clearCleanupTimer()`, `.constructor()`, `.createRoom()`, `.deleteRoomFromMySQL()`, `.dissolveRoom()`, `.findRoomByCode()`, `.generateRoomCode()`, `.getRoom()`, `.getRoomList()`, `.getRoomsFromMySQL()`, `.joinRoom()`, `.leaveRoom()`, `.refreshCleanupTimer()`, `.sanitizeRoomData()`, `.saveRoomToMySQL()`, `.setCleanupTimer()`, `.startGame()`, `.startPeriodicCleanup()`, `.swapSeats()`, `.toggleReady()`, `.updateRoomInMySQL()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Socket.io实时通信`** (15 nodes): `socketService.js`, `SocketService`, `.authMiddleware()`, `.broadcast()`, `.constructor()`, `.getOnlineCount()`, `._getPlayerName()`, `._getPlayerUserId()`, `.handleConnection()`, `.handleDisconnect()`, `.handlePlayerTimeout()`, `.init()`, `.joinRoom()`, `.leaveRoom()`, `.registerEventHandlers()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `游戏数据库服务`** (12 nodes): `database.js`, `Database`, `.close()`, `.constructor()`, `.execute()`, `.getConnection()`, `.getGameHistoryById()`, `.getGameHistoryByUserId()`, `.init()`, `.query()`, `.saveGameHistory()`, `.testConnection()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `服务器核心入口`** (9 nodes): `corsMiddleware()`, `getIO()`, `handleCreateOrder()`, `server.js`, `loadEnv()`, `parseBody()`, `sendJson()`, `serveStaticFile()`, `startServer()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `密码重置`** (2 nodes): `handleLostPassword — 忘记密码/三要素重置 API`, `resetPasswordByThreeFactors — 三要素密码重置`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `用户CRUD基础`** (2 nodes): `createUser — 注册新用户`, `findUserByUsername — 按用户名查找用户`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `宠物前端模块`** (1 nodes): `pet.js 宠物CRUD模块`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `共享导航UI`** (1 nodes): `全局共享导航栏 (NexPet logo + 页面链接)`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `用户前端模块`** (1 nodes): `user.js — 用户 API 控制器`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Token生成工具`** (1 nodes): `generateToken — Base64 编码 JSON Token`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `用户搜索工具`** (1 nodes): `searchUsers — 按关键词搜索用户（@提及）`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `db.js MySQL连接池` and `README.md 早期文件存储架构 (已废弃)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `init-db.sql 数据库初始化` and `README.md 早期文件存储架构 (已废弃)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `注册页面 register.html` and `找回密码页面 LostPw.html`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **What connects `social-api.js 社交API模块`, `pet.js 宠物CRUD模块`, `admin.js 管理后台API` to the rest of the system?**
  _55 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `大富翁棋盘数据` be split into smaller, more focused modules?**
  _Cohesion score 0.14 - nodes in this community are weakly interconnected._
- **Should `社交API` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._
- **Should `核心架构与认证` be split into smaller, more focused modules?**
  _Cohesion score 0.07 - nodes in this community are weakly interconnected._