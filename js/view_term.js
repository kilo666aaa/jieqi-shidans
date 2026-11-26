/* 节气食单 · 视图：节气百科（环形节气盘 + 签牌目录 + 详情）
   目录当前节气高亮；详情分区展示民俗与现代营养；未核验标注整理中
   v2：环形时间轴（八节大站）、签牌卡（幽影数字+季色书脊+印章今日）、古籍引用 */
(function () {
  'use strict';
  window.JQ = window.JQ || {};
  JQ.VIEWS = JQ.VIEWS || {};

  var CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四'];
  var MAIN8 = ['立春', '春分', '立夏', '夏至', '立秋', '秋分', '立冬', '冬至'];

  /* 环形节气盘 SVG */
  function ringSVG(curId) {
    var T = JQ.DATA.TERMS, N = T.length, C = 200, R = 164;
    var html = '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="none" stroke="var(--line)"/>' +
      '<circle cx="' + C + '" cy="' + C + '" r="' + (R - 26) + '" fill="none" stroke="var(--line)" stroke-width=".7" stroke-dasharray="2 6"/>' +
      '<circle cx="' + C + '" cy="' + C + '" r="' + (R - 82) + '" fill="var(--card)" stroke="var(--line)"/>';
    T.forEach(function (t, i) {
      var a = (t.seq / N) * Math.PI * 2 - Math.PI / 2; /* 以立春为起点顺时针 */
      var x = C + Math.cos(a) * R, y = C + Math.sin(a) * R;
      var x2 = C + Math.cos(a) * (R - 26), y2 = C + Math.sin(a) * (R - 26);
      var big = MAIN8.indexOf(t.name) >= 0;
      var isCur = t.id === curId;
      html += '<g class="node' + (isCur ? ' on' : '') + '" data-tid="' + t.id + '">' +
        '<line x1="' + x2.toFixed(1) + '" y1="' + y2.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="var(--line)"/>' +
        '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (big ? 5 : 3.4) + '" fill="' + (isCur ? 'var(--seal)' : (t.c || 'var(--green)')) + '" opacity="' + (big ? .92 : .62) + '"/>';
      if (big) {
        var lx = C + Math.cos(a) * (R + 20), ly = C + Math.sin(a) * (R + 20);
        html += '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle" dominant-baseline="middle">' + t.name + '</text>';
      }
      html += '</g>';
    });
    return html;
  }

  function bindTermCardMotion(view) {
    if (document.body.classList.contains('wire')) { return; }
    var hoverMotion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    JQ.$$('.term-grid', view).forEach(function (grid) {
      var pressedCard = null;
      grid.addEventListener('pointerdown', function (event) {
        if (event.pointerType !== 'touch' || !event.isPrimary) { return; }
        pressedCard = event.target.closest('.term-cell');
        if (pressedCard) { pressedCard.classList.add('tc-pressed'); }
      });
      function releasePress(event) {
        if (!pressedCard || event.pointerType !== 'touch' || !event.isPrimary) { return; }
        pressedCard.classList.remove('tc-pressed');
        pressedCard = null;
      }
      grid.addEventListener('pointerup', releasePress);
      grid.addEventListener('pointercancel', releasePress);
      var activeCard = null;
      function resetCard() {
        if (!activeCard) { return; }
        activeCard.style.removeProperty('--term-turn');
        activeCard.style.removeProperty('--term-shift');
        activeCard = null;
      }
      grid.addEventListener('pointermove', function (event) {
        if (event.pointerType !== 'mouse' || !hoverMotion.matches) { return; }
        var card = event.target.closest('.term-cell');
        if (card !== activeCard) {
          resetCard();
          activeCard = card;
        }
        if (!card) { return; }
        var bounds = card.getBoundingClientRect();
        var direction = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
        card.style.setProperty('--term-turn', (direction * 11).toFixed(2) + 'deg');
        card.style.setProperty('--term-shift', (direction * 4).toFixed(2) + '%');
      });
      grid.addEventListener('pointerleave', resetCard);
    });
  }

  JQ.VIEWS.termList = function () {
    var view = JQ.$('#view');
    var cur = JQ.SOLAR.current();
    var curTerm = cur.ok ? cur.term : null;

    /* 环盘中心 */
    var mid = curTerm
      ? JQ.marksSVG(curTerm, { current: true, cls: 'axis-mark' }) + '<div class="i">第' + CN[curTerm.seq - 1] + '气</div><div class="t">' + JQ.esc(curTerm.name) + '</div><div class="d">' + JQ.fmtMD(JQ.DATA.ONSETS[cur.year][curTerm.id] || '') + ' · ' + curTerm.season + '</div>'
      : '<div class="t small">数据整理中</div>';

    /* 高保真展示手绘季名，线框模式展示中文标题。 */
    var grid = '';
    [['春', 'spring'], ['夏', 'summer'], ['秋', 'autumn'], ['冬', 'winter']].forEach(function (season) {
      var s = season[0];
      grid += '<section class="term-season-panel" data-season="' + s + '" aria-label="' + s + '季">' +
        '<h2 class="season-title"><img class="season-lettering" src="assets/seasonal/lettering/' + season[1] +
        '.webp" alt="' + s + '" width="67" height="47"><span class="zi">' + s + '</span></h2><div class="term-grid">';
      JQ.DATA.TERMS.filter(function (t) { return t.season === s; }).forEach(function (t) {
        grid += '<a class="term-cell" href="#/term/' + t.id + '">' +
          '<img class="tc-art" src="assets/seasonal/art/' + t.id + '.webp?v=20261124.2" alt="" loading="lazy" decoding="async">' +
          '<div class="tc-name">' + JQ.esc(t.name) + '</div></a>';
      });
      grid += '</div></section>';
    });

    view.innerHTML = JQ.HEADER('节气百科',
        '<button class="hdr-icon" id="term-cal" aria-label="回到当前节气">' +
        '<img class="png-ico" src="assets/icons/calendar-on.png" alt="" aria-hidden="true"></button>' +
        JQ.hdrTools('term-search', 'term-gear')) +
      JQ.SEARCH.html() +
      '<div class="wrap term-atlas" data-reveal>' + grid +
      '</div>';

    bindTermCardMotion(view);

    /* 顶栏：节气切换（回当前节气）+ 搜索 + 设置 */
    JQ.$('#term-cal').addEventListener('click', function () {
      if (cur.ok && cur.term) { location.hash = '#/term/' + cur.term.id; }
      else { JQ.toast(cur.reason || '当前交节数据不可用', 'err'); }
    });
    JQ.SEARCH.bind(JQ.$('#term-search'));
    JQ.$('#term-gear').addEventListener('click', function () {
      location.hash = '#/me/settings';
    });
  };

  JQ.VIEWS.termDetail = function (tid) {
    var view = JQ.$('#view');
    var t = JQ.DATA.termById(tid);
    if (!t) {
      view.innerHTML = JQ.HEADER('节气详情', '', true) +
        '<div class="wrap"><div class="card state-box"><div class="big">🗓</div><div>没有找到该节气。</div>' +
        '<a class="btn btn-primary" href="#/term">回节气百科</a></div></div>';
      return;
    }

    /* 该节气在各覆盖年份的交节时刻 */
    var onsetRows = '';
    Object.keys(JQ.DATA.ONSETS).forEach(function (y) {
      var str = JQ.DATA.ONSETS[y][t.id];
      if (str) {
        onsetRows += '<div class="ing-row"><span>' + y + ' 年</span><span class="muted">' +
          JQ.fmtMD(str) + ' ' + JQ.fmtTime(str) + '</span></div>';
      }
    });

    var isFav = JQ.FAV.isFav('term', t.id);
    /* 相邻节气（环绕：冬至→立春） */
    var tIdx = t.seq - 1;
    var prevT = JQ.DATA.TERMS[(tIdx + 23) % 24];
    var nextT = JQ.DATA.TERMS[(tIdx + 1) % 24];
    var hou = t.hou.map(function (h, i) {
      var ex = t.houEx ? t.houEx[i] : '';
      return '<div class="hou-row"><div class="hou-i">' + ['初', '二', '三'][i] + '</div>' +
        '<div style="align-self:center;min-width:0"><div class="serif" style="font-size:16.5px;letter-spacing:.06em">' + JQ.esc(h) + '</div>' +
        (ex ? '<div class="small muted">' + JQ.esc(ex) + '</div>' : '') + '</div></div>';
    }).join('');

    JQ.ROUTER.paintTerm(t);
    view.innerHTML =
      JQ.HEADER(t.name + ' · 节气详情',
        '<button type="button" class="share-trigger" id="share-btn" aria-label="分享' + JQ.esc(t.name) + '节气卡片" title="分享">' +
        '<img class="share-ico" src="assets/icons/share-on.svg?v=20261124.25" alt="" aria-hidden="true"></button>' +
        '<button type="button" class="fav-star-btn' + (isFav ? ' is-fav' : '') + '" id="fav-btn" aria-label="' + (isFav ? '取消收藏' : '收藏') + '" aria-pressed="' + (isFav ? 'true' : 'false') + '" title="' + (isFav ? '取消收藏' : '收藏') + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.83 5.74 6.34.92-4.59 4.47 1.08 6.32L12 17.27l-5.66 2.98 1.08-6.32-4.59-4.47 6.34-.92L12 2.8z"/></svg></button>',
        true) +
      '<div class="wrap term-paper">' +
      '<div class="term-paper-content" style="--c1:' + (t.c || 'var(--green)') + '">' +

      '<div class="home-hero" style="padding-top:16px;background-image:url(\'assets/ink/' + t.id + '.jpg?v=20261117.5\')">' +
      '<div class="hero-kicker">第' + CN[t.seq - 1] + '气 · ' + JQ.esc(t.season) + '季</div>' +
      '<h2 class="hero-name" style="font-size:56px">' + JQ.esc(t.name) + '</h2>' +
      '<div class="hero-poem">' + JQ.esc(t.e || '') + '</div>' +
      '</div>' +

      '<div class="card" data-reveal><h2>节气释义</h2>' +
      (t.mean ? '<div style="font-size:15px;line-height:1.95">' + JQ.esc(t.mean) + '</div>' : '<div class="muted small">整理中</div>') +
      (t.klass ? '<hr class="divider"><div class="klass-quote">' + JQ.esc(t.klass) + '</div>' : '') +
      '</div>' +

      '<div class="card" data-reveal><h2>物候三候</h2>' + hou + '</div>' +

      (JQ.SEASONAL ? JQ.SEASONAL.card(t) : '') +

      '<div class="card" data-reveal><div class="zone-title">传统民俗</div>' +
      '<div style="font-size:15px;line-height:1.9">' + JQ.esc(t.food) + '</div>' +
      '<div class="zone-title">宜食方向</div>' +
      '<div style="font-size:15px;line-height:1.9">' + JQ.esc(t.yi) + '</div>' +
      (t.poem
        ? '<div class="zone-title">诗词</div><div class="poem">' + JQ.esc(t.poem.text) +
        '<div class="small muted" style="margin-top:4px;letter-spacing:.1em">—— ' + JQ.esc(t.poem.from) + '</div></div>'
        : '<div class="zone-title">诗词</div><div class="muted small" style="padding:10px 0">📜 诗词整理中，上线前须经核验。</div>') +
      '</div>' +

      '<div class="card" data-reveal><div class="zone-title warm">现代营养视角（与民俗分区）</div>' +
      '<div style="font-size:15px;line-height:1.9">' + JQ.esc(t.nutrition) + '</div>' +
      (t.ju ? '<hr class="divider"><div class="small" style="color:var(--ink2)"><b>起居参考：</b>' + JQ.esc(t.ju) + '</div>' : '') +
      '</div>' +

      (JQ.TCM ? JQ.TCM.card(t) : '') +

      '<div class="card" data-reveal><h2>历年交节时刻（北京时间）</h2>' + onsetRows + '</div>' +

      '</div>' +
      '<button class="btn btn-primary btn-block" id="go-menu">查看「' + JQ.esc(t.name) + '」食单</button>' +
      '<div class="term-nav" data-reveal aria-label="相邻节气导航">' +
      '<a class="tn-item" href="#/term/' + prevT.id + '"><span class="tn-arrow" aria-hidden="true">←</span>' +
      '<span><small>上一气</small><b>' + JQ.esc(prevT.name) + '</b></span></a>' +
      '<a class="tn-center" href="#/term" aria-label="回节气环形盘">环</a>' +
      '<a class="tn-item r" href="#/term/' + nextT.id + '"><span class="tn-arrow" aria-hidden="true">→</span>' +
      '<span><small>下一气</small><b>' + JQ.esc(nextT.name) + '</b></span></a>' +
      '</div>' +
      '<div style="height:12px"></div>' +
      '</div>';

    JQ.$('#fav-btn').addEventListener('click', function () {
      JQ.FAV.toggle('term', t.id, { title: t.name + ' · 节气知识', sub: t.food });
      JQ.VIEWS.termDetail(tid);
    });

    /* 右上角分享按键：弹出该节气专属卡片，链接可直达本节气详情页 */
    var shareBtn = JQ.$('#share-btn');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        if (JQ.SHARE && JQ.SHARE.open) { JQ.SHARE.open(t); }
        else { JQ.toast('分享功能未加载', 'err'); }
      });
    }

    JQ.$('#go-menu').addEventListener('click', function () {
      JQ.SOLAR.browseTerm = t.id;
      location.hash = '#/home';
    });

    /* 重绘后重新激活滚动显现（收藏操作会触发整页重绘） */
    if (JQ.SEASONAL && JQ.SEASONAL.mount) { JQ.SEASONAL.mount(view); }
    if (JQ.ROUTER && JQ.ROUTER.observeReveals) { JQ.ROUTER.observeReveals(); }
  };
})();
