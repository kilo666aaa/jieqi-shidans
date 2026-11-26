/* 节气食单 · 节气专属分享卡片 + 分享深链
   - 老师 11-18 意见已删除独立「分享」页面/路由，这里改为节气详情页内的弹层，
     不新增 hash 路由、不进主导航、不改 18 页页面统计口径。
   - 卡片：assets/ink/<id>.jpg 水墨宣纸 + 节气名 / 拼音·季 / t.e / 落款，
     沿用旧分享页的版式与「分享方式」说明。
   - 链接：?sharecode=…&t=<pinyin>#/term/<id>
     sharecode 让公网预览站点能换取访问 Cookie；t= 复用既有统一入口协议设置浏览态；
     #/term/<id> 让好友打开后直达「这个节气的页面」（节气详情页）。
   2026-11-24 */
(function () {
  'use strict';
  window.JQ = window.JQ || {};

  /* 公网预览站点：本地 127.0.0.1 / file:// 打开时，生成的链接仍要能被好友打开。
     ⚠️ 重新发布预览后若域名或 sharecode 变化，只需改这里一处。 */
  var PUBLIC = {
    base: 'https://jieqi-shidan.app.workbuddy.host/',
    code: 'JKQZ6QXJOE'
  };

  /* 本脚本在 app.js 的 boot() 之前执行，此时查询串还没被清理，
     先存下本次访问的 sharecode，供生成链接时使用。 */
  var LIVE_CODE = (function () {
    var m = /[?&]sharecode=([^&]*)/.exec(location.search || '');
    return m ? m[1] : '';
  })();

  function isLocal() {
    var o = location.origin || '';
    return !o || o === 'null' || /^file:/i.test(o) ||
      /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(o);
  }

  JQ.SHARE = JQ.SHARE || {};

  /* 生成某节气的分享绝对链接 */
  JQ.SHARE.link = function (t) {
    var base, code;
    if (isLocal()) {
      base = PUBLIC.base;
      code = PUBLIC.code;
    } else {
      base = location.origin + location.pathname;
      code = LIVE_CODE || PUBLIC.code;
    }
    var q = [];
    if (code) { q.push('sharecode=' + encodeURIComponent(code)); }
    q.push('t=' + encodeURIComponent(t.pinyin || t.id));
    return base + '?' + q.join('&') + '#/term/' + encodeURIComponent(t.id);
  };

  /* 专属卡片 HTML（弹层与后续导出复用同一份） */
  JQ.SHARE.cardHTML = function (t) {
    return '<div class="jq-share-stage" style="background-image:url(\'assets/ink/' + JQ.esc(t.id) + '.jpg?v=20261117.5\')">' +
      '<div class="jq-share-pinyin">' + JQ.esc(t.pinyin) + ' · ' + JQ.esc(t.season) + '季</div>' +
      '<div class="jq-share-name">' + JQ.esc(t.name) + '</div>' +
      '<div class="jq-share-poem">' + JQ.esc(t.e || '') + '</div>' +
      '<div class="jq-share-foot">顺时食 · 不时不食</div>' +
      '</div>';
  };

  /* 只读展示用：在 ? & # 处给浏览器提供换行机会，避免 sharecode 被从中间折断 */
  JQ.SHARE.linkDisplay = function (s) {
    return JQ.esc(s)
      .replace(/\?/g, '<wbr>?')
      .replace(/&amp;/g, '<wbr>&amp;')
      .replace(/#/g, '<wbr>#');
  };

  var root = null;
  var prevOverflow = '';
  var onKey = null;
  var onHash = null;

  JQ.SHARE.close = function () {
    if (!root) { return; }
    if (root.parentNode) { root.parentNode.removeChild(root); }
    root = null;
    document.body.style.overflow = prevOverflow;
    if (onKey) { document.removeEventListener('keydown', onKey); onKey = null; }
    if (onHash) { window.removeEventListener('hashchange', onHash); onHash = null; }
  };

  JQ.SHARE.open = function (t) {
    if (!t) { return; }
    if (root) { JQ.SHARE.close(); }

    var link = JQ.SHARE.link(t);
    var el = document.createElement('div');
    el.className = 'jq-share';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '分享' + t.name + '节气卡片');
    el.innerHTML =
      '<div class="jq-share-panel">' +
        '<header class="jq-share-head">' +
          '<button type="button" class="jq-share-close" id="jq-share-back" aria-label="关闭">‹</button>' +
          '<h1>分享</h1>' +
          '<button type="button" class="jq-share-close" id="jq-share-x" aria-label="关闭" style="font-family:var(--sans);font-size:21px">×</button>' +
        '</header>' +
        '<div class="jq-share-body">' +
          '<div class="card jq-share-card">' +
            JQ.SHARE.cardHTML(t) +
            '<div class="jq-share-hint">好友打开链接即直达「' + JQ.esc(t.name) + '」节气页，无需安装</div>' +
            '<div class="jq-share-url">' + JQ.SHARE.linkDisplay(link) + '</div>' +
          '</div>' +
          '<div class="card jq-share-ways"><h2>分享方式</h2>' +
            '<div class="ing-row"><span>口令直达</span><span class="muted" style="font-size:13.5px">链接带 ?t=' + JQ.esc(t.pinyin || t.id) + '</span></div>' +
            '<div class="ing-row"><span>NFC 碰一碰</span><span class="muted">贴纸写入同链接，免安装</span></div>' +
            '<button class="btn btn-primary btn-block" id="jq-share-copy">复制分享链接</button>' +
          '</div>' +
          '<div style="height:8px"></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);
    root = el;
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    var back = JQ.$('#jq-share-back', el);
    var x = JQ.$('#jq-share-x', el);
    if (back) { back.addEventListener('click', JQ.SHARE.close); }
    if (x) { x.addEventListener('click', JQ.SHARE.close); }
    /* 点击遮罩（弹层自身空白处）关闭 */
    el.addEventListener('click', function (e) { if (e.target === el) { JQ.SHARE.close(); } });
    var copy = JQ.$('#jq-share-copy', el);
    if (copy) {
      copy.addEventListener('click', function () { JQ.copyText(link); });
    }
    onKey = function (e) { if (e.key === 'Escape') { JQ.SHARE.close(); } };
    document.addEventListener('keydown', onKey);
    onHash = function () { JQ.SHARE.close(); };
    window.addEventListener('hashchange', onHash);
  };
})();
