// ==UserScript==
// @name         Safari 强行桌面端
// @namespace    local.dragon
// @version      1.5.28
// @description  左下角按钮切换桌面/手机排版。桌面模式按 1280 宽排版并伪装桌面标识，全站生效。部分网页按设备或屏幕宽度判断排版，桌面模式可能无效。
// @license      MIT
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  var KEY = 'safari-desktop-mode-on';
  var desktopOn = false; // 默认手机端，点按钮才切桌面
  try {
    var saved = localStorage.getItem(KEY);
    if (saved !== null) desktopOn = saved === '1';
  } catch (e) {}

  if (desktopOn) {
    var DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
      'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
    try {
      Object.defineProperty(navigator, 'userAgent', { get: function () { return DESKTOP_UA; } });
      Object.defineProperty(navigator, 'platform', { get: function () { return 'MacIntel'; } });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: function () { return 0; } });
    } catch (e) {}
  }

  function forceViewport() {
    if (!desktopOn) return;
    var head = document.head || document.documentElement;
    if (!head) return;
    var fit = (window.screen && window.screen.width ? window.screen.width : 402) / 1280;
    var want = 'width=1280, initial-scale=' + fit + ', minimum-scale=' + fit + ', maximum-scale=5';
    var metas = document.querySelectorAll('meta[name="viewport"]');
    var meta = null;
    for (var i = 0; i < metas.length; i++) {
      if (!meta) meta = metas[i];
      else metas[i].remove();
    }
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      head.insertBefore(meta, head.firstChild);
    } else if (document.head && meta.parentNode !== document.head) {
      document.head.insertBefore(meta, document.head.firstChild);
    }
    if (meta.getAttribute('content') !== want) {
      meta.setAttribute('content', want);
    }
  }

  forceViewport();
  if (desktopOn && window.MutationObserver) {
    // Safari 只在解析时认 initial-scale，网站的 viewport 一出现就立刻改掉
    var vpObserver = new MutationObserver(function () { forceViewport(); });
    vpObserver.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(function () { vpObserver.disconnect(); }, 10000);
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    forceViewport();
    addToggle();
  });
  var tries = 0;
  var timer = setInterval(function () {
    forceViewport();
    addToggle(); // 按钮被网站清掉就补回来
    var t = document.getElementById('safari-desktop-toggle');
    if (t) {
      var want = document.designMode === 'on' ? 'none' : 'flex';
      if (t.style.display !== want) t.style.display = want;
    }
    if (++tries > 600) clearInterval(timer);
  }, 100);

  function addToggle() {
    if (document.getElementById('safari-desktop-toggle')) return;
    var btn = document.createElement('button');
    btn.id = 'safari-desktop-toggle';
    btn.setAttribute('contenteditable', 'false');
    btn.innerHTML = desktopOn
      ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
      : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>';
    btn.title = desktopOn ? '桌面端，点按切手机' : '手机端，点按切桌面';
    // 桌面模式页面被缩小约 3.2 倍，按钮反向放大保持手指可点
    var scale = Math.max(1, window.innerWidth / 402);
    btn.style.cssText = [
      'position:fixed', 'left:' + (14 * scale) + 'px',
      'bottom:' + (24 * scale) + 'px',
      'z-index:999999', 'width:' + (44 * scale) + 'px',
      'height:' + (44 * scale) + 'px', 'padding:0',
      'border-radius:50%', 'display:flex', 'align-items:center',
      'justify-content:center',
      'border:1px solid rgba(255,255,255,.45)',
      'background:rgba(28,28,30,.55)',
      '-webkit-backdrop-filter:blur(24px) saturate(1.6)',
      'backdrop-filter:blur(24px) saturate(1.6)',
      'color:#fff', 'font-size:' + (20 * scale) + 'px', 'font-weight:600',
      'box-shadow:0 6px 24px rgba(0,0,0,.25)',
      '-webkit-user-select:none', 'user-select:none',
      '-webkit-touch-callout:none',
      'visibility:visible', 'opacity:0',
      'touch-action:none',
      'transition:opacity .3s ease', 'transform-origin:center'
    ].join(';');
    var svgEl = btn.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('width', 22 * scale);
      svgEl.setAttribute('height', 22 * scale);
      svgEl.style.width = (22 * scale) + 'px';
      svgEl.style.height = (22 * scale) + 'px';
    }
    var dragged = false;
    btn.addEventListener('click', function () {
      if (dragged) { dragged = false; return; }
      try { localStorage.setItem(KEY, desktopOn ? '0' : '1'); } catch (e) {}
      location.reload();
    });
    // 可拖动，同扳手：按住滑动，松手记住位置
    var ds = null;
    try {
      var saved = null;
      if (saved) {
        var bw0 = 44 * scale;
        btn.style.left = Math.max(8 * scale, Math.min(
          window.innerWidth - bw0 - 8 * scale, saved.vleft * scale)) + 'px';
        btn.style.bottom = Math.max(8 * scale, Math.min(
          window.innerHeight - bw0 - 8 * scale, saved.vbottom * scale)) + 'px';
      }
    } catch (e) {}
    btn.addEventListener('touchstart', function (e) {
      var t = e.touches[0], r = btn.getBoundingClientRect();
      ds = { x: t.clientX, y: t.clientY, left: r.left, top: r.top };
      dragged = false;
    }, { passive: true });
    btn.addEventListener('pointermove', function (e) {
      if (!ds) return;
      var dx = e.clientX - ds.x, dy = e.clientY - ds.y;
      if (!dragged && Math.hypot(dx, dy) < 8) return;
      dragged = true;
      e.preventDefault();
      var bw = btn.getBoundingClientRect().width;
      btn.style.left = Math.max(4, Math.min(window.innerWidth - bw - 4, ds.left + dx)) + 'px';
      btn.style.top = Math.max(4, Math.min(window.innerHeight - bw - 4, ds.top + dy)) + 'px';
      btn.style.bottom = 'auto';
    }, { passive: false });
    btn.addEventListener('touchend', function () {
      if (dragged) {
        try {
          var r2 = btn.getBoundingClientRect();
          localStorage.setItem('safari-desktop-toggle-pos-v3', JSON.stringify({
            vleft: r2.left / scale,
            vbottom: (window.innerHeight - r2.bottom) / scale }));
        } catch (e) {}
      }
      ds = null;
    });
    (document.body || document.documentElement).appendChild(btn);
    void btn.offsetWidth; btn.style.opacity = '1';
    // 动态效果同全屏按钮：闲置淡出，点按/滑动唤醒
    var idle = null;
    function wake() {
      void btn.offsetWidth; btn.style.opacity = '1';
      clearTimeout(idle);
      idle = setTimeout(function () { btn.style.opacity = '.55'; }, 2500);
    }
    document.addEventListener('touchstart', wake, { passive: true });
    document.addEventListener('scroll', wake, { passive: true });
    wake();
  }
})();
