/* 节气食单 · Hash 路由器
   静态托管下刷新/直达不 404；返回键行为可预期（详情返回列表、百科回原位） */
(function () {
  'use strict';
  window.JQ = window.JQ || {};

  var R = {};
  JQ.ROUTER = R;

  /* 各路由滚动位置记忆（#/term 列表等） */
  var scrollMem = {};
  var onsetTimer;

  R.paintTerm = function (term) {
    var view = JQ.$('#view');
    var art = term.id === 'xiaoxue'
      ? 'assets/ink/xiaoxue.jpg?v=20261117.5'
      : 'assets/seasonal/art/' + term.id + '.webp?v=20261124.2';
    view.dataset.illustratedTerm = term.id;
    view.style.setProperty('--term-art', 'url("' + new URL(art, document.baseURI).href + '")');
  };

  function refreshTermAtOnset() {
    clearTimeout(onsetTimer);
    var view = JQ.$('#view');
    if (document.hidden || document.body.dataset.page !== 'home' || JQ.SOLAR.browseTerm || !view) { return; }
    var current = JQ.SOLAR.current();
    if (!current.ok) { return; }
    if (view.dataset.illustratedTerm !== current.term.id) {
      R.dispatch();
    } else if (current.next) {
      onsetTimer = setTimeout(refreshTermAtOnset, Math.max(50, current.next.ts - Date.now() + 50));
    }
  }

  document.addEventListener('visibilitychange', refreshTermAtOnset);

  R.go = function (hash) {
    if (location.hash === hash) {
      R.dispatch();
    } else {
      location.hash = hash;
    }
  };

  /* 页头组件：title / 右侧动作 html / 是否显示返回 */
  JQ.HEADER = function (title, rightHtml, showBack) {
    return '<header class="pagehead">' +
      (showBack
        ? '<button class="back" id="hdr-back" aria-label="返回">‹</button>'
        : '<button class="back" style="visibility:hidden" tabindex="-1" aria-hidden="true">‹</button>') +
      '<h1>' + title + '</h1>' +
      '<div class="hact">' + (rightHtml || '') + '</div>' +
      '</header>';
  };

  var TAB_OF = {
    home: 'home', ask: 'ask', term: 'term', 'term-detail': 'term',
    me: 'me', pref: 'me', fav: 'me', checkin: 'me', settings: 'me'
  };

  function setTab(name) {
    JQ.$$('#tabbar .tab').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-tab') === name);
    });
  }

  R.dispatch = function () {
    var prev = JQ.$('#view');
    if (prev) {
      scrollMem[R._currentPath || ''] = window.scrollY;
      delete prev.dataset.illustratedTerm;
      prev.style.removeProperty('--term-art');
    }

    /* 场景组件随路由销毁（粒子/图解各持全局监听或补间） */
    if (JQ.LOGIN_SCENE && JQ.LOGIN_SCENE.dispose) { JQ.LOGIN_SCENE.dispose(); }
    if (JQ.SEASONAL && JQ.SEASONAL.dispose) { JQ.SEASONAL.dispose(); }
    if (JQ.ASK_PAGE) { JQ.ASK_PAGE.dispose(); }   /* AI 问答页：WebGL 形象随路由销毁 */
    if (JQ.HOVER && JQ.HOVER.dispose) { JQ.HOVER.dispose(); } /* 悬停特效随路由销毁 */

    var hash = location.hash || '#/home';
    var path = hash.replace(/^#\/?/, '');
    var seg = path.split('?')[0].split('/').filter(Boolean);
    R._currentPath = seg.join('/');
    document.body.setAttribute('data-page', seg[0] || 'home');
    document.body.setAttribute('data-auth', String(seg[0] === 'login' || seg[0] === 'register'));

    var tab = 'home';
    if (!seg.length) { tab = 'home'; JQ.VIEWS.home(); }
    else if (seg[0] === 'home') { tab = 'home'; JQ.VIEWS.home(); }
    else if (seg[0] === 'recipe' && seg[1]) { tab = 'home'; JQ.VIEWS.recipe(seg[1]); }
    else if (seg[0] === 'term' && seg[1]) { tab = 'term'; JQ.VIEWS.termDetail(seg[1]); }
    else if (seg[0] === 'term') { tab = 'term'; JQ.VIEWS.termList(); }
    else if (seg[0] === 'ask') { tab = 'ask'; JQ.VIEWS.ask(); }
    else if (seg[0] === 'me' && seg[1] === 'pref') { tab = 'me'; JQ.VIEWS.pref(); }
    else if (seg[0] === 'me' && seg[1] === 'fav') { tab = 'me'; JQ.VIEWS.fav(seg[2] || 'recipe'); }
    else if (seg[0] === 'me' && seg[1] === 'checkin') { tab = 'me'; JQ.VIEWS.checkin(); }
    else if (seg[0] === 'me' && seg[1] === 'settings') { tab = 'me'; JQ.VIEWS.settings(); }
    else if (seg[0] === 'me') { tab = 'me'; JQ.VIEWS.me(); }
    else if (seg[0] === 'login') { tab = ''; JQ.VIEWS.login(); }
    else if (seg[0] === 'register') { tab = ''; JQ.VIEWS.register(); }
    else if (seg[0] === 'onboard') { tab = ''; JQ.VIEWS.onboard(); }
    else if (seg[0] === 'about') { tab = 'me'; JQ.VIEWS.about(); }
    else if (seg[0] === 'disclaimer') { tab = 'me'; JQ.VIEWS.disclaimer(); }
    else if (seg[0] === 'data') { tab = 'me'; JQ.VIEWS.data(); }
    else { tab = ''; JQ.VIEWS.notFound(seg.join('/')); }

    setTab(tab);
    window.scrollTo(0, scrollMem[R._currentPath] || 0);
    if (path === 'me?footprints') {
      var footprints = JQ.$('.me-footprints');
      footprints.focus({ preventScroll: true });
      footprints.scrollIntoView({ block: 'start' });
    }

    /* 季节主题 + 路由入场动画 */
    var disp0 = JQ.SOLAR.displayTerm();
    if (disp0.term) { document.body.setAttribute('data-season', disp0.term.season); }
    var vEl = JQ.$('#view');
    if (vEl) {
      vEl.classList.remove('vin');
      void vEl.offsetWidth; /* 重启动画 */
      vEl.classList.add('vin');
    }
    R.observeReveals();
    refreshTermAtOnset();

    /* 返回按钮：优先历史返回（保留列表滚动位置），无历史则回上级 */
    var back = JQ.$('#hdr-back');
    if (back) {
      back.addEventListener('click', function () {
        if (history.length > 1 &&
            document.referrer !== location.href /* 同页反复 replace 的兜底 */) {
          history.back();
        } else {
          var p = R._currentPath.split('/');
          p.pop();
          R.go('#/' + (p[0] === 'recipe' || p[0] === 'term' ? (p[0] === 'term' ? 'term' : 'home') : (p[0] || 'home')));
        }
      });
    }
  };

  window.addEventListener('hashchange', function () { R.dispatch(); });

  /* 滚动显现激活器：路由分发与视图自重绘（换一换/收藏/打卡等）都必须调用，
     否则新渲染的 [data-reveal] 元素停留在透明态（曾导致换一换后页面空白） */
  R.observeReveals = function () {
    var vEl = JQ.$('#view');
    if (!vEl) { return; }
    if (window.IntersectionObserver && !R._io) {
      R._io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('in'); R._io.unobserve(e.target); }
        });
      }, { threshold: .08 });
    }
    if (!R._io) {
      /* 无 IntersectionObserver 环境：直接全部显示 */
      JQ.$$('[data-reveal]', vEl).forEach(function (el) { el.classList.add('in'); });
      return;
    }
    JQ.$$('[data-reveal]', vEl).forEach(function (el, i) {
      if (el.classList.contains('in')) { return; }
      el.style.transitionDelay = (i % 6) * 60 + 'ms';
      R._io.observe(el);
    });
  };

  /* 兜底：瞬间跳转滚动（程序跳转/快速甩动）可能跳过观察器回调，
     每次滚动把"已经滚过头顶"的元素直接显现，杜绝永久透明 */
  if (!R._revealFallback) {
    R._revealFallback = true;
    var rTick = false;
    window.addEventListener('scroll', function () {
      if (rTick) { return; }
      rTick = true;
      requestAnimationFrame(function () {
        rTick = false;
        var els = document.querySelectorAll('[data-reveal]:not(.in)');
        for (var i = 0; i < els.length; i++) {
          if (els[i].getBoundingClientRect().bottom < 0) { els[i].classList.add('in'); }
        }
      });
    }, { passive: true });
  }
})();
