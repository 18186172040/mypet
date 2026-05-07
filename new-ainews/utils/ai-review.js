const OpenAI = require('openai');

function createDeepSeekClient() {
  const apiKey = process.env.LOBSTER_MODEL_API_KEY;
  const baseURL = (process.env.LOBSTER_MODEL_API_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');

  if (!apiKey || apiKey === 'your_lobster_api_key_here') {
    return null;
  }

  try {
    return new OpenAI({ apiKey, baseURL });
  } catch (e) {
    console.error('[AI-Review] Client creation failed:', e);
    return null;
  }
}

function calculateTextSimilarity(text1, text2) {
  const words1 = text1.toLowerCase().split(/\s+/);
  const words2 = text2.toLowerCase().split(/\s+/);
  
  const set1 = new Set(words1);
  const set2 = new Set(words2);
  
  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  
  return union.size > 0 ? intersection.size / union.size : 0;
}

async function reviewNewsWithAI(title, summary, existingNews) {
  const client = createDeepSeekClient();
  
  if (!client) {
    return {
      passed: true,
      similarity: 0,
      similarNews: [],
      reason: 'AI审核服务未配置，自动通过'
    };
  }

  let maxSimilarity = 0;
  const similarNews = [];
  
  for (const news of existingNews) {
    const titleSim = calculateTextSimilarity(title, news.title);
    const summarySim = calculateTextSimilarity(summary, news.summary || '');
    const avgSim = (titleSim * 0.6 + summarySim * 0.4);
    
    if (avgSim > maxSimilarity) {
      maxSimilarity = avgSim;
    }
    
    if (avgSim > 0.3) {
      similarNews.push({
        title: news.title,
        similarity: Math.round(avgSim * 100)
      });
    }
  }

  const SIMILARITY_THRESHOLD = 0.7;
  
  if (maxSimilarity >= SIMILARITY_THRESHOLD) {
    try {
      const prompt = `你是一个新闻审核助手。请判断以下新闻是否与已有新闻过于相似。

新新闻标题：${title}
新新闻简介：${summary}

已有相似新闻：
${similarNews.map(n => `- ${n.title}`).join('\n')}

请简要回答（50字以内）：这条新闻是否可以发布？如果过于相似，请说明原因。`;

      const response = await client.chat.completions.create({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 200,
        temperature: 0.3
      });

      const aiReason = response.choices[0].message.content;
      
      return {
        passed: false,
        similarity: Math.round(maxSimilarity * 100),
        similarNews: similarNews.slice(0, 3).map(n => n.title),
        reason: `相似度过高(${Math.round(maxSimilarity * 100)}%)：${aiReason}`
      };
    } catch (e) {
      console.error('[AI-Review] AI call failed:', e);
    }
  }

  return {
    passed: maxSimilarity < SIMILARITY_THRESHOLD,
    similarity: Math.round(maxSimilarity * 100),
    similarNews: similarNews.slice(0, 3).map(n => n.title),
    reason: maxSimilarity < SIMILARITY_THRESHOLD 
      ? `相似度${Math.round(maxSimilarity * 100)}%，通过AI审核` 
      : `相似度较高(${Math.round(maxSimilarity * 100)}%)，需管理员审核`
  };
}

module.exports = {
  reviewNewsWithAI,
  calculateTextSimilarity
};
