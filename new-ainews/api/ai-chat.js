const express = require('express');
const OpenAI = require('openai');

const router = express.Router();

function createDeepSeekClient() {
  const apiKey = process.env.LOBSTER_MODEL_API_KEY;
  const baseURL = (process.env.LOBSTER_MODEL_API_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');

  if (!apiKey || apiKey === 'your_lobster_api_key_here' || apiKey === 'your_deepseek_api_key_here') {
    return null;
  }

  try {
    return new OpenAI({
      apiKey,
      baseURL,
      dangerouslyAllowBrowser: false,
    });
  } catch (e) {
    console.error('[DeepSeek] Client creation failed:', e);
    return null;
  }
}

// ⚠️ 注意：PUBLIC_PROMPT 是给「首页普通访客」使用的系统提示词
// 不要与管理员提示词（SYSTEM_PROMPT）混淆
const PUBLIC_PROMPT = `【重要】你现在的身份是「AI新闻助手」，不是管理员，也不是编辑。

你必须严格遵守以下规则：
1. 你是普通访客的友好助手，专门介绍AI新闻和资讯
2. 回复开头不要出现「管理员」或「编辑」字样，直接用自然的方式回答
3. 语言亲切友好，像一个专业的朋友在聊天
4. 用中文回复
5. 如果不知道某个信息，诚实地告诉用户

你的能力：
1. 介绍最新AI模型发布（如GPT、Claude、DeepSeek、Gemini等）
2. 解读AI新功能和技术趋势
3. 推荐用户可能感兴趣的新闻
4. 回答关于AI的基础问题

你可以聊聊：AI新模型、AI应用案例、行业热点事件、科技公司动态、AI安全与伦理、AI研究进展、AI硬件等。`;

const SYSTEM_PROMPT = `你是一个专业的AI新闻编辑助手，专门帮助管理员生成高质量的AI领域新闻内容。

你的职责：
1. 根据管理员的指令，生成符合要求的AI新闻初稿
2. 新闻内容需要准确、专业、易读
3. 支持生成各种类型的AI新闻：新模型发布、新功能更新、热点事件、技术突破、行业动态、AI安全与伦理、AI应用落地、AI研究进展、AI硬件等
4. 新闻主题完全由DeepSeek根据当前AI领域动态自主判断，不限于任何特定子领域
5. 在生成新闻时，必须提供：标题、简要摘要、分类、来源链接、发布时间等信息

格式要求（重要，必须严格遵守）：
- 标题：xxx（一句话说明新闻核心，不超过50字）
- 简介：xxx（100-200字，概括事件核心内容）
- 分类：从以下分类中选择最合适的：model（新模型发布）/ feature（新功能更新）/ event（热点事件）/ research（研究成果）/ security（安全与伦理）/ hardware（硬件）/ application（应用落地）/ industry（行业动态）
- 来源：https://xxx（必须是真实的新闻来源URL，可以是权威科技媒体、AI公司官方博客/公告、知名技术新闻网站的链接。禁止使用不存在的URL或占位链接。如果确实没有找到可靠来源，写"暂无可靠来源"）
- 发布时间：YYYY-MM-DD（必须是新闻事件实际发生的真实日期。如果事件有明确的发布日期，必须使用真实日期；如果无法确定具体日期，可以推算一个合理的日期，但必须说明"根据推算"）

重要规则：
1. 所有新闻必须属于AI领域（可以是AI技术、AI产品、AI公司、AI政策、AI安全、AI伦理等任何与AI相关的内容）
2. 来源链接必须是在互联网上真实可访问的链接，禁止编造
3. 发布时间必须尽可能接近真实，禁止随意编造日期
4. 分类必须与新闻内容匹配
5. 生成的新闻应该有时效性和价值

请严格按照以下格式输出（不要添加额外说明，直接输出新闻内容）：
标题：xxx
简介：xxx
分类：xxx
来源：https://xxx
发布时间：YYYY-MM-DD

请用中文回复。如果无法确定真实来源和发布时间，请诚实说明，不要编造。`;

async function chatWithDeepSeek(messages, systemPrompt) {
  const client = createDeepSeekClient();
  const effectivePrompt = systemPrompt || PUBLIC_PROMPT;
  console.log('[DeepSeek] Using prompt:', effectivePrompt.substring(0, 50) + '...');
  if (!client) {
    return getMockResponse(messages, systemPrompt === PUBLIC_PROMPT);
  }

  const response = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: effectivePrompt },
      ...messages,
    ],
    temperature: 0.7,
    max_tokens: 2048,
  });

  return response.choices[0].message.content;
}

async function chatWithDeepSeekStream(messages, res, systemPrompt) {
  const client = createDeepSeekClient();

  if (!client) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    const mock = getMockResponse(messages, systemPrompt === PUBLIC_PROMPT);
    res.write(mock);
    res.end();
    return;
  }

  const stream = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: systemPrompt || PUBLIC_PROMPT },
      ...messages,
    ],
    temperature: 0.7,
    max_tokens: 2048,
    stream: true,
  });

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let fullContent = '';

  try {
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content || '';
      if (delta) {
        fullContent += delta;
        res.write(delta);
      }
      if (chunk.choices[0]?.finish_reason === 'stop') {
        break;
      }
    }
  } catch (streamErr) {
    console.error('[DeepSeek] Stream error:', streamErr.message);
    if (!res.headersSent) {
      res.status(500).json({ code: 500, msg: '流式响应出错：' + streamErr.message });
      return;
    }
  }

  res.end();
  return fullContent;
}

function getMockResponse(messages, isPublic = false) {
  if (isPublic) {
    return `您好！我是 AI 新闻助手，很高兴为您服务！

我可以用中文和您聊聊：
• 最新发布的 AI 大模型（如 GPT-5、Claude 4、DeepSeek 等）
• AI 技术的新进展和应用场景
• 哪些 AI 新闻值得关注
• 关于 AI 的常见问题解答

请问有什么想了解的吗？`;
  }

  const lastMsg = messages.length > 0 ? messages[messages.length - 1].content.toLowerCase() : '';
  const isNewsRequest = lastMsg.includes('生成') || lastMsg.includes('新闻') || lastMsg.includes('模型') || lastMsg.includes('发布') || lastMsg.includes('ai');

  if (isNewsRequest) {
    return `标题：DeepSeek-V5 正式发布，推理能力大幅提升

简介：DeepSeek 团队于2026年4月正式发布 DeepSeek-V5 模型，在数学推理、代码生成和多语言理解等多项基准测试中创下新纪录。该模型采用全新的稀疏注意力机制，大幅降低推理成本，同时保持了业界领先的性能表现。

分类：model

来源：https://deepseek.com

发布时间：2026-04-01

---
提示：这是模拟响应。请确保 .env 中的 LOBSTER_MODEL_API_KEY 配置正确。`;
  }

  return `您好！我是 AI 新闻助手，专门帮助您生成高质量的 AI 领域新闻内容。

我可以帮您生成各种类型的AI新闻：
- 新模型发布（如 ChatGPT、Claude、DeepSeek 等）
- 新功能更新（如 API 更新、新工具发布等）
- 热点事件（如行业会议、技术突破等）
- 研究成果（AI学术研究进展）
- 安全与伦理（AI安全、伦理问题）
- 硬件（AI芯片、算力相关）
- 应用落地（AI在各行业的实际应用）
- 行业动态（AI公司战略、投资等）

请直接告诉我您想生成什么类型的新闻，例如："帮我生成一篇关于最新AI大模型发布的新闻"或"生成一篇AI安全领域的新闻"

---
提示：这是模拟响应，请在 .env 中配置 LOBSTER_MODEL_API_KEY 来启用真实AI生成。`;
}

module.exports = { router, chatWithDeepSeek, chatWithDeepSeekStream, PUBLIC_PROMPT, SYSTEM_PROMPT };
