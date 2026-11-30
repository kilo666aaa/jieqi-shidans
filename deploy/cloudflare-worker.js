const UPSTREAM = 'https://api.deepseek.com';
const MODEL = 'deepseek-flash';
const MAX_BODY_BYTES = 24_576;
const MAX_MESSAGE_CHARS = 12_000;

async function readJson(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    bytes += value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = !!origin && origin === env.SITE_ORIGIN;
    const headers = new Headers({ 'Vary': 'Origin', 'Cache-Control': 'no-store' });
    if (allowed) headers.set('Access-Control-Allow-Origin', origin);
    function error(status, message) {
      return Response.json({ error: { message } }, { status, headers });
    }

    if (!allowed) return error(403, '来源不被允许');
    const path = new URL(request.url).pathname;
    const method = path === '/models' ? 'GET' : path === '/chat/completions' ? 'POST' : null;
    if (!method) return error(404, '接口不存在');
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', method);
      headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== method) return error(405, '请求方法不支持');
    if (!env.DEEPSEEK_API_KEY || !env.VISITOR_LIMIT || !env.SERVICE_LIMIT) {
      return error(503, '问答服务尚未配置');
    }

    let messages;
    if (method === 'POST') {
      let payload;
      try { payload = await readJson(request); } catch { return error(400, '请求格式不正确'); }
      messages = payload?.messages;
      const roles = ['system', 'user', 'assistant'];
      if (!Array.isArray(messages) || messages.length < 1 || messages.length > 15 ||
          messages.some(m => !roles.includes(m?.role) || typeof m?.content !== 'string') ||
          messages.at(-1).role !== 'user' || messages.at(-1).content.length > 500 ||
          messages.reduce((sum, m) => sum + m.content.length, 0) > MAX_MESSAGE_CHARS) {
        return error(400, '对话格式不支持或内容过长');
      }
    }

    try {
      const visitor = await env.VISITOR_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!visitor.success) return error(429, '提问过于频繁，请稍后再试');
      const service = await env.SERVICE_LIMIT.limit({ key: 'public' });
      if (!service.success) return error(429, '试玩问答繁忙，请稍后再试');

      const upstream = await fetch(UPSTREAM + path, {
        method,
        redirect: 'manual',
        signal: AbortSignal.timeout(55_000),
        headers: {
          'Authorization': 'Bearer ' + env.DEEPSEEK_API_KEY,
          'Content-Type': 'application/json'
        },
        body: messages ? JSON.stringify({
          model: MODEL,
          messages: messages.map(({ role, content }) => ({ role, content })),
          thinking: { type: 'disabled' },
          stream: true,
          max_tokens: 900,
          temperature: 0.6
        }) : undefined
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        console.warn('DeepSeek response status:', upstream.status);
        return upstream.status === 429 ? error(429, '问答服务繁忙') : error(502, '模型服务暂不可用');
      }
      headers.set('Content-Type', method === 'POST' ? 'text/event-stream' : 'application/json');
      return new Response(upstream.body, { headers });
    } catch (cause) {
      console.warn('Worker request failed:', cause.name);
      return error(502, '问答服务连接失败');
    }
  }
};
