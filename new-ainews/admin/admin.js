'use strict';

const AUTH = window.AUTH_CONFIG; // 统一配置（由 js/auth.js 注入）
const API_BASE = AUTH.API_BASE;
let currentTab = 'generate';
let lastAIResponse = '';
let sessionId = localStorage.getItem('aiChatSessionId') || '';
if (!sessionId) {
  sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  localStorage.setItem('aiChatSessionId', sessionId);
}

// ==================== Slider Functions ====================
function updateSliderValue(sliderId, valueId) {
  const slider = document.getElementById(sliderId);
  const valueDisplay = document.getElementById(valueId);
  if (slider && valueDisplay) {
    valueDisplay.textContent = slider.value;
  }
}

function updateThresholdValue() {
  const slider = document.getElementById('toolsM');
  const valueDisplay = document.getElementById('toolsMValue');
  if (slider && valueDisplay) {
    const value = parseInt(slider.value) / 100;
    valueDisplay.textContent = value.toFixed(2);
  }
}

// ==================== Auth ====================
async function checkAuth() {
  const me = await AIAuth.fetchMe();
  if (me.code === 200 && me.data.role === 'admin') {
    showAdminScreen(me.data.username);
  } else {
    showLoginScreen();
  }
}

function showLoginScreen() {
  document.getElementById('loginScreen').style.display = 'block';
  document.getElementById('adminScreen').style.display = 'none';
  document.getElementById('userAvatarBtn').style.display = 'none';
  document.getElementById('loadingOverlay').style.display = 'none';
  closeUserPanel();
}

async function handleLogout() {
  closeUserPanel();
  await AIAuth.logout();
  showLoginScreen();
}

function showAdminScreen(username) {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminScreen').style.display = 'block';
  document.getElementById('adminUsername').textContent = username;
  document.getElementById('panelUsername').textContent = username;
  document.getElementById('userAvatarBtn').style.display = 'flex';
  document.getElementById('loadingOverlay').style.display = 'none';
  loadStats();
  loadReviewCount();
}

function openUserPanel() {
    document.getElementById('userPanel').classList.add('open');
    document.getElementById('userPanelOverlay').classList.add('open');
}
function closeUserPanel() {
    document.getElementById('userPanel').classList.remove('open');
    document.getElementById('userPanelOverlay').classList.remove('open');
}
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeUserPanel();
});

async function handleLogin() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errorMsg = document.getElementById('loginError');
  errorMsg.style.display = 'none';

  if (!username || !password) {
    errorMsg.textContent = '请输入用户名和密码';
    errorMsg.style.display = 'block';
    return;
  }

  try {
    const data = await AIAuth.login(username, password);
    if (data.code === 200) {
      if (data.data.user.role === 'admin') {
        showAdminScreen(data.data.user.username);
        loadStats();
      } else {
        // 普通用户不能登录管理后台，提示后跳转首页
        errorMsg.textContent = '您没有管理后台访问权限';
        errorMsg.style.display = 'block';
        AIAuth.logout();
      }
    } else {
      errorMsg.textContent = data.msg || '登录失败，请检查用户名和密码';
      errorMsg.style.display = 'block';
    }
  } catch (e) {
    errorMsg.textContent = '网络错误，请稍后重试';
    errorMsg.style.display = 'block';
  }
}

function getAuthHeaders() {
  return AIAuth.getAuthHeaders();
}

// ==================== Tabs ====================
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.admin-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
  document.getElementById('tab-generate').style.display = tab === 'generate' ? 'block' : 'none';
  document.getElementById('tab-review').style.display = tab === 'review' ? 'block' : 'none';
  document.getElementById('tab-manage').style.display = tab === 'manage' ? 'block' : 'none';
  document.getElementById('tab-publish').style.display = tab === 'publish' ? 'block' : 'none';
  document.getElementById('tab-users').style.display = tab === 'users' ? 'block' : 'none';
  document.getElementById('tab-tools').style.display = tab === 'tools' ? 'block' : 'none';
  document.getElementById('tab-comments').style.display = tab === 'comments' ? 'block' : 'none';
  if (tab === 'review') loadReviewList();
  if (tab === 'manage') loadNewsList();
  if (tab === 'publish') clearPublishForm();
  if (tab === 'users') { loadUserList(); loadUserOptions(); loadChatRecordList(); }
  if (tab === 'comments') { loadCommentList(); loadNewsOptionsForComment(); }
}

async function runScript() {
  const n = parseInt(document.getElementById('toolsN')?.value);
  const m = parseInt(document.getElementById('toolsM')?.value) / 100;

  if (!n || n < 1 || n > 50) {
    showToast('数量 n 必须在 1-50 之间');
    return;
  }
  if (isNaN(m) || m < 0 || m > 1) {
    showToast('相似度阈值 m 必须在 0-1 之间');
    return;
  }

  const outputEl  = document.getElementById('toolsOutput');
  const loadingEl = document.getElementById('toolsLoading');
  const progressEl = document.getElementById('genProgress');
  const statsEl    = document.getElementById('genStats');
  const genBtn     = document.getElementById('genBtn');
  const progressLabel = document.getElementById('progressLabel');
  const progressCount = document.getElementById('progressCount');
  const progressFill  = document.getElementById('progressFill');

  outputEl.style.display  = 'none';
  statsEl.style.display   = 'none';
  outputEl.textContent    = '';
  progressFill.style.width = '0%';
  genBtn.disabled = true;
  genBtn.style.opacity = '0.6';
  progressLabel.textContent = '生成中...';
  progressCount.textContent = `0 / ${n}`;

  try {
    const cmdRes = await fetch('/admin/admin_addnews.txt');
    if (!cmdRes.ok) {
      showToast('未找到命令配置文件 admin_addnews.txt');
      loadingEl.style.display = 'none';
      progressEl.style.display = 'none';
      outputEl.style.display = 'block';
      outputEl.textContent = '错误: 未找到 admin_addnews.txt';
      resetGenBtn();
      return;
    }
    let command = (await cmdRes.text()).trim();
    if (!command) {
      showToast('命令配置文件为空');
      loadingEl.style.display = 'none';
      progressEl.style.display = 'none';
      outputEl.style.display = 'block';
      outputEl.textContent = '错误: admin_addnews.txt 内容为空';
      resetGenBtn();
      return;
    }
    command = command.replace(/\{n\}/g, n).replace(/\{m\}/g, m);

    loadingEl.style.display = 'flex';
    progressEl.style.display = 'block';

    const res = await fetch('/api/tools/run-script', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + AIAuth.getToken()
      },
      body: JSON.stringify({ command })
    });
    const data = await res.json();
    loadingEl.style.display = 'none';
    outputEl.style.display = 'block';

    const stdout = data.stdout || '';
    const stderr = data.stderr || '';

    if (data.success) {
      // 解析统计数字
      const insertedMatch = stdout.match(/成功插入[:\s：]*(\d+)/);
      const skippedMatch  = stdout.match(/跳过[:\s：]*(\d+)/);
      const inserted = insertedMatch ? parseInt(insertedMatch[1]) : 0;
      const skipped  = skippedMatch  ? parseInt(skippedMatch[1])  : 0;

      // 填充进度条到 100%
      progressFill.style.width = '100%';
      progressLabel.textContent = '生成完成';
      progressCount.textContent = `${n} / ${n}`;

      // 显示统计卡片
      document.getElementById('statSuccess').textContent = inserted;
      document.getElementById('statSkip').textContent    = skipped;
      document.getElementById('statTotal').textContent  = n;
      statsEl.style.display = 'grid';

      // 格式化输出日志
      const lines = stdout.split('\n').filter(l => l.trim());
      let html = '';
      for (const line of lines) {
        if (line.includes('\x1b[32m') || line.includes('✓') || line.includes('成功')) {
          html += `<span style="color:#00ff88">${escapeHtml(line)}</span>\n`;
        } else if (line.includes('\x1b[31m') || line.includes('✗') || line.includes('失败') || line.includes('错误')) {
          html += `<span style="color:#ff5555">${escapeHtml(line)}</span>\n`;
        } else if (line.includes('⚠') || line.includes('跳过')) {
          html += `<span style="color:#ffb400">${escapeHtml(line)}</span>\n`;
        } else {
          html += `<span style="color:rgba(255,255,255,0.6)">${escapeHtml(line)}</span>\n`;
        }
      }
      if (stderr) {
        html += `\n<span style="color:#ff5555">${escapeHtml(stderr)}</span>`;
      }
      outputEl.innerHTML = html;
      showToast('生成完成！');
    } else {
      progressFill.style.width = '0%';
      progressLabel.textContent = '生成失败';
      let html = `<span style="color:#ff5555">[失败] ${escapeHtml(data.message || '未知错误')}</span>\n`;
      if (stdout) {
        const lines = stdout.split('\n').filter(l => l.trim());
        for (const line of lines) {
          html += `<span style="color:rgba(255,255,255,0.6)">${escapeHtml(line)}</span>\n`;
        }
      }
      if (stderr) {
        html += `\n<span style="color:#ff5555">${escapeHtml(stderr)}</span>`;
      }
      outputEl.innerHTML = html;
    }

    // 刷新页面数据
    loadNewsList();
    loadStats();
  } catch (err) {
    loadingEl.style.display = 'none';
    progressEl.style.display = 'none';
    outputEl.style.display = 'block';
    outputEl.textContent = '网络错误: ' + err.message;
  }

  resetGenBtn();

  function resetGenBtn() {
    genBtn.disabled = false;
    genBtn.style.opacity = '1';
  }
}

// ==================== Stats ====================
async function loadStats() {
  try {
    const resp = await fetch(`${API_BASE}/api/news/stats`, {
      headers: getAuthHeaders(),
    });
    const data = await resp.json();
    if (data.code === 200 && data.data) {
      const { total, aiCount, eventCount, userCount } = data.data;
      document.getElementById('statTotal').textContent  = total;
      document.getElementById('statAI').textContent     = aiCount;
      document.getElementById('statUser').textContent   = userCount;
      document.getElementById('statEvent').textContent  = eventCount;
    }
  } catch (e) {
    console.warn('Failed to load stats:', e);
  }
}

// ==================== AI Chat (Streaming) ====================
let isStreaming = false;
let currentStreamController = null;

async function sendChat(presetMsg) {
  const input = document.getElementById('chatInput');
  const message = presetMsg || input.value.trim();
  if (!message || isStreaming) return;

  if (presetMsg) input.value = '';

  addUserMessage(message);
  const msgId = addAIMessage('');
  document.getElementById('btnExtract').disabled = true;
  document.getElementById('chatSendBtn').disabled = true;
  document.getElementById('chatTyping').style.display = 'flex';
  isStreaming = true;

  try {
    const resp = await fetch(`${API_BASE}/api/ai/admin/chat/stream`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ message })
    });

    if (resp.status === 401) {
      showToast('登录已过期，请重新登录');
      showLoginScreen();
      const bubble = document.getElementById(msgId);
      if (bubble) {
        bubble.innerHTML = '登录已过期，请 <a href="/templates/login.html" style="color:#93c5fd;">重新登录</a> 后再试。';
      }
      return;
    }

    if (!resp.ok) {
      let errMsg = '请求失败';
      try { const d = await resp.json(); errMsg = d.msg || errMsg; } catch (_) {}
      throw new Error(errMsg);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const bubble = document.getElementById(msgId);

    if (!bubble) { reader.cancel(); throw new Error('UI element not found'); }

    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      fullText += chunk;

      const cursor = '<span class="stream-cursor"></span>';
      bubble.innerHTML = escapeHtml(fullText).replace(/\n/g, '<br>') + cursor;
      scrollChatToBottom();
    }

    bubble.innerHTML = formatAIMessage(fullText);
    extractSuggestionsFromText(fullText);

    lastAIResponse = fullText;
    document.getElementById('btnExtract').disabled = false;
  } catch (e) {
    console.error('[Chat] Stream error:', e);
    const bubble = document.getElementById(msgId);
    if (bubble) {
      bubble.innerHTML = escapeHtml('抱歉，' + (e.message || '服务出现问题，请稍后重试。'));
    }
  } finally {
    isStreaming = false;
    currentStreamController = null;
    document.getElementById('chatTyping').style.display = 'none';
    document.getElementById('chatSendBtn').disabled = false;
  }
}

function addUserMessage(content) {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'ai-msg user';
  const time = formatTime(new Date());
  div.innerHTML = `
    <div class="ai-msg-avatar user"><i class="fas fa-user"></i></div>
    <div class="ai-msg-body">
      <div class="ai-msg-bubble">${escapeHtml(content)}</div>
      <div class="ai-msg-time">${time}</div>
    </div>
  `;
  container.appendChild(div);
  scrollChatToBottom();
}

function addAIMessage(content) {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'ai-msg ai';
  const time = formatTime(new Date());
  const msgId = 'msg-' + Date.now();
  div.innerHTML = `
    <div class="ai-msg-avatar ai"><i class="fas fa-robot"></i></div>
    <div class="ai-msg-body">
      <div class="ai-msg-bubble" id="${msgId}">${escapeHtml(content).replace(/\n/g, '<br>') || ''}</div>
      <div class="ai-msg-time">${time}</div>
    </div>
  `;
  container.appendChild(div);
  scrollChatToBottom();
  return msgId;
}

function formatAIMessage(text) {
  let html = escapeHtml(text).replace(/\n/g, '<br>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<b>$1</b>');
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');
  html = html.replace(/---/g, '<hr>');
  return html;
}

function extractSuggestionsFromText(text) {
  const suggestions = [];
  const lines = text.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
      const text2 = trimmed.replace(/^[-•*]\s+/, '').substring(0, 50);
      if (text2 && suggestions.length < 3) suggestions.push(text2);
    }
  }
  if (suggestions.length === 0) {
    const defaults = ['生成一篇新模型发布新闻', '生成一篇新功能更新新闻', '生成一篇热点事件新闻'];
    for (const d of defaults) {
      if (suggestions.length >= 3) break;
      suggestions.push(d);
    }
  }
  const container = document.getElementById('chatMessages');
  const msgs = container.querySelectorAll('.ai-msg.ai');
  const lastMsg = msgs[msgs.length - 1];
  if (lastMsg) {
    const existing = lastMsg.querySelector('.ai-suggest-row');
    if (!existing) {
      const suggestionsHtml = '<div class="ai-suggest-row">' +
        suggestions.map(s => `<span class="ai-suggest-chip" onclick="sendChat('${escapeAttr(s)}')">${escapeHtml(s)}</span>`).join('') +
        '</div>';
      lastMsg.querySelector('.ai-msg-body').insertAdjacentHTML('beforeend', suggestionsHtml);
    }
  }
}

function scrollChatToBottom() {
  const container = document.getElementById('chatMessages');
  container.scrollTop = container.scrollHeight;
}

function formatTime(date) {
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function clearChat() {
  document.getElementById('chatMessages').innerHTML = `
    <div class="ai-msg ai">
      <div class="ai-msg-avatar ai"><i class="fas fa-robot"></i></div>
      <div class="ai-msg-body">
        <div class="ai-msg-bubble">对话已清空，请继续输入指令~</div>
      </div>
    </div>
  `;
  lastAIResponse = '';
  document.getElementById('btnExtract').disabled = true;
  clearForm();
}

function extractNews() {
  if (!lastAIResponse) return;

  const title = extractField(lastAIResponse, '标题', 'title');
  const summary = extractField(lastAIResponse, '简介', 'summary') || extractField(lastAIResponse, '摘要', 'summary');
  const category = extractCategory(lastAIResponse);
  const sourceUrl = extractField(lastAIResponse, '来源链接', 'url') || extractField(lastAIResponse, '来源', 'url');
  const publishTime = extractField(lastAIResponse, '发布时间', 'date');

  if (title) document.getElementById('editTitle').value = title;
  if (summary) document.getElementById('editSummary').value = summary;
  if (category) selectCategory(category);
  if (sourceUrl) document.getElementById('editSourceUrl').value = sourceUrl;
  if (publishTime) {
    const dateMatch = publishTime.match(/\d{4}-\d{2}-\d{2}/);
    if (dateMatch) {
      document.getElementById('editPublishTime').value = dateMatch[0];
    }
  }

  updatePreview();
  updateSummaryCounter();
  showToast('已从对话提取新闻内容，请检查后发布');
  document.getElementById('tab-generate').scrollIntoView({ behavior: 'smooth' });
}

function extractField(text, fieldName, _type) {
  const patterns = [
    // 标题：xxx 或 标题: xxx（可能有**等markdown标记）
    new RegExp(fieldName + '[：:][\\s\\n]*\\*?\\s*(.+?)(?=\\n|$)', 'i'),
    // **标题**：xxx 格式
    new RegExp('\\*?\\*?' + fieldName + '\\*?\\*?\\s*[:：]\\s*(.+?)(?=\\n|$)'),
    // 行首格式：标题 xxx
    new RegExp('^' + fieldName + '\\s*[：:]?\\s*(.+)$', 'm'),
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) return m[1].trim().replace(/^\*+\s*/, '').substring(0, 500);
  }
  return '';
}

function extractCategory(text) {
  if (/新功能|功能|API|更新/.test(text)) return 'feature';
  if (/热点|事件|峰会|会议|突破/.test(text)) return 'event';
  if (/模型|发布|V\d|版本/.test(text)) return 'model';
  return '';
}

// ==================== Publish ====================
async function publishNews() {
  const title = document.getElementById('editTitle').value.trim();
  const summary = document.getElementById('editSummary').value.trim();
  const category = document.querySelector('.cat-card[class*="active-"]')?.dataset.cat || 'model';
  const source_url = document.getElementById('editSourceUrl').value.trim();
  const publish_time = document.getElementById('editPublishTime').value;
  const statusEl = document.getElementById('publishStatus');

  if (!title || !summary) {
    statusEl.className = 'pub-status err';
    statusEl.textContent = '请填写标题和简介';
    return;
  }

  try {
    const resp = await fetch(`${API_BASE}/api/news`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ title, summary, category, source_url, isAI: true, publish_time })
    });
    const data = await resp.json();
    if (data.code === 201 || data.code === 200) {
      statusEl.className = 'pub-status ok';
      statusEl.textContent = '发布成功！';
      clearForm();
      loadStats();
    } else {
      statusEl.className = 'pub-status err';
      statusEl.textContent = data.msg || '发布失败';
    }
  } catch (e) {
    statusEl.className = 'pub-status err';
    statusEl.textContent = '网络错误';
  }
}

async function publishManual() {
  const title = document.getElementById('pubTitle').value.trim();
  const summary = document.getElementById('pubSummary').value.trim();
  let category = 'model';
  const pills = document.querySelectorAll('.pub-cat-pill input');
  for (const r of pills) { if (r.checked) { category = r.value; break; } }
  const source_url = document.getElementById('pubSourceUrl').value.trim();
  const publish_time = document.getElementById('pubPublishTime').value;
  const isAI = document.getElementById('pubIsAI').checked;

  if (!title || !summary) {
    document.getElementById('pubStatus').className = 'pub-msg err';
    document.getElementById('pubStatus').innerHTML = '<span style="color:#ff7070;">请填写标题和简介</span>';
    return;
  }

  try {
    const resp = await fetch(`${API_BASE}/api/news`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ title, summary, category, source_url, isAI, publish_time })
    });
    const data = await resp.json();
    if (data.code === 201 || data.code === 200) {
      document.getElementById('pubStatus').className = 'pub-msg ok';
      document.getElementById('pubStatus').innerHTML = '<span style="color:#00ff88;"><i class="fas fa-check-circle"></i> 发布成功！</span>';
      clearPublishForm();
      loadStats();
      setTimeout(() => {
        document.getElementById('pubStatus').className = 'pub-msg';
        document.getElementById('pubStatus').innerHTML = '';
      }, 3000);
    } else {
      document.getElementById('pubStatus').className = 'pub-msg err';
      document.getElementById('pubStatus').innerHTML = `<span style="color:#ff7070;">${data.msg || '发布失败'}</span>`;
    }
  } catch (e) {
    document.getElementById('pubStatus').className = 'pub-msg err';
    document.getElementById('pubStatus').innerHTML = '<span style="color:#ff7070;">网络错误</span>';
  }
}

function clearForm() {
  document.getElementById('editTitle').value = '';
  document.getElementById('editSummary').value = '';
  document.getElementById('editSourceUrl').value = '';
  document.getElementById('publishStatus').textContent = '';
  document.getElementById('publishStatus').className = 'pub-status';
  selectCategory('model');
  updatePreview();
  updateSummaryCounter();
}

function selectCategory(cat) {
  document.querySelectorAll('.cat-opt').forEach(c => {
    c.className = 'cat-opt';
  });
  const el = document.getElementById('cat-' + cat);
  if (el) {
    el.classList.add('active-' + cat);
    el.dataset.cat = cat;
  }
  updatePreview();
}

function updateSummaryCounter() {
  const el = document.getElementById('summaryCounter');
  if (!el) return;
  const len = document.getElementById('editSummary').value.length;
  el.textContent = `${len} / 400`;
  el.className = 'char-count' + (len > 300 ? ' warn' : len > 0 ? ' ok' : '');
}

function updatePreview() {
  const title = document.getElementById('editTitle').value.trim();
  const summary = document.getElementById('editSummary').value.trim();
  const source = document.getElementById('editSourceUrl').value.trim();
  const cat = document.querySelector('.cat-opt[class*="active-"]')?.dataset.cat || 'model';

  const catLabel = { model: '新模型发布', feature: '新功能更新', event: '热点事件' };

  const titleEl = document.getElementById('previewTitle');
  const summaryEl = document.getElementById('previewSummary');
  const badgeEl = document.getElementById('previewBadge');
  const sourceEl = document.getElementById('previewSource');

  if (titleEl) {
    titleEl.textContent = title || '标题将显示在这里';
    titleEl.className = 'preview-ttl' + (title ? '' : ' empty');
  }
  if (summaryEl) {
    summaryEl.textContent = summary || '简介将显示在这里';
    summaryEl.className = 'preview-desc' + (summary ? '' : ' empty');
  }
  if (badgeEl) {
    badgeEl.textContent = catLabel[cat] || '新模型发布';
    badgeEl.className = 'preview-tag ' + (cat === 'feature' ? 'feature' : cat === 'event' ? 'event' : 'model');
  }
  if (sourceEl) sourceEl.textContent = source ? '来源：' + source : '';
}

function clearPublishForm() {
  document.getElementById('pubTitle').value = '';
  document.getElementById('pubSummary').value = '';
  document.getElementById('pubSourceUrl').value = '';
  document.getElementById('pubIsAI').checked = false;
  document.getElementById('pubStatus').innerHTML = '';
  document.getElementById('pubStatus').className = 'pub-msg';
  // Reset pill selection
  document.querySelectorAll('.pub-cat-pill').forEach(p => p.classList.remove('selected'));
  const firstPill = document.querySelector('.pub-cat-pill');
  if (firstPill) { firstPill.classList.add('selected'); firstPill.querySelector('input').checked = true; }
  // Update preview
  const previewTitle = document.getElementById('pubPreviewTitle');
  const previewSummary = document.getElementById('pubPreviewSummary');
  const previewBadge = document.getElementById('pubPreviewBadge');
  const previewSrc = document.getElementById('pubPreviewSrc');
  if (previewTitle) { previewTitle.textContent = '标题将显示在这里'; previewTitle.style.color = '#2a4a6a'; previewTitle.style.fontWeight = '400'; }
  if (previewSummary) { previewSummary.textContent = '简介将显示在这里'; previewSummary.style.color = '#1a3a5a'; }
  if (previewBadge) { previewBadge.textContent = '新模型发布'; previewBadge.className = 'preview-tag model'; }
  if (previewSrc) previewSrc.textContent = '';
}

function toggleAiMark() {
  const toggle = document.getElementById('pubAiToggle');
  const checkbox = document.getElementById('pubIsAI');
  if (checkbox) checkbox.checked = !checkbox.checked;
}

// ==================== News List ====================
let selectedNewsIds = new Set();
let currentSortBy = 'publish_time';
let currentSortOrder = 'desc';
let newsPage = 1;
let newsPerPage = 20;
let newsTotalPages = 1;
let newsTotalCount = 0;
let lastManageFilter = '';

function handleSort(field) {
  if (currentSortBy === field) {
    currentSortOrder = currentSortOrder === 'desc' ? 'asc' : 'desc';
  } else {
    currentSortBy = field;
    currentSortOrder = 'desc';
  }
  newsPage = 1;
  loadNewsList();
}

function getSortIcon(field) {
  if (currentSortBy !== field) return '<i class="fas fa-sort" style="opacity:0.3;"></i>';
  return currentSortOrder === 'desc' 
    ? '<i class="fas fa-sort-down" style="color:#00d4ff;"></i>' 
    : '<i class="fas fa-sort-up" style="color:#00d4ff;"></i>';
}

async function loadNewsList() {
  const container = document.getElementById('newsTableWrap');
  container.innerHTML = '<div class="empty-state">加载中...</div>';
  selectedNewsIds.clear();
  updateBatchDeleteBtn();

  try {
    const filter = document.getElementById('manageFilter').value;
    if (filter !== lastManageFilter) {
      newsPage = 1;
      lastManageFilter = filter;
    }
    const sortBy = currentSortBy || 'publish_time';
    const sortOrder = currentSortOrder || 'desc';
    let url = `${API_BASE}/api/news?include_offline=true&per_page=${newsPerPage}&page=${newsPage}&sort_by=${sortBy}&sort_order=${sortOrder}`;
    if (filter) url += `&category=${filter}`;
    const resp = await fetch(url);
    const data = await resp.json();

    if (data.code === 200 && data.data.news && data.data.news.length > 0) {
      newsTotalPages = data.data.pages || 1;
      newsTotalCount = data.data.total || data.data.news.length;
      container.innerHTML = `
        <table class="news-table">
          <thead>
            <tr>
              <th style="width:40px;"><input type="checkbox" class="news-checkbox select-all-checkbox" id="selectAllNews" onchange="toggleSelectAll(this)"></th>
              <th>标题</th>
              <th class="sortable ${sortBy === 'category' ? 'active' : ''}" onclick="handleSort('category')">分类 ${getSortIcon('category')}</th>
              <th class="sortable ${sortBy === 'status' ? 'active' : ''}" onclick="handleSort('status')">状态 ${getSortIcon('status')}</th>
              <th>来源</th>
              <th class="sortable ${sortBy === 'publish_time' ? 'active' : ''}" onclick="handleSort('publish_time')">发布时间 ${getSortIcon('publish_time')}</th>
              <th class="sortable ${sortBy === 'online_time' ? 'active' : ''}" onclick="handleSort('online_time')">上架时间 ${getSortIcon('online_time')}</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${data.data.news.map(n => `
              <tr class="${n.status == 0 ? 'row-offline' : ''}">
                <td><input type="checkbox" class="news-checkbox" data-id="${n.id}" onchange="toggleNewsSelect('${n.id}')"></td>
                <td class="title-cell">
                  ${escapeHtml(n.title)}
                  ${n.is_ai ? '<span class="badge badge-ai"><i class="fas fa-robot"></i> AI</span>' : ''}
                </td>
                <td><span class="badge badge-${n.category}">${escapeHtml(n.category_name || n.category)}</span></td>
                <td>
                  <span class="status-badge ${n.status == 1 ? 'online' : 'offline'}">
                    <i class="fas ${n.status == 1 ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                    ${n.status == 1 ? '上架' : '下架'}
                  </span>
                </td>
                <td>${n.source_url ? `<a href="${escapeHtml(n.source_url)}" target="_blank" style="color:#4db8ff;font-size:0.8rem;">链接</a>` : '-'}</td>
                <td class="time-cell">${n.publish_time ? new Date(n.publish_time).toLocaleString('zh-CN') : '-'}</td>
                <td class="time-cell">${n.online_time ? new Date(n.online_time).toLocaleString('zh-CN') : '-'}</td>
                <td class="action-btns">
                  <button class="btn-sm btn-sm-edit" onclick="openEditModal('${n.id}')" title="编辑"><i class="fas fa-edit"></i></button>
                  <button class="btn-sm ${n.status == 1 ? 'btn-sm-offline' : 'btn-sm-online'}" onclick="toggleNewsStatus('${n.id}', ${n.status == 1 ? 0 : 1})" title="${n.status == 1 ? '下架' : '上架'}">
                    <i class="fas ${n.status == 1 ? 'fa-arrow-down' : 'fa-arrow-up'}"></i>
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${renderNewsPagination()}
      `;
    } else {
      newsTotalPages = 1;
      newsTotalCount = 0;
      container.innerHTML = '<div class="empty-state">暂无新闻，切换到"AI生成"或"手动发布"创建第一条新闻~</div>';
    }
  } catch (e) {
    container.innerHTML = '<div class="empty-state">加载失败，请刷新重试。</div>';
  }
}

function renderNewsPagination() {
  const safeTotalPages = Math.max(1, newsTotalPages || 1);
  const safePage = Math.min(Math.max(1, newsPage), safeTotalPages);
  const start = newsTotalCount === 0 ? 0 : (safePage - 1) * newsPerPage + 1;
  const end = Math.min(newsTotalCount, safePage * newsPerPage);

  const pageButtons = [];
  const left = Math.max(1, safePage - 2);
  const right = Math.min(safeTotalPages, safePage + 2);

  for (let p = left; p <= right; p++) {
    pageButtons.push(`<button class="pagination-btn ${p === safePage ? 'active' : ''}" onclick="goToNewsPage(${p})">${p}</button>`);
  }

  return `
    <div class="pagination">
      <div class="pagination-info">共 ${newsTotalCount} 条，当前 ${start}-${end}</div>
      <div class="pagination-controls">
        <button class="pagination-btn" onclick="goToNewsPage(1)" ${safePage <= 1 ? 'disabled' : ''}>首页</button>
        <button class="pagination-btn" onclick="goToNewsPage(${safePage - 1})" ${safePage <= 1 ? 'disabled' : ''}>上一页</button>
        ${pageButtons.join('')}
        <button class="pagination-btn" onclick="goToNewsPage(${safePage + 1})" ${safePage >= safeTotalPages ? 'disabled' : ''}>下一页</button>
        <button class="pagination-btn" onclick="goToNewsPage(${safeTotalPages})" ${safePage >= safeTotalPages ? 'disabled' : ''}>末页</button>
      </div>
      <div class="pagination-size">
        每页
        <select onchange="changeNewsPerPage(this.value)">
          <option value="10" ${newsPerPage === 10 ? 'selected' : ''}>10</option>
          <option value="20" ${newsPerPage === 20 ? 'selected' : ''}>20</option>
          <option value="50" ${newsPerPage === 50 ? 'selected' : ''}>50</option>
          <option value="100" ${newsPerPage === 100 ? 'selected' : ''}>100</option>
        </select>
        条
      </div>
    </div>
  `;
}

function goToNewsPage(page) {
  const safeTotalPages = Math.max(1, newsTotalPages || 1);
  const nextPage = Math.min(Math.max(1, page), safeTotalPages);
  if (nextPage === newsPage) return;
  newsPage = nextPage;
  loadNewsList();
}

function changeNewsPerPage(size) {
  const value = parseInt(size, 10);
  if (!value || value < 1) return;
  newsPerPage = value;
  newsPage = 1;
  loadNewsList();
}

function toggleSelectAll(checkbox) {
  const checkboxes = document.querySelectorAll('.news-checkbox[data-id]');
  checkboxes.forEach(cb => {
    cb.checked = checkbox.checked;
    const id = cb.dataset.id;
    if (checkbox.checked) {
      selectedNewsIds.add(id);
    } else {
      selectedNewsIds.delete(id);
    }
  });
  updateBatchDeleteBtn();
}

function toggleNewsSelect(id) {
  if (selectedNewsIds.has(id)) {
    selectedNewsIds.delete(id);
  } else {
    selectedNewsIds.add(id);
  }
  updateBatchDeleteBtn();
  updateSelectAllCheckbox();
}

function updateSelectAllCheckbox() {
  const checkboxes = document.querySelectorAll('.news-checkbox[data-id]');
  const selectAll = document.getElementById('selectAllNews');
  if (selectAll && checkboxes.length > 0) {
    selectAll.checked = selectedNewsIds.size === checkboxes.length;
  }
}

function updateBatchDeleteBtn() {
  const btn = document.getElementById('batchDeleteBtn');
  const countSpan = document.getElementById('selectedCount');
  if (btn && countSpan) {
    countSpan.textContent = selectedNewsIds.size;
    btn.style.display = selectedNewsIds.size > 0 ? 'inline-flex' : 'none';
  }
}

function openBatchDeleteModal() {
  if (selectedNewsIds.size === 0) return;
  const modal = document.getElementById('confirmModal');
  const msg = document.getElementById('confirmModalMsg');
  const errorDiv = document.getElementById('confirmError');
  const passwordInput = document.getElementById('confirmPassword');
  
  msg.innerHTML = `您即将删除 <strong style="color:#ff6b81;font-size:1.1rem;">${selectedNewsIds.size}</strong> 条新闻，此操作不可恢复！`;
  errorDiv.style.display = 'none';
  passwordInput.value = '';
  modal.classList.add('show');
  passwordInput.focus();
}

function closeConfirmModal() {
  const modal = document.getElementById('confirmModal');
  modal.classList.remove('show');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeConfirmModal();
    closeEditModal();
  }
});

async function executeBatchDelete() {
  const password = document.getElementById('confirmPassword').value;
  const errorDiv = document.getElementById('confirmError');
  const confirmBtn = document.getElementById('confirmModalBtn');
  
  if (!password) {
    errorDiv.textContent = '请输入密码';
    errorDiv.style.display = 'block';
    return;
  }

  confirmBtn.disabled = true;
  confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 验证中...';

  try {
    const verifyResp = await fetch(`${API_BASE}/api/auth/verify-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ password })
    });
    const verifyData = await verifyResp.json();

    if (verifyData.code !== 200) {
      errorDiv.textContent = verifyData.msg || '密码验证失败';
      errorDiv.style.display = 'block';
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = '<i class="fas fa-check"></i> 确认删除';
      return;
    }

    confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 删除中...';

    let successCount = 0;
    let failCount = 0;
    const ids = Array.from(selectedNewsIds);

    for (const id of ids) {
      try {
        const resp = await fetch(`${API_BASE}/api/news/${id}`, {
          method: 'DELETE',
          headers: getAuthHeaders()
        });
        const data = await resp.json();
        if (data.code === 200) {
          successCount++;
        } else {
          failCount++;
        }
      } catch (e) {
        failCount++;
      }
    }

    closeConfirmModal();
    selectedNewsIds.clear();
    updateBatchDeleteBtn();
    loadNewsList();
    loadStats();

    if (failCount === 0) {
      showToast(`成功删除 ${successCount} 条新闻`);
    } else {
      showToast(`删除完成：成功 ${successCount} 条，失败 ${failCount} 条`);
    }
  } catch (e) {
    errorDiv.textContent = '网络错误，请重试';
    errorDiv.style.display = 'block';
    confirmBtn.disabled = false;
    confirmBtn.innerHTML = '<i class="fas fa-check"></i> 确认删除';
  }
}

async function toggleNewsStatus(id, newStatus) {
  const actionText = newStatus === 1 ? '上架' : '下架';
  if (!confirm(`确定要${actionText}这条新闻吗？`)) return;
  
  try {
    const resp = await fetch(`${API_BASE}/api/news/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await resp.json();
    if (data.code === 200) {
      showToast(data.msg || `${actionText}成功`);
      loadNewsList();
      loadStats();
    } else {
      alert(data.msg || `${actionText}失败`);
    }
  } catch (e) {
    alert('网络错误');
  }
}

async function deleteNews(id) {
  if (!confirm('确定要删除这条新闻吗？')) return;
  try {
    const resp = await fetch(`${API_BASE}/api/news/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await resp.json();
    if (data.code === 200) {
      showToast('删除成功');
      loadNewsList();
      loadStats();
    } else {
      alert(data.msg || '删除失败');
    }
  } catch (e) {
    alert('网络错误');
  }
}

// ==================== Edit News ====================
let currentEditId = null;

async function openEditModal(id) {
  currentEditId = id;
  try {
    const resp = await fetch(`${API_BASE}/api/news/${id}`, {
      headers: getAuthHeaders()
    });
    const data = await resp.json();
    if (data.code === 200) {
      const news = data.data;
      document.getElementById('editNewsTitle').value = news.title || '';
      document.getElementById('editNewsSummary').value = news.summary || '';
      document.getElementById('editNewsSourceUrl').value = news.source_url || '';
      document.getElementById('editNewsIsAI').checked = news.is_ai === 1;
      
      // 设置AI toggle的active状态
      const aiToggleWrap = document.getElementById('editAiToggleWrap');
      if (aiToggleWrap) {
        if (news.is_ai === 1) {
          aiToggleWrap.classList.add('active');
        } else {
          aiToggleWrap.classList.remove('active');
        }
      }
      
      // 设置分类
      const category = news.category || 'model';
      document.querySelectorAll('.edit-cat-pill').forEach(pill => {
        pill.classList.remove('selected');
        const input = pill.querySelector('input');
        if (input && input.value === category) {
          pill.classList.add('selected');
          input.checked = true;
        }
      });
      
      document.getElementById('editNewsError').style.display = 'none';
      document.getElementById('editModal').classList.add('show');
    } else {
      alert(data.msg || '加载新闻失败');
    }
  } catch (e) {
    alert('网络错误');
  }
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('show');
  currentEditId = null;
}

async function saveEditNews() {
  if (!currentEditId) return;
  
  const title = document.getElementById('editNewsTitle').value.trim();
  const summary = document.getElementById('editNewsSummary').value.trim();
  const source_url = document.getElementById('editNewsSourceUrl').value.trim();
  const isAI = document.getElementById('editNewsIsAI').checked;
  
  let category = 'model';
  const checkedPill = document.querySelector('.edit-cat-pill.selected input');
  if (checkedPill) category = checkedPill.value;
  
  if (!title || !summary) {
    document.getElementById('editNewsError').textContent = '请填写标题和简介';
    document.getElementById('editNewsError').style.display = 'block';
    return;
  }
  
  const saveBtn = document.getElementById('editNewsSaveBtn');
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 保存中...';
  
  try {
    const resp = await fetch(`${API_BASE}/api/news/${currentEditId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ title, summary, category, source_url, isAI })
    });
    const data = await resp.json();
    if (data.code === 200) {
      showToast('保存成功');
      closeEditModal();
      loadNewsList();
    } else {
      document.getElementById('editNewsError').textContent = data.msg || '保存失败';
      document.getElementById('editNewsError').style.display = 'block';
    }
  } catch (e) {
    document.getElementById('editNewsError').textContent = '网络错误';
    document.getElementById('editNewsError').style.display = 'block';
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fas fa-check"></i> 保存修改';
  }
}

// ==================== Utils ====================
function showToast(msg) {
  const toast = document.getElementById('successToast');
  toast.textContent = msg;
  toast.style.display = 'block';
  setTimeout(() => { toast.style.display = 'none'; }, 3000);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"]/g, m => {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    if (m === '"') return '&quot;';
    return m;
  });
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, m => {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    if (m === '"') return '&quot;';
    if (m === "'") return '&#39;';
    return m;
  });
}

// ==================== Particles ====================
function initParticles() {
  const canvas = document.getElementById('goldParticleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let width = window.innerWidth;
  let height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;

  const PARTICLE_COUNT = 80;
  const particles = [];
  const connectionDistance = 150;
  
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.8,
      vy: (Math.random() - 0.5) * 0.8,
      size: Math.random() * 3 + 1.5,
      hue: Math.random() > 0.5 ? 180 + Math.random() * 30 : 280 + Math.random() * 40,
      pulse: Math.random() * Math.PI * 2
    });
  }

  let time = 0;
  function draw() {
    ctx.clearRect(0, 0, width, height);
    time += 0.02;
    
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      
      p.x += p.vx;
      p.y += p.vy;
      p.pulse += 0.03;
      
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;
      
      const pulseSize = p.size + Math.sin(p.pulse) * 0.5;
      const alpha = 0.5 + Math.sin(p.pulse) * 0.2;
      
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, pulseSize * 2);
      grad.addColorStop(0, `hsla(${p.hue}, 100%, 70%, ${alpha})`);
      grad.addColorStop(1, `hsla(${p.hue}, 100%, 50%, 0)`);
      
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulseSize * 2, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      
      for (let j = i + 1; j < particles.length; j++) {
        const p2 = particles[j];
        const dx = p.x - p2.x;
        const dy = p.y - p2.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < connectionDistance) {
          const lineAlpha = (1 - dist / connectionDistance) * 0.25;
          const midHue = (p.hue + p2.hue) / 2;
          
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `hsla(${midHue}, 100%, 60%, ${lineAlpha})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    
    requestAnimationFrame(draw);
  }
  draw();

  window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
  });
}

// ==================== Review Management ====================
async function loadReviewList() {
const container = document.getElementById('reviewListWrap');
container.innerHTML = '<div class="empty-state">加载中...</div>';

try {
const filter = document.getElementById('reviewFilter')?.value || 'pending_admin';
const resp = await fetch(`${API_BASE}/api/review/list?status=${filter}`, {
  headers: getAuthHeaders()
});
const data = await resp.json();

if (data.code === 200 && data.data.list && data.data.list.length > 0) {
  container.innerHTML = `
    <table class="news-table">
      <thead>
        <tr>
          <th>标题</th>
          <th>分类</th>
          <th>AI审核</th>
          <th>提交者</th>
          <th>提交时间</th>
          <th>状态</th>
          <th>拒绝原因</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${data.data.list.map(item => {
          const status = item.status;
          const categoryMap = { model: '新模型发布', feature: '新功能更新', event: '热点事件' };
          return `
            <tr>
              <td class="title-cell">${escapeHtml(item.title)}</td>
              <td><span class="badge badge-${item.category}">${categoryMap[item.category] || item.category}</span></td>
              <td>
                <span style="color:${item.aiReview?.passed ? '#00ff88' : '#ff7070'};">
                  ${item.aiReview?.passed ? '✓ 通过' : '✗ 未通过'} (${item.aiReview?.similarity || 0}%)
                </span>
              </td>
              <td>${escapeHtml(item.submitter || '匿名')}</td>
              <td class="time-cell">${item.createdAt ? new Date(item.createdAt).toLocaleString('zh-CN') : '-'}</td>
              <td>
                <span class="badge" style="background:${status === 'pending_admin' ? '#0099cc' : (status === 'approved' ? '#00aa66' : '#cc4444')};color:white;">
                  ${status === 'pending_admin' ? '待审核' : (status === 'approved' ? '已通过' : '已拒绝')}
                </span>
              </td>
              <td class="time-cell" style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${status === 'rejected' && item.adminReview?.comment ? '#ff8080' : 'rgba(255,255,255,0.35)'};" title="${escapeHtml(item.adminReview?.comment || '')}">
                ${status === 'rejected' ? (item.adminReview?.comment || '-') : '-'}
              </td>
              <td class="action-btns">
                ${status === 'pending_admin' ? `
                  <button class="btn-sm btn-sm-edit" onclick="showReviewDetail('${item.id}')"><i class="fas fa-eye"></i> 审核</button>
                ` : `
                  <button class="btn-sm btn-sm-edit" onclick="showReviewDetail('${item.id}')"><i class="fas fa-eye"></i> 查看</button>
                  <button class="btn-sm btn-sm-del" onclick="deleteReview('${item.id}')"><i class="fas fa-trash"></i></button>
                `}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
} else {
  container.innerHTML = '<div class="empty-state">暂无待审核新闻</div>';
}
} catch (e) {
container.innerHTML = '<div class="empty-state">加载失败，请刷新重试。</div>';
}
}

async function showReviewDetail(id) {
try {
const resp = await fetch(`${API_BASE}/api/review/${id}`, {
  headers: getAuthHeaders()
});
const data = await resp.json();
if (data.code === 200) {
  const item = data.data;
  const status = item.status;
  
  const html = `
    <div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:1000;display:flex;align-items:center;justify-content:center;" onclick="this.remove()">
      <div style="background:rgba(0,10,25,0.98);border-radius:24px;padding:2rem;max-width:600px;width:90%;max-height:80vh;overflow-y:auto;border:1px solid rgba(0,212,255,0.2);" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="color:#c8e4ff;"><i class="fas fa-clipboard-check"></i> 审核详情</h3>
          <button onclick="this.closest('div[style*=position]').remove()" style="background:none;border:none;color:white;font-size:1.5rem;cursor:pointer;">&times;</button>
        </div>

        <div style="margin-bottom:1rem;">
          <label style="color:#00d4ff;font-size:0.85rem;">标题</label>
          <input type="text" id="reviewTitle" value="${escapeHtml(item.title)}" style="width:100%;padding:0.6rem;margin-top:0.3rem;border-radius:12px;background:rgba(0,8,20,0.85);border:1px solid rgba(0,212,255,0.2);color:#d8eeff;">
        </div>

        <div style="margin-bottom:1rem;">
          <label style="color:#00d4ff;font-size:0.85rem;">简介</label>
          <textarea id="reviewSummary" style="width:100%;padding:0.6rem;margin-top:0.3rem;border-radius:12px;background:rgba(0,8,20,0.85);border:1px solid rgba(0,212,255,0.2);color:#d8eeff;min-height:100px;">${escapeHtml(item.summary)}</textarea>
        </div>

        <div style="margin-bottom:1rem;">
          <label style="color:#00d4ff;font-size:0.85rem;">分类</label>
          <select id="reviewCategory" style="width:100%;padding:0.6rem;margin-top:0.3rem;border-radius:12px;background:rgba(0,8,20,0.85);border:1px solid rgba(0,212,255,0.2);color:#d8eeff;">
            <option value="model" ${item.category === 'model' ? 'selected' : ''}>新模型发布</option>
            <option value="feature" ${item.category === 'feature' ? 'selected' : ''}>新功能更新</option>
            <option value="event" ${item.category === 'event' ? 'selected' : ''}>热点事件</option>
          </select>
        </div>

        <div style="margin-bottom:1rem;">
          <label style="color:#00d4ff;font-size:0.85rem;">来源链接</label>
          <input type="url" id="reviewSourceUrl" value="${escapeHtml(item.source_url || '')}" style="width:100%;padding:0.6rem;margin-top:0.3rem;border-radius:12px;background:rgba(0,8,20,0.85);border:1px solid rgba(0,212,255,0.2);color:#d8eeff;">
        </div>

        <div style="background:rgba(0,20,50,0.5);border-radius:12px;padding:1rem;margin-bottom:1rem;">
          <div style="color:#00d4ff;font-size:0.85rem;margin-bottom:0.5rem;"><i class="fas fa-robot"></i> AI 审核结果</div>
          <div style="color:${item.aiReview?.passed ? '#00ff88' : '#ff7070'};font-size:0.9rem;">
            ${item.aiReview?.passed ? '✓ 通过' : '✗ 未通过'} - 相似度: ${item.aiReview?.similarity || 0}%
          </div>
          <div style="color:#3a6a8a;font-size:0.8rem;margin-top:0.3rem;">${escapeHtml(item.aiReview?.reason || '')}</div>
        </div>

        <div style="color:#3a6a8a;font-size:0.8rem;margin-bottom:1rem;">
          提交者: ${escapeHtml(item.submitter || '匿名')} | 提交时间: ${item.createdAt ? new Date(item.createdAt).toLocaleString('zh-CN') : '-'}
        </div>

        ${status === 'pending_admin' ? `
          <div style="display:flex;gap:0.8rem;flex-wrap:wrap;">
            <button class="btn-sm btn-sm-edit" style="padding:0.45rem 1.2rem;font-size:0.82rem;" onclick="approveReview('${item.id}')"><i class="fas fa-check"></i> 通过并发布</button>
            <button class="btn-sm btn-sm-del" onclick="rejectReview('${item.id}')"><i class="fas fa-times"></i> 拒绝</button>
          </div>
        ` : `
          <div style="color:#3a6a8a;font-size:0.85rem;">
            状态: ${status === 'approved' ? '已通过' : '已拒绝'}
            ${item.adminReview?.reviewedBy ? `| 审核人: ${escapeHtml(item.adminReview.reviewedBy)}` : ''}
            ${item.adminReview?.reviewedAt ? `| ${new Date(item.adminReview.reviewedAt).toLocaleString('zh-CN')}` : ''}
          </div>
          ${status === 'rejected' && item.adminReview?.comment ? `
            <div style="margin-top:0.8rem;padding:0.8rem;background:rgba(255,60,60,0.1);border:1px solid rgba(255,60,60,0.25);border-radius:10px;">
              <div style="color:#ff7070;font-size:0.82rem;margin-bottom:0.3rem;"><i class="fas fa-times-circle"></i> 拒绝原因</div>
              <div style="color:rgba(255,255,255,0.75);font-size:0.88rem;">${escapeHtml(item.adminReview.comment)}</div>
            </div>
          ` : ''}
        `}
      </div>
    </div>
  `;
  
  document.body.insertAdjacentHTML('beforeend', html);
}
} catch (e) {
alert('加载失败');
}
}

async function approveReview(id) {
const title = document.getElementById('reviewTitle')?.value;
const summary = document.getElementById('reviewSummary')?.value;
const category = document.getElementById('reviewCategory')?.value;
const source_url = document.getElementById('reviewSourceUrl')?.value;

if (!title || !summary) {
alert('请填写标题和简介');
return;
}

try {
const resp = await fetch(`${API_BASE}/api/review/${id}/approve`, {
  method: 'POST',
  headers: getAuthHeaders(),
  body: JSON.stringify({ title, summary, category, source_url })
});
const data = await resp.json();
if (data.code === 200) {
  showToast('审核通过，新闻已发布');
  document.querySelector('div[style*="position:fixed"][style*="z-index:1000"]')?.remove();
  loadReviewList();
  loadStats();
} else {
  alert(data.msg || '操作失败');
}
} catch (e) {
alert('网络错误');
}
}

async function rejectReview(id) {
const comment = prompt('请输入拒绝原因（可选）：');
try {
const resp = await fetch(`${API_BASE}/api/review/${id}/reject`, {
  method: 'POST',
  headers: getAuthHeaders(),
  body: JSON.stringify({ comment })
});
const data = await resp.json();
if (data.code === 200) {
  showToast('已拒绝该新闻');
  document.querySelector('div[style*="position:fixed"][style*="z-index:1000"]')?.remove();
  loadReviewList();
} else {
  alert(data.msg || '操作失败');
}
} catch (e) {
alert('网络错误');
}
}

async function deleteReview(id) {
if (!confirm('确定要删除这条审核记录吗？')) return;
try {
const resp = await fetch(`${API_BASE}/api/review/${id}`, {
  method: 'DELETE',
  headers: getAuthHeaders()
});
const data = await resp.json();
if (data.code === 200) {
  showToast('已删除');
  loadReviewList();
} else {
  alert(data.msg || '删除失败');
}
} catch (e) {
alert('网络错误');
}
}

async function loadReviewCount() {
try {
const resp = await fetch(`${API_BASE}/api/review/list?status=pending_admin`, {
  headers: getAuthHeaders()
});
const data = await resp.json();
if (data.code === 200) {
  const count = data.data.list.length;
  const badge = document.getElementById('reviewBadge');
  if (badge) {
    if (count > 0) {
      badge.textContent = count;
      badge.style.display = 'inline';
    } else {
      badge.style.display = 'none';
    }
  }
}
} catch (e) {}
}

// ==================== User Management ====================
async function loadUserList() {
  const container = document.getElementById('userTableWrap');
  container.innerHTML = '<div class="empty-state">加载中...</div>';

  const role = document.getElementById('userRoleFilter').value;
  const search = document.getElementById('userSearchInput').value.trim();

  try {
    let url = `${API_BASE}/api/users`;
    const params = [];
    if (role) params.push(`role=${role}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (params.length) url += '?' + params.join('&');

    const resp = await fetch(url, { headers: getAuthHeaders() });
    const data = await resp.json();

    if (data.code === 200 && data.data.users && data.data.users.length > 0) {
      container.innerHTML = `
        <table class="news-table">
          <thead>
            <tr>
              <th>用户名</th>
              <th>角色</th>
              <th>注册时间</th>
              <th>最近登录</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${data.data.users.map(u => `
              <tr>
                <td class="title-cell">
                  ${escapeHtml(u.username)}
                  ${u.role === 'admin' ? '<span class="badge badge-feature" style="margin-left:0.4rem;background:#0099cc;">管理员</span>' : ''}
                </td>
                <td><span class="badge badge-${u.role === 'admin' ? 'feature' : 'model'}">${u.role === 'admin' ? '管理员' : '普通用户'}</span></td>
                <td class="time-cell">${u.created_at ? new Date(u.created_at).toLocaleString('zh-CN') : '-'}</td>
                <td class="time-cell">${u.last_login ? new Date(u.last_login).toLocaleString('zh-CN') : '-'}</td>
                <td class="action-btns">
                  ${u.role !== 'admin' ? `<button class="btn-sm btn-sm-del" onclick="deleteUser('${u.id}')"><i class="fas fa-trash"></i></button>` : '-'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else {
      container.innerHTML = '<div class="empty-state">暂无用户记录</div>';
    }
  } catch (e) {
    container.innerHTML = '<div class="empty-state">加载失败，请刷新重试。</div>';
  }
}

async function deleteUser(id) {
  if (!confirm('确定要删除该用户吗？该操作不可恢复。')) return;
  try {
    const resp = await fetch(`${API_BASE}/api/users/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await resp.json();
    if (data.code === 200) {
      showToast('删除成功');
      loadUserList();
      loadUserOptions();
    } else {
      alert(data.msg || '删除失败');
    }
  } catch (e) {
    alert('网络错误');
  }
}

async function loadUserOptions() {
  try {
    const resp = await fetch(`${API_BASE}/api/users`, { headers: getAuthHeaders() });
    const data = await resp.json();
    const select = document.getElementById('chatUserFilter');
    if (!select || data.code !== 200) return;
    select.innerHTML = '<option value="">全部用户</option>';
    data.data.users.forEach(u => {
      select.innerHTML += `<option value="${escapeHtml(u.id)}">${escapeHtml(u.username)}</option>`;
    });
  } catch (e) {}
}

// ==================== Chat Records ====================
async function loadChatRecordList() {
  const container = document.getElementById('chatRecordTableWrap');
  container.innerHTML = '<div class="empty-state">加载中...</div>';

  const userId = document.getElementById('chatUserFilter').value;
  const search = document.getElementById('chatSearchInput').value.trim();

  try {
    let url = `${API_BASE}/api/users/chat-records`;
    const params = [];
    if (userId) params.push(`user_id=${userId}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (params.length) url += '?' + params.join('&');

    const resp = await fetch(url, { headers: getAuthHeaders() });
    const data = await resp.json();

    if (data.code === 200 && data.data.records && data.data.records.length > 0) {
      container.innerHTML = `
        <table class="news-table">
          <thead>
            <tr>
              <th>用户</th>
              <th>角色</th>
              <th>内容预览</th>
              <th>时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${data.data.records.map(r => `
              <tr>
                <td style="font-size:0.82rem;color:#5ab8e8;">${escapeHtml(r.username || '用户#' + r.user_id)}</td>
                <td>
                  <span class="badge" style="background:${r.role === 'user' ? '#3b82f6' : '#10b981'};color:white;">
                    ${r.role === 'user' ? '用户' : (r.role === 'assistant' ? 'AI' : r.role)}
                  </span>
                </td>
                <td style="font-size:0.82rem;color:#aaa;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(r.content)}">${escapeHtml(r.content.substring(0, 60))}</td>
                <td class="time-cell">${r.created_at ? new Date(r.created_at).toLocaleString('zh-CN') : '-'}</td>
                <td>
                  <button class="btn-sm btn-sm-edit" onclick="showChatRecordDetail('${r.id}')"><i class="fas fa-eye"></i></button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else {
      container.innerHTML = '<div class="empty-state">暂无对话记录</div>';
    }
  } catch (e) {
    container.innerHTML = '<div class="empty-state">加载失败，请刷新重试。</div>';
  }
}

function showChatRecordDetail(id) {
  const rows = document.querySelectorAll('#chatRecordTableWrap tbody tr');
  let record = null;
  for (const row of rows) {
    const btn = row.querySelector('button[onclick*="' + id + '"]');
    if (btn) {
      const cells = row.querySelectorAll('td');
      record = {
        username: cells[0].textContent.trim(),
        role: cells[1].textContent.trim(),
        content: cells[2].getAttribute('title') || cells[2].textContent.trim(),
        created_at: cells[3].textContent.trim(),
      };
      break;
    }
  }

  if (!record) return;

  const html = `
    <div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:1000;display:flex;align-items:center;justify-content:center;" onclick="this.remove()">
      <div style="background:rgba(0,10,25,0.98);border-radius:24px;padding:2rem;max-width:640px;width:90%;max-height:80vh;overflow-y:auto;border:1px solid rgba(0,212,255,0.2);" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="color:#c8e4ff;"><i class="fas fa-comment-dots"></i> 对话详情</h3>
          <button onclick="this.closest('div[style*=position]').remove()" style="background:none;border:none;color:white;font-size:1.5rem;cursor:pointer;">&times;</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin-bottom:1rem;">
          <div style="background:rgba(0,20,50,0.5);border-radius:12px;padding:0.8rem;">
            <div style="color:#00d4ff;font-size:0.75rem;margin-bottom:0.2rem;">用户</div>
            <div style="color:#c8e4ff;font-size:0.9rem;">${escapeHtml(record.username)}</div>
          </div>
          <div style="background:rgba(0,20,50,0.5);border-radius:12px;padding:0.8rem;">
            <div style="color:#00d4ff;font-size:0.75rem;margin-bottom:0.2rem;">角色</div>
            <div style="color:${record.role === 'user' ? '#60c8ff' : '#00ff88'};font-size:0.9rem;">${record.role === 'user' ? '用户' : (record.role === 'assistant' ? 'AI' : record.role)}</div>
          </div>
          <div style="background:rgba(0,20,50,0.5);border-radius:12px;padding:0.8rem;grid-column:1/-1;">
            <div style="color:#00d4ff;font-size:0.75rem;margin-bottom:0.2rem;">时间</div>
            <div style="color:#3a6a8a;font-size:0.85rem;">${record.created_at}</div>
          </div>
        </div>
        <div style="background:rgba(0,20,50,0.5);border-radius:12px;padding:1rem;">
          <div style="color:#00d4ff;font-size:0.8rem;margin-bottom:0.5rem;">内容</div>
          <div style="color:#d8eeff;font-size:0.9rem;line-height:1.6;white-space:pre-wrap;word-break:break-word;">${escapeHtml(record.content)}</div>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', html);
}

// ==================== Init ====================
document.addEventListener('DOMContentLoaded', () => {
initParticles();
checkAuth();

const pwInput = document.getElementById('loginPassword');
if (pwInput) {
  pwInput.addEventListener('keypress', e => {
    if (e.key === 'Enter') handleLogin();
  });
}

// 实时预览绑定
const editTitle = document.getElementById('editTitle');
const editSummary = document.getElementById('editSummary');
const editSourceUrl = document.getElementById('editSourceUrl');
if (editTitle) editTitle.addEventListener('input', updatePreview);
if (editSummary) {
  editSummary.addEventListener('input', () => { updatePreview(); updateSummaryCounter(); });
}
if (editSourceUrl) editSourceUrl.addEventListener('input', updatePreview);
selectCategory('model');
updateSummaryCounter();
updatePreview();

// Manual publish tab: pill category selector
document.querySelectorAll('.pub-cat-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.pub-cat-pill').forEach(p => p.classList.remove('selected'));
    pill.classList.add('selected');
    const input = pill.querySelector('input');
    if (input) input.checked = true;
    updatePubPreview();
  });
});

// Manual publish live preview
const pubTitle = document.getElementById('pubTitle');
const pubSummary = document.getElementById('pubSummary');
const pubSourceUrl = document.getElementById('pubSourceUrl');
if (pubTitle) pubTitle.addEventListener('input', updatePubPreview);
if (pubSummary) pubSummary.addEventListener('input', updatePubPreview);
if (pubSourceUrl) pubSourceUrl.addEventListener('input', updatePubPreview);

// Edit modal category selector
document.querySelectorAll('.edit-cat-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.edit-cat-pill').forEach(p => p.classList.remove('selected'));
    pill.classList.add('selected');
    const input = pill.querySelector('input');
    if (input) input.checked = true;
  });
});

// Edit modal AI toggle
const editAiToggleWrap = document.getElementById('editAiToggleWrap');
if (editAiToggleWrap) {
  editAiToggleWrap.addEventListener('click', function() {
    const checkbox = document.getElementById('editNewsIsAI');
    checkbox.checked = !checkbox.checked;
    if (checkbox.checked) {
      this.classList.add('active');
    } else {
      this.classList.remove('active');
    }
  });
}
});

function updatePubPreview() {
  const title = document.getElementById('pubTitle')?.value.trim() || '';
  const summary = document.getElementById('pubSummary')?.value.trim() || '';
  const source = document.getElementById('pubSourceUrl')?.value.trim() || '';
  const checkedPill = document.querySelector('.pub-cat-pill.selected');
  const cat = checkedPill?.querySelector('input')?.value || 'model';
  const catLabel = { model: '新模型发布', feature: '新功能更新', event: '热点事件' };
  const catClass = { model: 'model', feature: 'feature', event: 'event' };

  const tEl = document.getElementById('pubPreviewTitle');
  const sEl = document.getElementById('pubPreviewSummary');
  const bEl = document.getElementById('pubPreviewBadge');
  const rEl = document.getElementById('pubPreviewSrc');
  if (tEl) { tEl.textContent = title || '标题将显示在这里'; tEl.style.color = title ? '#c8e4ff' : '#2a4a6a'; tEl.style.fontWeight = title ? '700' : '400'; }
  if (sEl) { sEl.textContent = summary || '简介将显示在这里'; sEl.style.color = summary ? '#5a8aaa' : '#1a3a5a'; }
  if (bEl) { bEl.textContent = catLabel[cat] || '新模型发布'; bEl.className = 'preview-tag ' + (catClass[cat] || 'model'); }
  if (rEl) rEl.textContent = source ? '来源：' + source : '';
}

// ==================== 评论管理 ====================

async function loadNewsOptionsForComment() {
  const select = document.getElementById('commentNewsFilter');
  if (!select) return;
  try {
    const resp = await fetch(`${API_BASE}/api/news?per_page=200&page=1`, {
      headers: getAuthHeaders(),
    });
    const data = await resp.json();
    if (data.code === 200 && data.data.news) {
      const currentVal = select.value;
      select.innerHTML = '<option value="">全部新闻</option>';
      data.data.news.forEach(n => {
        const opt = document.createElement('option');
        opt.value = n.id;
        opt.textContent = n.title.length > 40 ? n.title.substring(0, 40) + '...' : n.title;
        select.appendChild(opt);
      });
      select.value = currentVal;
    }
  } catch (e) { /* silent */ }
}

async function loadCommentList() {
  const wrap = document.getElementById('commentTableWrap');
  if (!wrap) return;
  wrap.innerHTML = '<div class="empty-state">加载中...</div>';

  const newsId = document.getElementById('commentNewsFilter')?.value || '';
  const search = document.getElementById('commentSearchInput')?.value.trim() || '';

  try {
    let url = `${API_BASE}/api/news/admin/comments`;
    const params = [];
    if (newsId) params.push(`news_id=${newsId}`);
    if (params.length) url += '?' + params.join('&');

    const resp = await fetch(url, { headers: getAuthHeaders() });
    const data = await resp.json();

    if (data.code !== 200) {
      wrap.innerHTML = '<div class="empty-state">加载失败</div>';
      return;
    }

    let comments = data.data.comments || [];
    if (search) {
      const s = search.toLowerCase();
      comments = comments.filter(c =>
        (c.username && c.username.toLowerCase().includes(s)) ||
        (c.content && c.content.toLowerCase().includes(s))
      );
    }

    if (comments.length === 0) {
      wrap.innerHTML = '<div class="empty-state">暂无评论记录</div>';
      return;
    }

    const html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>用户</th>
            <th>新闻标题</th>
            <th>评论内容</th>
            <th>时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${comments.map(c => `
            <tr>
              <td style="color:rgba(0,240,255,0.6);font-size:0.78rem;">#${c.id}</td>
              <td style="font-weight:600;color:var(--neon-blue);">${escapeHtml(c.username || '匿名用户')}</td>
              <td class="title-cell">${escapeHtml(c.news_title ? (c.news_title.length > 30 ? c.news_title.substring(0, 30) + '...' : c.news_title) : '未知新闻')}</td>
              <td style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(c.content || '')}">${escapeHtml(c.content || '')}</td>
              <td class="time-cell">${c.created_at ? new Date(c.created_at).toLocaleString('zh-CN', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : ''}</td>
              <td>
                <div class="action-btns">
                  <button class="btn-sm btn-sm-del" onclick="deleteAdminComment(${c.id}, this)">
                    <i class="fas fa-trash-alt"></i> 删除
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    wrap.innerHTML = html;
  } catch (e) {
    wrap.innerHTML = '<div class="empty-state">网络错误</div>';
  }
}

async function deleteAdminComment(commentId, btnEl) {
  if (!confirm('确定要删除这条评论吗？')) return;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = '删除中...';
  }
  try {
    const resp = await fetch(`${API_BASE}/api/news/admin/comments/${commentId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const data = await resp.json();
    if (data.code === 200) {
      const row = btnEl?.closest('tr');
      if (row) row.remove();
      showToast('删除成功');
    } else {
      alert(data.msg || '删除失败');
      if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = '<i class="fas fa-trash-alt"></i> 删除'; }
    }
  } catch (e) {
    alert('网络错误');
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = '<i class="fas fa-trash-alt"></i> 删除'; }
  }
}
