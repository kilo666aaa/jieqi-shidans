/* 节气食单 · 视图：交付补全页（关于 / 免责 / 本机数据 / 404）
   这些页面此前作为设置页内区块存在，为线框图与高保真图一一对应拆为独立页面。
   2026-11-23：按老师 11-18 意见，删除「分享」「AI 服务说明」页面，404 页大简化。 */
(function () {
  'use strict';
  window.JQ = window.JQ || {};
  JQ.VIEWS = JQ.VIEWS || {};

  JQ.VIEWS.about = function () {
    var view = JQ.$('#view');
    var s = JQ.ACCOUNT ? JQ.ACCOUNT.session() : null;
    /* 头图：品牌标志（与启动页同一张 assets/brand/shunshi-logo.png） */
    view.innerHTML =
      JQ.HEADER('关于', '', true) +
      '<div class="wrap profile-paper">' +

      '<div class="home-hero about-hero" style="padding:8px 0 2px">' +
      '<div class="moongate" style="width:min(44vw,168px)"><img src="assets/brand/shunshi-logo.png?v=20261117.9" alt="顺时食标志：金麦穗与墨绿银杏叶同承一碗"></div>' +
      '<div class="hero-vert">' +
      '<h2 class="hero-name" style="font-size:32px;margin:6px 0 2px">节气食单</h2>' +
      '<div class="hero-poem">不时不食 · 顺时而餐</div>' +
      '</div>' +
      '</div>' +

      '<div class="card"><h2>这是一份什么产品</h2>' +
      '<div style="font-size:15px;line-height:1.95">以二十四节气为线索的时令食单：每个节气给出<b>当日食单、物候解释、传统食俗与现代营养视角</b>。传统文化的部分不冒充科学结论，现代营养的部分不作疗效承诺——两个视角并置，让用户自己判断。</div>' +
      '<hr class="divider">' +
      '<div class="small" style="color:var(--ink2);line-height:1.9">文化锚点：《论语·乡党》"不时，不食"。<br>定位：文化传播 + 文化教育方向的课程数字产品。</div></div>' +

      '<div class="card"><h2>版本与技术</h2>' +
      '<div class="ing-row"><span>当前版本</span><span class="muted">第一版 · 访客模式 + 本机账号</span></div>' +
      '<div class="ing-row"><span>AI 能力</span><span class="muted">DeepSeek（云端免密钥 / 个人密钥）</span></div>' +
      '<div class="ing-row"><span>数据与授权</span><span class="muted">本机存储 · 不上传个人数据</span></div>' +
      (s ? '<div class="ing-row"><span>当前登录</span><span class="muted">' + JQ.esc(s.nickname) + '（本机账号）</span></div>' : '') +
      '</div>' +

      '<div class="card"><h2>团队</h2>' +
      '<div class="small" style="color:var(--ink2);line-height:2">"以赛促学 · 技术赋能文化创意"课程项目组。<br>产品设计与研发：一组。</div></div>' +
      '<div style="height:8px"></div>' +
      '</div>';
  };

  JQ.VIEWS.disclaimer = function () {
    var view = JQ.$('#view');
    view.innerHTML =
      JQ.HEADER('免责与说明', '', true) +
      '<div class="wrap">' +
      '<div class="card"><h2>内容边界</h2>' +
      '<div style="font-size:15px;line-height:2">' +
      '<b>① 课程演示项目。</b>节气与菜谱内容为课程演示整理，不作为商业产品发布。<br>' +
      '<b>② 民俗与科学分区。</b>传统食俗与现代营养建议分区呈现；民俗不作疗效承诺，涉及健康请咨询专业人士。<br>' +
      '<b>③ AI 回答需核验。</b>AI 回答由大模型生成，可能存在错误，请核验后采纳；过敏硬限制之外的内容请自行判断。<br>' +
      '<b>④ 交节数据来源。</b>2026 年引自香港天文台，2027–2029 年引自历表整理；实际交节以当年权威发布为准。' +
      '</div></div>' +
      '<div class="card"><h2>素材授权</h2>' +
      '<div style="font-size:15px;line-height:2">节气观察室实拍视频与月洞门实景照片来自 <b>Mixkit / Lorem Picsum</b>（免费商用授权，无需署名）；思源宋体依据 SIL OFL 授权本地分发；界面插画为课程原创 SVG。</div></div>' +
      '<div style="height:8px"></div>' +
      '</div>';
  };

  JQ.VIEWS.data = function () {
    var view = JQ.$('#view');
    var keys = [
      ['偏好设置', '口味、场景与过敏硬限制'],
      ['收藏夹', '菜谱、节气知识与 AI 答案'],
      ['打卡记录', '节气打卡与连续天数'],
      ['本机账号', '昵称与登录态（不联网）'],
      ['AI 配置', '个人密钥与模型选择']
    ].map(function (k) {
      return '<div class="ing-row"><span>' + k[0] + '</span><span class="muted">' + k[1] + '</span></div>';
    }).join('');
    view.innerHTML =
      JQ.HEADER('本机数据', '', true) +
      '<div class="wrap">' +
      '<div class="card"><h2>你的数据都存在哪</h2>' +
      '<div style="font-size:15px;line-height:1.95">全部保存在<b>当前浏览器</b>（localStorage），不上传服务器、不跨设备同步。清理浏览器数据或使用无痕窗口后，这些数据会消失。</div></div>' +
      '<div class="card"><h2>存储清单</h2>' + keys + '</div>' +
      '<div class="card"><h2>管理</h2>' +
      '<button class="btn btn-danger btn-block" id="data-export">导出为文本备份</button>' +
      '<button class="btn btn-danger btn-block" style="margin-top:10px" id="data-clear">清除本机全部数据</button>' +
      '</div>' +
      '<div style="height:8px"></div>' +
      '</div>';
    JQ.$('#data-export').addEventListener('click', function () {
      var dump = {};
      ['prefs', 'favs', 'checkin', 'account', 'ai_cfg'].forEach(function (k) {
        try { dump[k] = JQ.STORE.get(k, null); } catch (e) { }
      });
      if (JQ.util && JQ.util.download) { JQ.util.download(JSON.stringify(dump, null, 2), 'jqsq-backup.txt', 'text/plain'); }
      else { JQ.toast('已生成备份内容，请长按复制', 'ok'); }
    });
    JQ.$('#data-clear').addEventListener('click', function () {
      JQ.confirm('清除本机全部数据？', '将删除偏好、收藏、打卡、账号与 AI 配置，不可恢复。', '确认清除', function () {
        if (JQ.STORE.clearAll()) { JQ.toast('本机数据已清空', 'ok'); location.hash = '#/home'; }
      }, true);
    });
  };

  JQ.VIEWS.notFound = function () {
    var view = JQ.$('#view');
    view.innerHTML =
      JQ.HEADER('', '', true) +
      '<div class="wrap" style="text-align:center;padding:72px 18px">' +
      '<div class="serif" style="font-size:64px;line-height:1;letter-spacing:.04em">404</div>' +
      '<a class="btn btn-primary" href="#/home" style="margin-top:36px">回首页</a>' +
      '</div>';
  };
})();
