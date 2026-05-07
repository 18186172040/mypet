'use strict';

require('dotenv').config({ path: __dirname + '/../.env' });
const db = require('../api/db');
const cheerio = require('cheerio');
const OpenAI = require('openai');

// ==================== 配置 ====================

const CONFIG = {
  // 爬虫间隔（毫秒），避免请求过快被封
  CRAWL_INTERVAL: 2000,
  // 最大并发数
  MAX_CONCURRENCY: 3,
  // AI分析超时（秒）
  AI_TIMEOUT: 30,
  // 新闻过期天数，超过这个天数的新闻不再入库
  NEWS_EXPIRE_DAYS: 7,
  // 与数据库现有新闻的相似度阈值
  SIMILARITY_THRESHOLD: 0.6,
  // 单批最大爬取数量
  BATCH_SIZE: 60,
};

// 新闻来源列表
const NEWS_SOURCES = [
  // AI科技媒体 / 博客
  { name: 'VentureBeat AI', url: 'https://venturebeat.com/category/ai/', selector: 'article.post-block', titleSel: 'h2.post-title a', sumSel: 'p.post-excerpt', timeSel: 'time', linkAttr: 'href', region: 'global' },
  { name: 'The Verge AI', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', isRss: true, region: 'global' },
  { name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', isRss: true, region: 'global' },
  { name: 'MIT Technology Review', url: 'https://www.technologyreview.com/feed/', isRss: true },
  { name: 'ArXiv CS.AI', url: 'https://arxiv.org/rss/cs.AI', isRss: true },
  { name: 'ArXiv CS.CL (NLP)', url: 'https://arxiv.org/rss/cs.CL', isRss: true },
  { name: 'Wired AI', url: 'https://www.wired.com/feed/tag/ai/latest/rss', isRss: true },
  { name: 'ZDNet AI', url: 'https://www.zdnet.com/news/artificial-intelligence/rss/', isRss: true },
  { name: 'Engadget AI', url: 'https://www.engadget.com/artificial-intelligence/rss.xml', isRss: true },
  { name: 'Ars Technica AI', url: 'https://feeds.arstechnica.com/arstechnica/index', isRss: true },
  { name: 'IEEE Spectrum', url: 'https://spectrum.ieee.org/feeds/feed.rss', isRss: true },
  // AI公司官方博客
  { name: 'OpenAI Blog', url: 'https://openai.com/blog/rss.xml', isRss: true },
  { name: 'DeepMind Blog', url: 'https://deepmind.com/blog/feed/basic/', isRss: true },
  { name: 'Anthropic News', url: 'https://www.anthropic.com/news/rss.xml', isRss: true },
  { name: 'Meta AI Blog', url: 'https://ai.meta.com/blog/rss/', isRss: true },
  { name: 'Google AI Blog', url: 'https://blog.google/technology/ai/rss/', isRss: true },
  { name: 'Microsoft AI Blog', url: 'https://blogs.microsoft.com/ai/feed/', isRss: true },
  { name: 'Stability AI', url: 'https://stability.ai/rss.xml', isRss: true },
  { name: 'Hugging Face', url: 'https://huggingface.co/blog/feed.xml', isRss: true },
  // 中文AI媒体 / 国内科技媒体
  { name: '知乎 AI（搜索）', url: 'https://www.zhihu.com/search?type=content&q=AI', selector: '.SearchResult-Card', titleSel: '.ContentItem-title a', sumSel: '.RichText', timeSel: 'time', linkAttr: 'href' },
  { name: 'IT之家', url: 'https://www.ithome.com/rss/', isRss: true },
  { name: '机器之心', url: 'https://www.jiqizhixin.com/rss', isRss: true },
  { name: '量子位', url: 'https://www.qbitai.com/rss', isRss: true },
  { name: '36kr AI', url: 'https://36kr.com/feed/channel/AI', isRss: true },
  { name: '爱范儿 AI', url: 'https://www.ifanr.com/feed', isRss: true },
  { name: '极客公园', url: 'https://www.geekpark.net/rss', isRss: true },
  { name: '雷峰网 AI', url: 'https://www.leiphone.com/category/ai/feed', isRss: true },
];

// ==================== 工具函数 ====================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeUrl(url, baseUrl) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('//')) return 'https:' + url;
  if (url.startsWith('/')) {
    try {
      const base = new URL(baseUrl);
      return base.origin + url;
    } catch { return ''; }
  }
  return '';
}

function parseRelativeDate(text) {
  if (!text) return null;
  const now = new Date();
  text = text.trim().toLowerCase();

  // 尝试直接解析日期
  const isoMatch = text.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2,'0')}-${isoMatch[3].padStart(2,'0')}`;
  }

  // 相对时间
  if (text.includes('分钟') || text.includes('hour') || text.includes('小时')) return now.toISOString().slice(0, 10);
  if (text.includes('天') || text.includes('day')) { const d = parseInt(text.match(/(\d+)/)?.[1] || '0'); now.setDate(now.getDate() - d); return now.toISOString().slice(0, 10); }
  if (text.includes('周') || text.includes('week')) { now.setDate(now.getDate() - 7); return now.toISOString().slice(0, 10); }
  if (text.includes('月') || text.includes('month')) { now.setMonth(now.getMonth() - 1); return now.toISOString().slice(0, 10); }

  return null;
}

function isExpiredDate(dateStr, expireDays) {
  if (!dateStr) return false;
  const newsDate = new Date(dateStr);
  const now = new Date();
  const diffDays = (now - newsDate) / (1000 * 60 * 60 * 24);
  return diffDays > expireDays;
}

function safeFetch(url, options = {}) {
  const timeout = options.timeout || 15000;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  return fetch(url, { ...options, signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (compatible; AI-News-Crawler/1.0)', 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8', ...options.headers } })
    .then(r => { clearTimeout(id); return r; })
    .catch(e => { clearTimeout(id); throw e; });
}

function tokenize(text) {
  return (text || '').toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, ' ').split(/\s+/).filter(Boolean);
}

function calculateJaccardSimilarity(text1, text2) {
  const a = new Set(tokenize(text1));
  const b = new Set(tokenize(text2));
  if (!a.size || !b.size) return 0;
  const inter = new Set([...a].filter(x => b.has(x)));
  return inter.size / new Set([...a, ...b]).size;
}

const DOMESTIC_SOURCE_NAMES = new Set([
  '知乎 AI（搜索）',
  'IT之家',
  '机器之心',
  '量子位',
  '36kr AI',
  '爱范儿 AI',
  '极客公园',
  '雷峰网 AI',
]);

const GLOBAL_AI_KEYWORDS = [
  'ai', '人工智能', '大模型', '模型', 'llm', 'gpt', 'chatgpt', 'agent', '多模态',
  '机器学习', '深度学习', '神经网络', '推理', '训练', '算力', '芯片', 'gpu',
  'openai', 'deepseek', 'anthropic', 'gemini', 'claude', 'qwen', '通义', '文心', '盘古',
  '自动驾驶', 'aigc', '生成式', '智能体', '语音识别', '计算机视觉', 'nlp'
];

const SOURCE_KEYWORD_WHITELIST = {
  'ArXiv CS.AI': ['ai', 'artificial intelligence', 'llm', 'language model', 'reasoning', 'agent', 'transformer'],
  'ArXiv CS.CL (NLP)': ['nlp', 'language model', 'llm', 'prompt', 'transformer', 'alignment'],
  'IT之家': ['ai', '人工智能', '大模型', 'gpt', 'deepseek', '通义', '文心', 'chatgpt', '智能'],
  '知乎 AI（搜索）': ['ai', '人工智能', '大模型', 'gpt', 'deepseek', '通义', '文心', 'chatgpt', '智能'],
};

function isDomesticSource(source) {
  if (!source) return false;
  if (source.region === 'cn') return true;
  if (source.region === 'global') return false;
  return DOMESTIC_SOURCE_NAMES.has(source.name);
}

function getPrioritizedSources() {
  const domestic = NEWS_SOURCES.filter(isDomesticSource);
  const global = NEWS_SOURCES.filter(s => !isDomesticSource(s));
  return [...domestic, ...global];
}

function hitKeywordWhitelist(item) {
  const text = `${item.title || ''} ${item.summary || ''}`.toLowerCase();
  const sourceKeywords = SOURCE_KEYWORD_WHITELIST[item.source] || GLOBAL_AI_KEYWORDS;
  return sourceKeywords.some(k => text.includes(k.toLowerCase()));
}

// ==================== 爬虫核心 ====================

async function fetchWithRetry(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await safeFetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      return { text, contentType };
    } catch (e) {
      if (i === retries) throw e;
      await sleep(1000 * (i + 1));
    }
  }
}

function extractFromHTML(html, source) {
  const $ = cheerio.load(html);
  const items = [];

  $(source.selector || 'article, .post, .item').each((_, el) => {
    const $el = $(el);
    let title = '';
    let summary = '';
    let link = '';
    let publishTime = '';

    if (source.titleSel) title = $el.find(source.titleSel).first().text().trim();
    if (!title && $el.find('h1,h2,h3').length) title = $el.find('h1,h2,h3').first().text().trim();
    if (!title) title = $el.find('a').first().text().trim();

    if (source.sumSel) summary = $el.find(source.sumSel).first().text().trim();
    if (!summary) {
      const pText = $el.find('p').map((i, p) => $(p).text().trim()).get().filter(t => t.length > 20).join(' ');
      if (pText) summary = pText.substring(0, 300);
    }

    if (source.linkAttr) {
      link = $el.find(source.titleSel || 'a').first().attr(source.linkAttr) || '';
    } else {
      link = $el.find('a[href]').first().attr('href') || '';
    }
    link = normalizeUrl(link, source.url);

    if (source.timeSel) {
      const timeEl = $el.find(source.timeSel);
      publishTime = parseRelativeDate(timeEl.attr('datetime') || timeEl.text()) || '';
    } else {
      const timeMatch = $el.text().match(/(\d{4}[-/年]\d{1,2}[-/月]\d{1,2})/);
      if (timeMatch) publishTime = parseRelativeDate(timeMatch[1]);
    }

    if (title && title.length > 5) {
      items.push({ title: title.substring(0, 200), summary: summary.substring(0, 500), link, publishTime, source: source.name });
    }
  });

  return items;
}

// 简单内置RSS解析（避免rss-parser依赖问题）
function extractFromRSS(xml, source) {
  const items = [];

  // 提取 <item> 或 <entry>
  const itemRegex = /<item>([\s\S]*?)<\/item>|<entry>([\s\S]*?)<\/entry>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1] || match[2];
    const getTag = (tag) => { const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
    const getAttr = (tag, attr) => { const m = block.match(new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["']`, 'i')); return m ? m[1] : ''; };

    const title = getTag('title');
    let link = getTag('link');
    if (!link) link = getAttr('link', 'href') || getAttr('link', '');
    let summary = getTag('description') || getTag('summary') || getTag('content') || getTag('media:description') || '';
    let pubDate = getTag('pubDate') || getTag('published') || getTag('updated') || getTag('dc:date') || '';
    let publishTime = parseRelativeDate(pubDate) || '';

    if (title && title.length > 5) {
      items.push({ title: title.substring(0, 200), summary: summary.substring(0, 500), link, publishTime, source: source.name });
    }
  }

  return items;
}

async function crawlSource(source, existingUrlSet = new Set()) {
  console.log(`  [${source.name}] 正在抓取...`);
  try {
    await sleep(CONFIG.CRAWL_INTERVAL + Math.random() * 1000);
    const { text, contentType } = await fetchWithRetry(source.url);

    let items = [];
    if (source.isRss || contentType.includes('xml') || source.url.endsWith('.xml') || source.url.endsWith('.rss')) {
      items = extractFromRSS(text, source);
    } else {
      items = extractFromHTML(text, source);
    }

    // 过滤无效条目
    items = items.filter(item => item.title && item.title.length > 5 && !item.title.includes('登录') && !item.title.includes('password') && !item.title.includes('404'));

    // 过滤掉已存在于数据库的URL（爬取前去重）
    const beforeCount = items.length;
    if (existingUrlSet.size > 0) {
      items = items.filter(item => !item.link || !existingUrlSet.has(item.link));
    }

    const filteredCount = beforeCount - items.length;
    if (filteredCount > 0) {
      console.log(`    ✓ ${source.name}: 获取 ${items.length} 条 (跳过 ${filteredCount} 条已存在)`);
    } else {
      console.log(`    ✓ ${source.name}: 获取 ${items.length} 条`);
    }
    return items;
  } catch (e) {
    console.log(`    ✗ ${source.name}: ${e.message}`);
    return [];
  }
}

async function crawlSourcesByPriority(existingUrlSet, targetCount = 50) {
  const limit = pLimit(CONFIG.MAX_CONCURRENCY);
  const prioritized = getPrioritizedSources();
  const domesticSources = prioritized.filter(isDomesticSource);
  const globalSources = prioritized.filter(s => !isDomesticSource(s));

  const crawlBatch = async (sources) => {
    const sourceTasks = sources.map(source => limit(async () => crawlSource(source, existingUrlSet)));
    const results = await Promise.allSettled(sourceTasks);
    const items = [];
    for (const result of results) {
      if (result.status === 'fulfilled') items.push(...result.value);
    }
    return items;
  };

  console.log(`  先抓国内来源 (${domesticSources.length}个)...`);
  const domesticItems = await crawlBatch(domesticSources);
  console.log(`  国内来源共抓取 ${domesticItems.length} 条`);

  if (domesticItems.length >= targetCount) {
    console.log('  国内来源已满足目标候选量，暂不抓取国外来源');
    return domesticItems;
  }

  console.log(`  国内来源不足（${domesticItems.length}/${targetCount}），继续抓国外来源 (${globalSources.length}个)...`);
  const globalItems = await crawlBatch(globalSources);
  console.log(`  国外来源共抓取 ${globalItems.length} 条`);

  return [...domesticItems, ...globalItems];
}

// ==================== AI分析 ====================

function createDeepSeekClient() {
  const apiKey = process.env.LOBSTER_MODEL_API_KEY;
  const baseURL = (process.env.LOBSTER_MODEL_API_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');
  if (!apiKey || apiKey === 'your_lobster_api_key_here' || apiKey === 'your_deepseek_api_key_here') return null;
  return new OpenAI({ apiKey, baseURL, dangerouslyAllowBrowser: false });
}

const AI_REVIEW_PROMPT = `你是一个专业的AI新闻审核编辑。审核一条从网上爬取的新闻是否适合上架到AI新闻网站。

【审核标准】
1. 内容必须是真实、可信、有价值的AI领域新闻
2. 标题和摘要需要清晰、准确
3. 新闻需要有实际内容，不是广告或软文
4. 优先选择有明确来源和时间的新闻
5. 避免重复的新闻

【输出要求】
严格按JSON格式输出，不要添加任何说明：
{"approved": true或false, "reason": "审核理由（简要）", "title": "优化后的标题（可不变）", "summary": "优化后的摘要（可不变）", "category": "分类(model/feature/event)", "publish_time": "YYYY-MM-DD格式的发布时间，如果无法确定写null", "source_url": "原始链接"}

审核这条新闻：`;

async function reviewWithAI(client, newsItem) {
  if (!client) {
    // 无API时使用启发式规则审核
    return heuristicReview(newsItem);
  }

  try {
    const response = await client.chat.completions.create({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: AI_REVIEW_PROMPT },
        { role: 'user', content: `标题: ${newsItem.title}\n摘要: ${newsItem.summary}\n来源: ${newsItem.link}\n原始发布时间: ${newsItem.publishTime || '未知'}` }
      ],
      temperature: 0.3,
      max_tokens: 300,
    }, { timeout: CONFIG.AI_TIMEOUT * 1000 });

    const content = response.choices[0].message.content;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (e) {
    console.log(`    ⚠ AI审核失败，使用启发式规则: ${e.message}`);
  }

  return heuristicReview(newsItem);
}

function heuristicReview(newsItem) {
  const title = newsItem.title || '';
  const summary = newsItem.summary || '';

  // 硬过滤
  const banned = ['登录', '注册', '找回密码', '验证码', '抽奖', '红包', '广告', '招聘', '求职', '股票推荐'];
  if (banned.some(k => title.includes(k))) return { approved: false, reason: '内容疑似广告或无关内容' };
  if (title.length < 10) return { approved: false, reason: '标题过短' };
  if (!summary && !newsItem.link) return { approved: false, reason: '缺少关键信息' };

  // 判断分类
  let category = 'event';
  if (/GPT|Gemini|Claude|DeepSeek|LLaMA|Stable|Mistral|Qwen|通义|文心|盘古|ChatGPT|模型|model|LLM|大模型|开源/i.test(title + summary)) category = 'model';
  else if (/功能|更新|发布|API|SDK|插件|工具|feature|update|release/i.test(title + summary)) category = 'feature';
  else if (/论文|研究|arxiv|NeurIPS|ICML|ACL|CVPR|research/i.test(title + summary)) category = 'model';
  else if (/安全|漏洞|攻击|伦理|监管|regulation|ethics|security/i.test(title + summary)) category = 'event';
  else if (/应用|落地|医疗|教育|金融|industrial|application|use case/i.test(title + summary)) category = 'feature';

  // 来源可信度
  let sourceCredibility = 0;
  const credibleDomains = ['openai.com', 'deepmind.com', 'anthropic.com', 'meta.com', 'google.com', 'microsoft.com', 'arxiv.org', 'github.com', 'huggingface.co', 'stability.ai', 'venturebeat.com', 'theverge.com', 'techcrunch.com', 'wired.com', 'mit.edu', 'zdnet.com', 'engadget.com', 'ars technica', 'spectrum.ieee', 'jiqizhixin.com', 'qbitai.com', '36kr.com', 'ifanr.com', 'geekpark.net', 'leiphone.com', 'aishareniao.com'];
  if (newsItem.link) {
    const domains = credibleDomains.filter(d => newsItem.link.toLowerCase().includes(d));
    sourceCredibility = Math.min(1, domains.length * 0.3 + 0.2);
  }

  if (sourceCredibility >= 0.3) {
    return {
      approved: true,
      reason: `来源可信度: ${(sourceCredibility * 100).toFixed(0)}%，${category}类AI新闻`,
      title: newsItem.title,
      summary: newsItem.summary || '暂无详细摘要',
      category,
      publish_time: newsItem.publishTime || null,
      source_url: newsItem.link
    };
  }

  // 来源不明但内容看起来是AI新闻
  if (/AI|人工智能|机器学习|深度学习|神经网络|GPT|LLM|ChatGPT|自动驾驶|智能音箱|人脸识别|语音识别|NLP|Language Model/i.test(title + summary)) {
    return {
      approved: true,
      reason: '内容符合AI新闻主题（来源待验证）',
      title: newsItem.title,
      summary: newsItem.summary || '暂无详细摘要',
      category,
      publish_time: newsItem.publishTime || null,
      source_url: newsItem.link || ''
    };
  }

  return { approved: false, reason: '内容可能不是AI相关新闻或来源不可靠' };
}

// ==================== 去重 & 相似度检测 ====================

async function getExistingTitles() {
  try {
    const rows = await db.query('SELECT id, title, summary, source_url, publish_time FROM news');
    return rows;
  } catch (e) {
    console.warn('加载现有新闻失败:', e.message);
    return [];
  }
}

async function getPendingTitles() {
  try {
    const rows = await db.query('SELECT title, summary, source_url FROM pending_news');
    return rows;
  } catch (e) {
    return [];
  }
}

// 加载所有已入库的URL（用于快速去重）
async function getAllCrawledUrls() {
  try {
    const [newsUrls] = await db.getPool().query('SELECT source_url FROM news WHERE source_url IS NOT NULL AND source_url != ""');
    const [pendingUrls] = await db.getPool().query('SELECT source_url FROM pending_news WHERE source_url IS NOT NULL AND source_url != ""');
    const allUrls = new Set();
    newsUrls.forEach(r => { if (r.source_url) allUrls.add(r.source_url); });
    pendingUrls.forEach(r => { if (r.source_url) allUrls.add(r.source_url); });
    return allUrls;
  } catch (e) {
    console.warn('加载已爬取URL失败:', e.message);
    return new Set();
  }
}

// 获取数据库中已存在的URL集合（用于爬取前预检）
async function getExistingUrlSet() {
  try {
    const [newsUrls] = await db.getPool().query('SELECT source_url FROM news WHERE source_url IS NOT NULL AND source_url != ""');
    const [pendingUrls] = await db.getPool().query('SELECT source_url FROM pending_news WHERE source_url IS NOT NULL AND source_url != ""');
    const [rejectedUrls] = await db.getPool().query('SELECT source_url FROM rejected_news WHERE source_url IS NOT NULL AND source_url != ""');
    const existingSet = new Set();
    newsUrls.forEach(r => { if (r.source_url) existingSet.add(r.source_url); });
    pendingUrls.forEach(r => { if (r.source_url) existingSet.add(r.source_url); });
    rejectedUrls.forEach(r => { if (r.source_url) existingSet.add(r.source_url); });
    return existingSet;
  } catch (e) {
    console.warn('获取已存在URL失败:', e.message);
    return new Set();
  }
}

let hasWarnedMissingRejectedTable = false;

// 保存审核失败的URL到rejected_news表
async function saveToRejected(item, reason) {
  try {
    await db.insert(
      `INSERT INTO rejected_news (source_url, title, reason, created_at) VALUES (?, ?, ?, NOW())`,
      [item.link || '', item.title || '', reason || 'AI审核未通过']
    );
  } catch (e) {
    const msg = (e && e.message) ? e.message : '';

    // 忽略重复插入错误
    if (msg.includes('Duplicate')) return;

    // 表不存在：仅提示一次并降级继续运行，避免刷屏
    if (msg.includes("doesn't exist") || msg.includes('ER_NO_SUCH_TABLE')) {
      if (!hasWarnedMissingRejectedTable) {
        console.warn('提示: rejected_news 表不存在，已跳过失败URL落库（不影响主流程）。');
        hasWarnedMissingRejectedTable = true;
      }
      return;
    }

    console.warn('记录失败URL失败:', msg);
  }
}

function isDuplicate(news, existingNews, pendingNews, threshold) {
  // URL完全相同
  if (news.source_url && news.source_url.length > 10) {
    if (existingNews.some(e => e.source_url === news.source_url)) return { dup: true, reason: 'URL与现有新闻完全相同' };
    if (pendingNews.some(p => p.source_url === news.source_url)) return { dup: true, reason: '该URL已在待审核列表' };
  }

  // 标题高度相似
  for (const existing of [...existingNews, ...pendingNews]) {
    const sim = calculateJaccardSimilarity(news.title, existing.title);
    if (sim >= threshold) {
      return { dup: true, reason: `标题相似度 ${(sim * 100).toFixed(0)}%` };
    }
  }

  return { dup: false };
}

// 快速URL去重（使用Set，O(1)复杂度）
function isUrlDuplicate(url, crawledUrlsSet, batchUrlsSet) {
  if (!url || url.length < 10) return false;
  // 检查是否已在本批次爬取过
  if (batchUrlsSet.has(url)) return true;
  // 检查是否已在数据库中
  if (crawledUrlsSet.has(url)) return true;
  return false;
}

// ==================== 入库 ====================

const CATEGORY_NAMES = {
  model: '新模型发布',
  feature: '新功能更新',
  event: '热点事件',
  research: '研究成果',
  security: '安全与伦理',
  application: '应用落地',
  industry: '行业动态',
};

// 将分类映射到数据库支持的类型
const CATEGORY_MAP = {
  model: 'model',
  feature: 'feature',
  event: 'event',
  research: 'event',  // 映射到event
  security: 'event',  // 映射到event
  application: 'event', // 映射到event
  industry: 'event',   // 映射到event
};

function mapCategory(cat) {
  return CATEGORY_MAP[cat] || 'event';
}

async function saveToNews(news) {
  // AI审核通过后直接上架到 news 表
  const mappedCategory = mapCategory(news.category);
  const categoryName = CATEGORY_NAMES[news.category] || CATEGORY_NAMES[mappedCategory] || '热点事件';
  const publishTime = news.publish_time || new Date().toISOString().slice(0, 10);

  await db.insert(
    `INSERT INTO news (title, summary, category, category_name, source_url, is_ai, publish_time, status, online_time) VALUES (?, ?, ?, ?, ?, 1, ?, 1, NOW())`,
    [news.title, news.summary, mappedCategory, categoryName, news.source_url || '', publishTime]
  );
}

// ==================== 主流程 ====================

async function crawlAINews(options = {}) {
  const { maxItems = 50, dryRun = false, monitor = false } = options;
  const BATCH_SIZE = CONFIG.BATCH_SIZE;

  console.log('========================================');
  console.log('  🌐 AI News 全网爬虫');
  console.log('========================================');
  console.log(`  模式: ${dryRun ? '预览（不入库）' : '正式入库'}`);
  console.log(`  目标数量: ${maxItems} 条`);
  console.log(`  单批爬取上限: ${BATCH_SIZE} 条`);
  console.log(`  相似度阈值: ${CONFIG.SIMILARITY_THRESHOLD}`);
  console.log(`  新闻过期天数: ${CONFIG.NEWS_EXPIRE_DAYS} 天`);
  console.log('========================================\n');

  try {
    await db.connectDB();
    console.log('✓ 数据库连接成功\n');

    // 加载所有已入库的URL（用于快速去重）
    console.log('[1/6] 加载去重数据...\n');
    const existingNews = await getExistingTitles();
    const pendingNews = await getPendingTitles();
    const crawledUrls = await getAllCrawledUrls();
    let existingUrlSet = await getExistingUrlSet(); // 用于爬取前预检，可动态添加
    console.log(`  现有新闻: ${existingNews.length} 条`);
    console.log(`  待审核: ${pendingNews.length} 条`);
    console.log(`  已入库URL: ${crawledUrls.size} 个`);
    console.log(`  已存在URL集合: ${existingUrlSet.size} 个\n`);

    const client = createDeepSeekClient();
    const reviewed = [];
    let batchCount = 0;
    let currentItemIndex = 0;
    let allItems = []; // 已爬取的新闻池
    const batchUrls = new Set(); // 本批次已爬取的URL（用于批次内去重）

    // 循环：爬取 → 审核 → 判断是否继续
    while (reviewed.length < maxItems) {
      batchCount++;
      console.log(`\n========== 第 ${batchCount} 批 ==========\n`);

      // 第一次先爬取所有来源，后面批次重新爬取获取新内容
      if (batchCount === 1) {
        console.log('[2/6] 开始按优先级爬取新闻来源（国内优先）...\n');
        allItems = await crawlSourcesByPriority(existingUrlSet, maxItems * 2);
        console.log(`\n✓ 共抓取 ${allItems.length} 条原始新闻\n`);
      }

      // 过滤：关键词白名单 + 去重（URL+标题相似度）+ 过期 + 已被审核过的
      const filteredItems = allItems
        .filter((item, idx) => idx >= currentItemIndex) // 只取未审核的
        .filter(item => {
          if (isExpiredDate(item.publishTime, CONFIG.NEWS_EXPIRE_DAYS)) return false;
          if (!item.title || item.title.length <= 10) return false;
          // 来源关键词白名单（仅保留AI强相关）
          if (!hitKeywordWhitelist(item)) return false;
          // URL快速去重
          if (item.link && isUrlDuplicate(item.link, crawledUrls, batchUrls)) return false;
          // 标题相似度去重
          for (const existing of [...existingNews, ...pendingNews]) {
            const sim = calculateJaccardSimilarity(item.title, existing.title);
            if (sim >= CONFIG.SIMILARITY_THRESHOLD) return false;
          }
          return true;
        });

      console.log(`[4/6] 本批待审核: ${filteredItems.length} 条\n`);

      if (filteredItems.length === 0) {
        console.log('没有更多可审核的新闻，爬虫退出。\n');
        break;
      }

      // 审核本批（最多BATCH_SIZE条）
      console.log('[5/6] AI审核新闻质量...\n');
      const thisBatch = filteredItems.slice(0, BATCH_SIZE);
      let batchReviewed = 0;

      for (let i = 0; i < thisBatch.length; i++) {
        const item = thisBatch[i];
        currentItemIndex++; // 全局索引递增
        console.log(`  [${currentItemIndex}/${allItems.length}] 审核: ${item.title.substring(0, 40)}...`);

        const review = await reviewWithAI(client, item);
        review.original = item;

        if (!review.approved) {
          console.log(`    ✗ 不通过: ${review.reason}`);
          // 记录审核失败的URL，下次跳过
          if (item.link) {
            batchUrls.add(item.link);
            crawledUrls.add(item.link);
            existingUrlSet.add(item.link);
            await saveToRejected(item, review.reason);
          }
          continue;
        }

        // 检查是否重复
        const dupCheck = isDuplicate(review, existingNews, pendingNews, CONFIG.SIMILARITY_THRESHOLD);
        if (dupCheck.dup) {
          console.log(`    ⏭ 跳过: ${dupCheck.reason}`);
          continue;
        }

        reviewed.push(review);
        batchReviewed++;

        // 更新去重记录
        if (review.source_url) {
          batchUrls.add(review.source_url);
          crawledUrls.add(review.source_url);
        }
        existingNews.push({ title: review.title, summary: review.summary, source_url: review.source_url });

        console.log(`    ✓ 通过: ${review.reason}`);
        console.log(`      分类: ${review.category} | 时间: ${review.publish_time || '未知'}`);

        // 达到目标数量，停止
        if (reviewed.length >= maxItems) {
          console.log(`\n  ✓ 已达到目标数量 ${maxItems} 条，停止审核\n`);
          break;
        }

        await sleep(500); // 避免审核过快
      }

      console.log(`\n  本批审核: ${batchReviewed} 条通过`);
      console.log(`  累计通过: ${reviewed.length}/${maxItems} 条`);

      // 判断是否需要继续爬取
      const remaining = filteredItems.length - thisBatch.length;
      if (reviewed.length < maxItems && remaining <= 0) {
        console.log('\n  本批次已审核完，数量不足，继续尝试更多来源...\n');
        // 重置，准备下一轮
        currentItemIndex = 0;
        allItems = [];
        // 重新按优先级爬取来源（补充新新闻）
        console.log('[2/6] 重新按优先级爬取新闻来源（国内优先，数量不足再抓国外）...\n');
        allItems = await crawlSourcesByPriority(existingUrlSet, maxItems * 2);
        console.log(`\n✓ 本轮抓取 ${allItems.length} 条新原始新闻\n`);
        currentItemIndex = 0;
      }
    }

    console.log(`\n✓ AI审核通过 ${reviewed.length} 条\n`);

    if (reviewed.length === 0) {
      console.log('没有审核通过的新闻。\n');
      return;
    }

    // 入库
    if (dryRun) {
      console.log('[6/6] 预览模式 - 不入库\n');
      console.log('待上架新闻列表:');
      for (const news of reviewed) {
        console.log(`\n  标题: ${news.title}`);
        console.log(`  摘要: ${news.summary.substring(0, 80)}...`);
        console.log(`  分类: ${news.category}`);
        console.log(`  来源: ${news.source_url || '无'}`);
        console.log(`  时间: ${news.publish_time || '未知'}`);
      }
    } else {
      console.log('[6/6] AI审核通过后直接上架到 news 表...\n');
      let saved = 0;
      for (const news of reviewed) {
        try {
          await saveToNews(news);
          existingNews.push({ title: news.title, summary: news.summary, source_url: news.source_url });
          saved++;
          console.log(`  ✓ 已上架: ${news.title.substring(0, 40)}...`);
        } catch (e) {
          console.log(`  ✗ 上架失败: ${e.message}`);
        }
      }
      console.log(`\n✓ 成功上架 ${saved} 条到 news 表\n`);
    }

    console.log('========================================');
    console.log('  爬虫执行完成！');
    console.log('========================================\n');

  } catch (err) {
    console.error('\n✗ 执行失败:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

// 简单并发控制
function pLimit(concurrency) {
  let running = 0;
  const queue = [];
  return function(fn) {
    return new Promise((resolve, reject) => {
      const task = () => { running++; fn().then(resolve, reject).finally(() => { running--; if (queue.length) queue.shift()(); }); };
      if (running < concurrency) task();
      else queue.push(task);
    });
  };
}

// ==================== 命令行入口 ====================

function main() {
  const args = process.argv.slice(2);

  const options = { dryRun: false, monitor: false, maxItems: 50 };

  if (args.includes('-h') || args.includes('--help')) {
    console.log(`
========================================
  🌐 AI News 全网爬虫
========================================

用法: node scripts/crawl-ai-news.js [选项]

选项:
  --dry          预览模式，不入库
  --monitor      持续监控模式（定期爬取）
  --max <N>      目标采集数量（默认50，达到后停止）
  -h, --help     显示帮助

示例:
  node scripts/crawl-ai-news.js                  # 正式采集入库，目标50条
  node scripts/crawl-ai-news.js --dry             # 预览模式
  node scripts/crawl-ai-news.js --max 20         # 目标20条
  node scripts/crawl-ai-news.js --dry --max 10   # 预览10条

说明:
  - 智能分批爬取：每批最多爬取60条新闻
  - 循环审核：AI审核后数量不足目标数，会自动继续爬取
  - 爬取全网知名AI新闻来源（增加知乎、IT之家等国内来源）
  - 使用AI审核新闻质量和相关性
  - 自动去重，避免重复新闻
  - AI审核通过后直接上架到 news 表
`);
    process.exit(0);
  }

  for (const arg of args) {
    if (arg === '--dry') options.dryRun = true;
    if (arg === '--monitor') options.monitor = true;
  }

  const maxIdx = args.indexOf('--max');
  if (maxIdx !== -1 && args[maxIdx + 1]) {
    options.maxItems = parseInt(args[maxIdx + 1]) || 50;
  }

  crawlAINews(options);
}

main();
