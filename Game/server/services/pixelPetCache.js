/**
 * Redis 缓存服务 — 像素宠物扩展
 * 在 redisService.js 基础上扩展像素宠物相关方法
 * 设计原则：Redis 优先，内存兜底，永不阻塞主流程
 */

const Redis = require('ioredis');
const { REDIS_CONFIG } = require('./dbConfig');

// 获取已有 redisService 实例（如果已初始化）
let _redisClient = null;
let _memoryStore = new Map();
let _connected = false;
let _connecting = false;

async function _ensureConnection() {
  if (_connected || _connecting) return;
  _connecting = true;

  if (!REDIS_CONFIG.host) {
    console.warn('[PixelPet/Redis] Redis 未配置，使用内存模式');
    _connecting = false;
    return;
  }

  const options = {
    host: REDIS_CONFIG.host,
    port: REDIS_CONFIG.port,
    password: REDIS_CONFIG.password || undefined,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: () => null
  };

  _redisClient = new Redis(options);
  const timeout = setTimeout(() => {
    if (!_connected) {
      _redisClient.disconnect();
      console.warn('[PixelPet/Redis] 连接超时，使用内存模式');
      _connecting = false;
    }
  }, 3000);

  _redisClient.on('ready', () => {
    clearTimeout(timeout);
    _connected = true;
    _connecting = false;
    console.log(`[PixelPet/Redis] 连接成功 (${REDIS_CONFIG.host}:${REDIS_CONFIG.port})`);
  });
  _redisClient.on('error', () => {});
  _redisClient.on('close', () => { _connected = false; });

  try {
    await _redisClient.ping();
    _connected = true;
    _connecting = false;
  } catch {
    console.warn('[PixelPet/Redis] 连接失败，使用内存模式');
    _connecting = false;
  }
}

function _mem(key) { return `pp:${key}`; }

// ── 像素宠物缓存 ──────────────────────────────────────────

/**
 * 缓存像素宠物数据（读多写少）
 * @param {string} petId - 宠物ID
 * @param {object} data - 宠物数据
 * @param {number} ttl - 过期时间（秒），默认 5 分钟
 */
async function cachePixelPet(petId, data, ttl = 300) {
  await _ensureConnection();
  const key = _mem(`pet:${petId}`);
  if (_connected && _redisClient) {
    try {
      await _redisClient.set(key, JSON.stringify(data), 'EX', ttl);
      return;
    } catch {}
  }
  _memoryStore.set(key, { data, expireAt: Date.now() + ttl * 1000 });
}

/**
 * 获取缓存的像素宠物数据
 * @param {string} petId
 * @returns {object|null}
 */
async function getCachedPixelPet(petId) {
  await _ensureConnection();
  const key = _mem(`pet:${petId}`);
  if (_connected && _redisClient) {
    try {
      const raw = await _redisClient.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  const mem = _memoryStore.get(key);
  if (!mem) return null;
  if (mem.expireAt < Date.now()) { _memoryStore.delete(key); return null; }
  return mem.data;
}

/**
 * 清除宠物缓存（写入时调用）
 * @param {string} petId
 */
async function invalidatePixelPetCache(petId) {
  await _ensureConnection();
  const key = _mem(`pet:${petId}`);
  if (_connected && _redisClient) {
    try { await _redisClient.del(key); } catch {}
  }
  _memoryStore.delete(key);
}

/**
 * 缓存宠物像素设计（AI生成的外观）
 * @param {string} petId
 * @param {object} designData - { pixels, palette, traits, seed }
 * @param {number} ttl - 过期 24 小时
 */
async function cachePixelPetDesign(petId, designData, ttl = 86400) {
  await _ensureConnection();
  const key = _mem(`design:${petId}`);
  if (_connected && _redisClient) {
    try {
      await _redisClient.set(key, JSON.stringify(designData), 'EX', ttl);
      return;
    } catch {}
  }
  _memoryStore.set(key, { data: designData, expireAt: Date.now() + ttl * 1000 });
}

/**
 * 获取宠物像素设计
 */
async function getCachedPixelPetDesign(petId) {
  await _ensureConnection();
  const key = _mem(`design:${petId}`);
  if (_connected && _redisClient) {
    try {
      const raw = await _redisClient.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  const mem = _memoryStore.get(key);
  if (!mem) return null;
  if (mem.expireAt < Date.now()) { _memoryStore.delete(key); return null; }
  return mem.data;
}

/**
 * 缓存宠物互动记录（最近50条）
 */
async function cacheInteractions(petId, interactions, ttl = 3600) {
  await _ensureConnection();
  const key = _mem(`interactions:${petId}`);
  if (_connected && _redisClient) {
    try {
      await _redisClient.set(key, JSON.stringify(interactions), 'EX', ttl);
      return;
    } catch {}
  }
  _memoryStore.set(key, { data: interactions, expireAt: Date.now() + ttl * 1000 });
}

async function getCachedInteractions(petId) {
  await _ensureConnection();
  const key = _mem(`interactions:${petId}`);
  if (_connected && _redisClient) {
    try {
      const raw = await _redisClient.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  const mem = _memoryStore.get(key);
  if (!mem) return null;
  if (mem.expireAt < Date.now()) { _memoryStore.delete(key); return null; }
  return mem.data;
}

async function invalidateInteractions(petId) {
  await _ensureConnection();
  const key = _mem(`interactions:${petId}`);
  if (_connected && _redisClient) {
    try { await _redisClient.del(key); } catch {}
  }
  _memoryStore.delete(key);
}

module.exports = {
  cachePixelPet,
  getCachedPixelPet,
  invalidatePixelPetCache,
  cachePixelPetDesign,
  getCachedPixelPetDesign,
  cacheInteractions,
  getCachedInteractions,
  invalidateInteractions
};
