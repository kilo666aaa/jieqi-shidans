/* 节气食单 · AI 问答适配层（DeepSeek，OpenAI 兼容协议）
   安全规则（对应需求定稿五(五)）：
   - API 密钥只保存在用户本机浏览器（localStorage），绝不写入前端代码或仓库
   - 不向模型发送任何用户身份信息（无手机号/昵称/账号）
   - 请求频率限制 + 输入长度限制；加载/停止/超时/失败/空回答/重试状态齐全
   - 回答完整生成后做成分与风险校验；医疗边界问题输出服务边界声明
   - 供应商未配置时状态为「未接通」，如实提示，不伪造答案 */
(function () {
  'use strict';
  window.JQ = window.JQ || {};

  var AI = {};
  JQ.AI = AI;

  AI.DEFAULT_CFG = { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: '' };
  AI.MIN_INTERVAL = 3000;   // 两次请求最小间隔（频率限制）
  AI.MAX_INPUT = 500;       // 单次输入最大字符
  AI.TIMEOUT = 60000;       // 超时
  AI.MAX_HISTORY = 6;       // 携带的对话历史轮数

  /* ★ 团队共享接入（可选）：部署 deploy/cloudflare-worker.js 后，把代理地址填到这里。
     填好后所有访问者打开即已接通（无需各自配置密钥）；
     密钥只存在代理服务端的环境变量里，不会出现在前端代码中（符合需求定稿的安全规则）。
     例：AI.TEAM_PROXY_URL = 'https://jieqi-ai.你的子域.workers.dev';
     个人密钥（设置页填写）优先于团队代理。 */
  AI.TEAM_PROXY_URL = 'https://shunshishi-ai.2011267628.workers.dev';

  /* ★ 云服务免密钥接入（默认通道）：密钥保存在 WorkBuddy 云服务端，前端只带 publishableKey。
     开通云服务后由控制台返回的 publicConfig 填写；填好即全体访问者打开即已接通，
     个人密钥（设置页填写）优先于云端通道。 */
  AI.CLOUD = {
    endpoint: 'https://jieqi-shidan-36422.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_DZb3umeEI4P8uHYhbp3wIa_jAneCcwR8KD43vuqxidWGtvKbeTkOB2h'
  };

  var cloudClient = null;
  var cloudModelId = '';

  /* 云客户端（懒初始化，SDK 未加载时返回 null） */
  AI.cloud = function () {
    if (AI.TEAM_PROXY_URL || !AI.CLOUD || !AI.CLOUD.endpoint) { return null; }
    var W = window.WorkBuddyCloud;
    if (!W || !W.createWorkBuddyCloud) { return null; }
    if (!cloudClient) {
      cloudClient = W.createWorkBuddyCloud({
        endpoint: AI.CLOUD.endpoint,
        oauthRelayBaseUrl: AI.CLOUD.oauthRelayBaseUrl,
        publishableKey: AI.CLOUD.publishableKey
      });
    }
    return cloudClient;
  };

  /* 取云端可用模型（缓存首个可选模型） */
  AI.cloudModel = function () {
    var c = AI.cloud();
    if (!c) { return Promise.resolve(''); }
    if (cloudModelId) { return Promise.resolve(cloudModelId); }
    return c.llm.models.list().then(function (list) {
      var pick = (list || []).filter(function (m) { return m.disabled !== true; })[0];
      cloudModelId = pick ? pick.id : '';
      return cloudModelId;
    }).catch(function () { return ''; });
  };

  var lastCallTs = 0;

  AI.cfg = function () {
    var saved = JQ.STORE.get(JQ.STORE.KEYS.AI_CFG, null);
    var c = { baseUrl: AI.DEFAULT_CFG.baseUrl, model: AI.DEFAULT_CFG.model, apiKey: '' };
    if (saved) {
      if (saved.baseUrl) { c.baseUrl = saved.baseUrl; }
      if (saved.model) { c.model = saved.model; }
      if (saved.apiKey) { c.apiKey = saved.apiKey; }
    }
    return c;
  };
  AI.saveCfg = function (cfg) {
    var ok = JQ.STORE.set(JQ.STORE.KEYS.AI_CFG, cfg);
    if (!ok) { JQ.toast('AI 配置保存失败：本机存储不可用', 'err'); }
    return ok;
  };
  /* 接入状态：personal=个人密钥（本机）/ cloud=云服务免密钥 / team=团队代理 / none=未接通 */
  AI.status = function () {
    var c = AI.cfg();
    if (c.apiKey) { return { ready: true, mode: 'personal', cfg: c }; }
    if (AI.cloud()) { return { ready: true, mode: 'cloud', cfg: c }; }
    if (AI.TEAM_PROXY_URL) { return { ready: true, mode: 'team', cfg: c }; }
    return { ready: false, mode: 'none', cfg: c };
  };

  /* ---------- 上下文组装（不含身份信息） ---------- */
  AI.buildContext = function () {
    var parts = [];
    var disp = JQ.SOLAR.displayTerm();
    if (disp.term) {
      parts.push('当前节气：' + disp.term.name + '（宜食方向：' + disp.term.yi + '）');
      var knowledge = JQ.SEASONAL && JQ.SEASONAL.data && JQ.SEASONAL.data[disp.term.id];
      if (knowledge) {
        parts.push('资料审核状态：' + knowledge.review + ' 以下为资料概括，不得称为逐项审核通过。');
        parts.push('传统中医食养观念（文化参考，不代表已证实疗效）：' + knowledge.tcm);
        parts.push('日常饮食与生活建议（与传统理论分开表述）：' + (knowledge.modern || '') + ' ' + knowledge.daily);
        parts.push('资料来源（仅支持其对应条目，不得扩写成诊断或处方）：' +
          (knowledge.sources || []).map(function (s) {
            return (s.title || '参考资料') + '：' + (s.url || s.href || s) + '；支持范围：' + (s.scope || '范围未提供，不能扩展归因');
          }).join('\n'));
      }
    }
    if (JQ.CHAT.contextRecipe) {
      var r = JQ.DATA.recipeById(JQ.CHAT.contextRecipe);
      if (r) {
        parts.push('用户正在查看菜谱：' + r.name + '（食材：' +
          r.ing.map(function (i) { return i[0]; }).join('、') + '；过敏成分标注：' +
          (r.allergens.length ? r.allergens.map(function (a) { return JQ.DATA.ALLERGEN_NAMES[a]; }).join('、') : '无') + '）');
      }
    }
    var prefs = JQ.PREFS.get();
    if (prefs.provided) {
      var seg = [];
      if (prefs.allergens.length) { seg.push('过敏硬限制（任何推荐绝对不可包含）：' + JQ.PREFS.allergenLabels(prefs).join('、')); }
      if (prefs.allergenUnsure) { seg.push('用户对过敏原不确定，回答需提醒查看成分'); }
      if (prefs.spicy != null) { seg.push('辣度偏好：' + JQ.PREFS.SPICY_OPTIONS[prefs.spicy]); }
      if (prefs.salt != null) { seg.push('咸淡偏好：' + JQ.PREFS.SALT_OPTIONS[prefs.salt]); }
      if (prefs.sweet != null) { seg.push('甜度偏好：' + JQ.PREFS.SWEET_OPTIONS[prefs.sweet]); }
      if (prefs.scene) {
        var sc = JQ.PREFS.SCENE_OPTIONS.filter(function (o) { return o.id === prefs.scene; })[0];
        if (sc) { seg.push('就餐场景：' + sc.label); }
      }
      if (seg.length) { parts.push(seg.join('；')); }
    } else {
      parts.push('用户未提供过敏信息：不可默认其无过敏，回答中需提醒核对食材成分。');
    }
    return parts.join('\n');
  };

  AI.SYSTEM_PROMPT = function () {
    return [
      '你是「节气食单」的节气食养助手，围绕二十四节气的时令饮食、食材替换、家常做法与食俗文化回答问题。文化锚点：《论语·乡党》「不时，不食」。',
      '回答结构：先给【建议】，再给【原因】，最后给【可执行做法或替代方案】。语言简洁，适合手机阅读。',
      '严格边界：',
      '1) 只能引用对话上下文中实际提供的节气与菜谱知识，不得编造民俗出处、诗句或文献；不确定就明确说明该说法依据不足，不得使用「待核验」「演示数据」等字样。',
      '2) 用户的过敏硬限制绝对不可违反：推荐任何菜或食材替换时，必须完全排除用户过敏列表中的食物及含其成分的菜品。',
      '3) 涉及治疗、疾病、用药、孕妇婴幼儿等特殊人群时：说明本服务不提供医疗建议，建议咨询医生或注册营养师，不作任何疗效承诺，不推荐具体药物。',
      '4) 传统食俗、中医食养理论与现代营养信息分开表述，不得把民俗说成功效（如「吃 X 治 Y」），不通过简短问答判定中医体质、不进行辨证开方或推荐药膳处方。',
      '5) 不讨论与节气饮食无关的话题，礼貌拉回。'
    ].join('\n');
  };

  /* ---------- 医疗边界识别 ---------- */
  AI.MEDICAL_KEYS = ['疗效', '治疗', '治病', '治好', '吃药', '服药', '药物', '疾病', '糖尿病', '高血压',
    '痛风', '癌症', '肿瘤', '孕妇', '怀孕', '哺乳', '月子', '婴儿', '宝宝能', '宝宝可', '减肥药', '肝病', '肾病'];
  AI.isMedical = function (text) {
    return AI.MEDICAL_KEYS.some(function (k) { return text.indexOf(k) >= 0; });
  };
  AI.MEDICAL_NOTE = '⚠️ 服务边界：节气食单提供的是时令饮食文化参考，不构成医疗建议。涉及治疗、用药或特殊人群（孕期、哺乳期、婴幼儿、慢性病等），请咨询医生或注册营养师，本回答不作任何疗效承诺。';

  /* ---------- 过敏成分校验（答案完整生成后执行） ---------- */
  AI.ALLERGEN_KEYWORDS = {
    fish: ['鱼', '鲈', '鳝', '鳕', '带鱼', '鱿鱼'],
    seafood: ['虾', '蟹', '贝', '蛤', '螺', '蚝', '海米', '扇贝'],
    egg: ['蛋'],
    dairy: ['奶', '奶酪', '黄油', '乳制品'],
    gluten: ['面', '麦', '面粉', '饺子皮', '馄饨皮', '面包'],
    soy: ['豆腐', '豆干', '香干', '豆豉', '酱油', '毛豆', '豆浆'],
    peanut: ['花生', '麻酱'],
    nut: ['栗', '核桃', '腰果', '杏仁', '白果', '松子', '瓜子', '八宝'],
    sesame: ['芝麻', '香油', '麻油']
  };
  /* 返回 {conflicts:[{allergen,keyword}]}；命中则该答案未通过校验，须附警示而非直接采纳 */
  AI.validate = function (answerText) {
    var prefs = JQ.PREFS.get();
    var conflicts = [];
    if (!prefs.allergens.length) { return { conflicts: conflicts }; }
    prefs.allergens.forEach(function (a) {
      var kws = AI.ALLERGEN_KEYWORDS[a] || [];
      kws.forEach(function (kw) {
        if (answerText.indexOf(kw) >= 0) {
          conflicts.push({ allergen: a, keyword: kw });
        }
      });
    });
    return { conflicts: conflicts };
  };

  /* ---------- 会话消息 ---------- */
  AI.messagesFor = function (question) {
    var msgs = [{ role: 'system', content: AI.SYSTEM_PROMPT() + '\n\n【用户上下文（非身份信息）】\n' + AI.buildContext() }];
    var hist = JQ.CHAT.messages.slice(-AI.MAX_HISTORY * 2)
      .filter(function (m) { return m.role === 'user' || m.role === 'assistant'; })
      .map(function (m) { return { role: m.role, content: m.text }; });
    return msgs.concat(hist, [{ role: 'user', content: question }]);
  };

  /* ---------- 调用（流式） ----------
     ask(question, {onDelta(text), onDone({ok,text,error,empty,conflicts,medical}), signal})
     错误类型：rate | length | unconfigured | network | timeout | abort | http | empty */
  AI.ask = function (question, handlers) {
    var cfg = AI.cfg();
    /* 同步失败也走异步回调，避免占位渲染竞态 */
    function failNow(err) {
      setTimeout(function () { handlers.onDone(err); }, 0);
    }
    var useTeam = !cfg.apiKey && !!AI.TEAM_PROXY_URL;
    var useCloud = !cfg.apiKey && !!AI.cloud();
    if (!cfg.apiKey && !useCloud && !AI.TEAM_PROXY_URL) {
      failNow({ ok: false, error: 'unconfigured' });
      return null;
    }
    if (!question || !question.trim()) {
      failNow({ ok: false, error: 'empty-input' });
      return null;
    }
    if (question.length > AI.MAX_INPUT) {
      failNow({ ok: false, error: 'length', max: AI.MAX_INPUT });
      return null;
    }
    var now = Date.now();
    if (now - lastCallTs < AI.MIN_INTERVAL) {
      failNow({ ok: false, error: 'rate', waitMs: AI.MIN_INTERVAL - (now - lastCallTs) });
      return null;
    }
    lastCallTs = now;

    /* ---- 云端免密钥通道（SDK 流式） ---- */
    if (useCloud) {
      return AI._askCloud(question, handlers);
    }

    var ctrl = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, AI.TIMEOUT);

    var url = (useTeam ? AI.TEAM_PROXY_URL.replace(/\/+$/, '') : cfg.baseUrl.replace(/\/+$/, '')) + '/chat/completions';
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        /* 团队模式下发占位令牌，代理会用服务端密钥替换 */
        'Authorization': 'Bearer ' + (useTeam ? 'team-proxy' : cfg.apiKey)
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: AI.messagesFor(question),
        stream: true,
        max_tokens: 900,
        temperature: 0.6
      }),
      signal: ctrl.signal
    }).then(function (resp) {
      if (!resp.ok) {
        return resp.text().then(function (t) {
          var msg = t;
          try { msg = (JSON.parse(t).error || {}).message || t; } catch (e) { /* 原样 */ }
          throw { type: 'http', status: resp.status, message: String(msg).slice(0, 200) };
        });
      }
      var reader = resp.body.getReader();
      var decoder = new TextDecoder('utf-8');
      var buf = '';
      var full = '';
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) { return full; }
          buf += decoder.decode(r.value, { stream: true });
          var lines = buf.split('\n');
          buf = lines.pop();
          lines.forEach(function (line) {
            var s = line.trim();
            if (s.indexOf('data:') !== 0) { return; }
            var payload = s.slice(5).trim();
            if (payload === '[DONE]') { return; }
            try {
              var j = JSON.parse(payload);
              var delta = j.choices && j.choices[0] && j.choices[0].delta;
              if (delta && delta.content) {
                full += delta.content;
                if (handlers.onDelta) { handlers.onDelta(full); }
              }
            } catch (e) { /* 忽略无法解析的分片 */ }
          });
          return pump();
        });
      }
      return pump();
    }).then(function (full) {
      clearTimeout(timer);
      if (!full || !full.trim()) {
        handlers.onDone({ ok: false, error: 'empty' });
        return;
      }
      var medical = AI.isMedical(question) || AI.isMedical(full);
      var v = AI.validate(full);
      handlers.onDone({ ok: true, text: full, medical: medical, conflicts: v.conflicts });
    }).catch(function (err) {
      clearTimeout(timer);
      if (err && err.type === 'http') {
        handlers.onDone({ ok: false, error: 'http', status: err.status, message: err.message });
        return;
      }
      if (ctrl.signal.aborted) {
        handlers.onDone({ ok: false, error: timedOut ? 'timeout' : 'abort' });
        return;
      }
      handlers.onDone({ ok: false, error: 'network', message: err && err.message ? String(err.message).slice(0, 160) : '' });
    });

    return ctrl;
  };

  /* ---------- 云端免密钥通道（流式） ----------
     与个人密钥通道返回同样的 {onDelta, onDone} 契约与错误类型 */
  AI._askCloud = function (question, handlers) {
    var ctrl = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, AI.TIMEOUT);
    var full = '';

    (async function () {
      try {
        var model = await AI.cloudModel();
        if (!model) {
          clearTimeout(timer);
          handlers.onDone({ ok: false, error: 'http', status: 0, message: '云端暂无可用模型' });
          return;
        }
        var stream = AI.cloud().llm.chat.completions.create({
          model: model,
          messages: AI.messagesFor(question),
          stream: true,
          stream_options: { include_usage: true },
          temperature: 0.6,
          signal: ctrl.signal
        });
        for await (var chunk of stream) {
          var choice = chunk && chunk.choices && chunk.choices[0];
          var delta = choice && choice.delta;
          if (delta && delta.content) {
            full += delta.content;
            if (handlers.onDelta) { handlers.onDelta(full); }
          }
        }
        clearTimeout(timer);
        if (!full || !full.trim()) {
          handlers.onDone({ ok: false, error: 'empty' });
          return;
        }
        var medical = AI.isMedical(question) || AI.isMedical(full);
        var v = AI.validate(full);
        handlers.onDone({ ok: true, text: full, medical: medical, conflicts: v.conflicts });
      } catch (err) {
        clearTimeout(timer);
        if (ctrl.signal.aborted) {
          handlers.onDone({ ok: false, error: timedOut ? 'timeout' : 'abort' });
          return;
        }
        var code = (err && err.error && err.error.code) || '';
        if (code.indexOf('quota_') === 0) {
          handlers.onDone({ ok: false, error: 'rate' });
          return;
        }
        if (code.indexOf('auth_') === 0) {
          handlers.onDone({ ok: false, error: 'http', status: 403, message: '云端未授权（来源校验失败）' });
          return;
        }
        handlers.onDone({
          ok: false, error: 'network',
          message: (err && err.message) ? String(err.message).slice(0, 160) : '云端调用失败'
        });
      }
    })();

    return ctrl;
  };

  /* 连接测试（设置页用）：优先测个人密钥，填了团队代理时使用代理，否则检查云端 */
  AI.test = function () {
    var cfg = AI.cfg();
    if (cfg.apiKey) {
      return fetch(cfg.baseUrl.replace(/\/+$/, '') + '/models', {
        headers: { 'Authorization': 'Bearer ' + cfg.apiKey }
      }).then(function (r) {
        if (r.ok) { return { ok: true, mode: 'personal' }; }
        return { ok: false, message: '服务返回 ' + r.status + '（密钥无效或无权限）' };
      }).catch(function (e) {
        return { ok: false, message: '网络失败：' + (e && e.message ? e.message : '无法连接') };
      });
    }
    if (AI.cloud()) {
      return AI.cloudModel().then(function (m) {
        if (m) { return { ok: true, mode: 'cloud', model: m }; }
        return { ok: false, message: '云端服务已连通，但暂无可用模型' };
      }).catch(function (e) {
        return { ok: false, message: '云端服务无法连接：' + (e && e.message ? e.message : '') };
      });
    }
    if (AI.TEAM_PROXY_URL) {
      return fetch(AI.TEAM_PROXY_URL.replace(/\/+$/, '') + '/models', {
        headers: { 'Authorization': 'Bearer team-proxy' }
      }).then(function (r) {
        if (r.ok) { return { ok: true, mode: 'team' }; }
        return { ok: false, message: '团队服务返回 ' + r.status + '（请核对代理环境变量 DEEPSEEK_API_KEY 与 SITE_ORIGIN）' };
      }).catch(function (e) {
        return { ok: false, message: '团队服务无法连接：' + (e && e.message ? e.message : '') + '（若网络无法访问 workers.dev，请改用个人密钥模式）' };
      });
    }
    return Promise.resolve({ ok: false, message: '未配置：填入 API Key，或由部署者在 js/ai.js 配置团队代理' });
  };
})();
