'use strict';

require('dotenv').config({ path: __dirname + '/../.env' });
const db = require('../api/db');
const OpenAI = require('openai');

// 并发控制：最多同时生成 N 条
const CONCURRENCY = 3;

const NEWS_TOPICS = [
  'OpenAI 发布最新大模型', 'Google DeepMind AI 突破', 'Anthropic Claude 新功能',
  'Meta AI 开源模型', '微软 Copilot 更新', 'AI 绘画工具更新',
  'AI 编程助手进展', 'AI 安全与监管', 'AI 芯片发展', 'AI 应用场景创新',
  '自动驾驶技术进展', 'AI 医疗诊断突破', '智能机器人发展', 'AI 教育应用',
  'AI 金融科技', '语音识别技术', '自然语言处理', '计算机视觉',
  '推荐算法优化', 'AI 游戏开发'
];

const SIMILARITY_THRESHOLD = 0.7;

// 简单的并发控制 semaphore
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

function createDeepSeekClient() {
  const apiKey = process.env.LOBSTER_MODEL_API_KEY;
  const baseURL = (process.env.LOBSTER_MODEL_API_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');
  if (!apiKey || apiKey === 'your_lobster_api_key_here' || apiKey === 'your_deepseek_api_key_here') return null;
  return new OpenAI({ apiKey, baseURL, dangerouslyAllowBrowser: false });
}

const NEWS_PROMPT = `你是AI科技新闻编辑。根据主题生成新闻，要求：
1. 基于真实AI行业动态
2. 标题吸引眼球但不夸张
3. 简介100-200字
4. 分类准确: model/feature/event
5. 来源链接真实存在
6. 最新动态，避免重复或过期信息
7. 发布时间必须是新闻事件实际发生的日期（格式：YYYY-MM-DD），不要随意编造

严格按JSON格式输出:
{"title":"标题","summary":"简介","category":"model或feature或event","source_url":"https://来源","publish_time":"YYYY-MM-DD"}`;

function parseNewsResponse(response) {
  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const news = JSON.parse(jsonMatch[0]);
      const categoryNames = { model: '新模型发布', feature: '新功能更新', event: '热点事件' };
      const category = news.category || 'model';
      return {
        title: news.title || 'AI 新闻',
        summary: news.summary || '暂无简介',
        category: category,
        category_name: categoryNames[category] || '新模型发布',
        source_url: news.source_url || '',
        is_ai: 1,
        publish_time: news.publish_time || null
      };
    }
  } catch (e) { console.error('解析失败:', e.message); }
  return null;
}

function tokenize(text) {
  return text.toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, ' ').split(/\s+/).filter(w => w.length > 1);
}

function calculateJaccardSimilarity(text1, text2) {
  const words1 = new Set(tokenize(text1));
  const words2 = new Set(tokenize(text2));
  if (words1.size === 0 || words2.size === 0) return 0;
  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);
  return intersection.size / union.size;
}

function calculateSimilarity(newNews, existingNews) {
  let maxSimilarity = 0;
  let mostSimilarNews = null;
  
  for (const existing of existingNews) {
    const titleSim = calculateJaccardSimilarity(newNews.title, existing.title);
    const summarySim = calculateJaccardSimilarity(newNews.summary, existing.summary);
    const similarity = titleSim * 0.6 + summarySim * 0.4;
    
    if (similarity > maxSimilarity) {
      maxSimilarity = similarity;
      mostSimilarNews = existing;
    }
  }
  
  return { similarity: maxSimilarity, similarNews: mostSimilarNews };
}

async function generateNews(client, topic) {
  try {
    const response = await client.chat.completions.create({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: NEWS_PROMPT },
        { role: 'user', content: `主题: ${topic}\n生成一条AI科技新闻。` }
      ],
      temperature: 0.8,
      max_tokens: 500
    });
    return parseNewsResponse(response.choices[0].message.content);
  } catch (err) {
    console.error(`   ⚠ 生成失败: ${err.message}`);
    return null;
  }
}

function printUsage() {
  console.log(`
========================================
  AI News 自动生成新闻脚本
========================================

用法: node scripts/insert-sample-news.js [数量] [相似度阈值]

参数:
  数量        要生成的新闻数量 (1-50)，默认 10
  相似度阈值  0-1之间，超过此值则跳过，默认 0.7

示例:
  node scripts/insert-sample-news.js              # 生成 10 条，阈值 0.7
  node scripts/insert-sample-news.js 5            # 生成 5 条，阈值 0.7
  node scripts/insert-sample-news.js 10 0.8       # 生成 10 条，阈值 0.8
  node scripts/insert-sample-news.js 20 0.5       # 生成 20 条，阈值 0.5

选项: -h, --help 显示帮助

注意:
  - 需要 DeepSeek API Key
  - 相似度检测基于标题和简介的 Jaccard 相似度
  - 阈值越高，允许重复度越高
`);
}

async function insertAINews(count, threshold) {
  console.log('========================================');
  console.log(`  AI News 自动生成新闻脚本`);
  console.log(`  生成数量: ${count} 条`);
  console.log(`  相似度阈值: ${threshold}`);
  console.log('========================================\n');

  try {
    const client = createDeepSeekClient();
    if (!client) {
      console.log('❌ 未配置 DeepSeek API Key\n');
      process.exit(1);
    }
    console.log('✓ DeepSeek API 已连接\n');

    await db.connectDB();
    console.log('✓ 数据库连接成功\n');

    const existingNews = await db.query('SELECT title, summary FROM news');
    console.log(`✓ 已加载 ${existingNews.length} 条现有新闻用于相似度检测\n`);

    let inserted = 0;
    let skipped = 0;
    const limit = pLimit(CONCURRENCY);

    // 先生成所有任务（并发控制）
    const tasks = Array.from({ length: count }, (_, i) => {
      return limit(async () => {
        const topic = NEWS_TOPICS[i % NEWS_TOPICS.length];
        console.log(`[${i + 1}/${count}] 正在生成: ${topic}...`);

        const news = await generateNews(client, topic);
        if (!news) {
          console.log(`   ✗ 生成失败，跳过\n`);
          skipped++;
          return { ok: false };
        }

        const { similarity, similarNews } = calculateSimilarity(news, existingNews);

        if (similarity >= threshold) {
          console.log(`   ⚠ 相似度过高 (${(similarity * 100).toFixed(1)}%)，跳过`);
          if (similarNews) {
            console.log(`     相似新闻: ${similarNews.title.substring(0, 30)}...\n`);
          }
          skipped++;
          return { ok: false };
        }

        const publishTime = news.publish_time || new Date().toISOString().slice(0, 10);
        await db.insert(
          'INSERT INTO news (title, summary, category, category_name, source_url, is_ai, publish_time, status, online_time) VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())',
          [news.title, news.summary, news.category, news.category_name, news.source_url, news.is_ai, publishTime]
        );

        existingNews.push({ title: news.title, summary: news.summary });
        inserted++;
        console.log(`   ✓ 成功 (相似度: ${(similarity * 100).toFixed(1)}%): ${news.title.substring(0, 35)}...\n`);

        return { ok: true };
      });
    });

    await Promise.all(tasks);

    console.log('========================================');
    console.log(`  生成完成！`);
    console.log(`  ✓ 成功插入: ${inserted} 条`);
    console.log(`  ✗ 跳过: ${skipped} 条`);
    console.log('========================================\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ 执行失败:', err.message);
    process.exit(1);
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    printUsage();
    process.exit(0);
  }

  let count = 10;
  let threshold = SIMILARITY_THRESHOLD;

  if (args.length > 0) {
    const num = parseInt(args[0]);
    if (isNaN(num) || num < 1) {
      console.error('❌ 错误: 数量必须是大于 0 的整数\n');
      printUsage();
      process.exit(1);
    }
    if (num > 50) {
      console.error('❌ 错误: 数量不能超过 50\n');
      process.exit(1);
    }
    count = num;
  }

  if (args.length > 1) {
    const th = parseFloat(args[1]);
    if (isNaN(th) || th < 0 || th > 1) {
      console.error('❌ 错误: 相似度阈值必须在 0-1 之间\n');
      process.exit(1);
    }
    threshold = th;
  }

  insertAINews(count, threshold);
}

main();
