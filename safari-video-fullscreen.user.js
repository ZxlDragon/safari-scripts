// ==UserScript==
// @name         Safari 视频真全屏
// @namespace    https://example.local/safari-video-fullscreen
// @version      2.4.14
// @description  在 iPhone Safari 里给网页视频内右上角加一个可拖动的小毛玻璃按钮，点一下进入 iOS 原生全屏播放器（没有地址栏和导航栏）
// @match        *://*/*
// @run-at       document-idle
// @author       ZxlDragon
// @license      MIT
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__safariVideoFullscreenV235) return;
  window.__safariVideoFullscreenV235 = true;
  window.__safariVideoFullscreenInstalled = true; // 挡住之后才运行的旧版

  var btn = null;
  var visible = false;
  var dragging = false;
  var idleTimer = null;
  // 按钮相对默认位置的偏移，只在当前页面有效：手动拖动后本次浏览内
  // 保持新位置，刷新或重新打开页面就回到默认位置，不做持久保存
  var offset = { x: 0, y: 0 };

  function pickVideo() {
    var videos = Array.prototype.slice.call(document.querySelectorAll('video'));
    if (!videos.length) return null;

    function score(v) {
      var r = v.getBoundingClientRect();
      var area = Math.max(0, r.width) * Math.max(0, r.height);
      var s = area;
      if (!v.paused && !v.ended) s += 1e12;      // 正在播的优先
      if (v.readyState >= 2) s += 1e9;           // 已加载出画面的优先
      if (r.width < 160 || r.height < 90) s -= 1e11; // 太小的多半是预览/广告
      return s;
    }

    videos.sort(function (a, b) { return score(b) - score(a); });
    return videos[0];
  }

  function usableVideo() {
    var v = pickVideo();
    if (!v) return null;
    var r = v.getBoundingClientRect();
    if (r.width < 160 || r.height < 90) return null;
    // 不再按是否在屏幕内显隐：按钮钉在页面坐标上，滑出屏幕自然跟着出去
    return v;
  }

  function enterFullscreen() {
    var v = pickVideo();
    if (!v) return;
    // iPhone Safari 只有 video 元素能进系统全屏，必须在点击手势里同步调用
    var entered = false;
    v.addEventListener('webkitbeginfullscreen', function () {
      entered = true;
      if (btn) btn.style.display = 'none';
    }, { once: true });
    setTimeout(function () {
      if (!entered && btn) { btn.style.display = 'flex'; btn.style.opacity = '1'; wake(); }
    }, 1000);
    v.addEventListener('webkitendfullscreen', function () {
      setTimeout(function () {
        if (!btn) return;
        btn.style.opacity = '0';
        btn.style.display = 'flex';
        refresh();
        requestAnimationFrame(function () {
          btn.style.transition = 'opacity .3s ease';
          btn.style.opacity = '1';
        });
      }, 300);
    }, { once: true });
    if (typeof v.webkitEnterFullscreen === 'function') {
      v.webkitEnterFullscreen();
    } else if (typeof v.webkitEnterFullScreen === 'function') {
      v.webkitEnterFullScreen();
    } else if (typeof v.requestFullscreen === 'function') {
      v.requestFullscreen();
    }
  }

  function btnSize() {
    return {
      w: (btn && btn.offsetWidth) || 72,
      h: (btn && btn.offsetHeight) || 34
    };
  }

  // 按钮用页面坐标（absolute）钉在视频旁边，滚动时由浏览器带着走，
  // 和视频逐像素同步，不靠 JS 追赶，所以不会滞后跳动
  function applyPos(left, top) {
    var s = btnSize();
    var maxLeft = Math.max(4, document.documentElement.scrollWidth - s.w - 4);
    var p = {
      left: Math.min(Math.max(4, left), maxLeft),
      top: Math.max(4, top)
    };
    btn.style.left = p.left + 'px';
    btn.style.top = p.top + 'px';
    return p;
  }

  // 默认锚点：视频内部右上角（距右、上边缘各 8px，页面坐标），
  // 不挡下方文字，也不盖网站底部控件栏
  function anchorPos(video) {
    var r = video.getBoundingClientRect();
    var sz = btnSize();
    var m = 8 * desktopK();
    return {
      left: r.right + window.scrollX - sz.w - m,
      top: r.top + window.scrollY + m
    };
  }

  function placeAtAnchor(video) {
    var a = anchorPos(video);
    var r = video.getBoundingClientRect();
    var sz = btnSize();
    var minLeft = r.left + window.scrollX + 4;
    var maxLeft = r.right + window.scrollX - sz.w - 4;
    var left = a.left + offset.x;
    if (maxLeft >= minLeft) left = Math.min(Math.max(minLeft, left), maxLeft);
    applyPos(left, a.top + offset.y);
  }


  // 闲置几秒后变淡，不挡画面；碰一下恢复
  function wake() {
    if (!btn) return;
    btn.style.opacity = '1';
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      if (btn) btn.style.opacity = desktopK() > 1 ? '0.95' : '0.55';
    }, 2500);
  }

  function makeDraggable() {
    var startX = 0, startY = 0, startLeft = 0, startTop = 0;
    var moved = false;
    var suppressClickUntil = 0;

    btn.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      var r = btn.getBoundingClientRect();
      startX = t.clientX;
      startY = t.clientY;
      startLeft = r.left + window.scrollX;
      startTop = r.top + window.scrollY;
      moved = false;
      btn.style.transition = 'opacity .25s ease, transform .15s ease';
      btn.style.transform = 'scale(0.96)';
      wake();
    }, { passive: true });

    btn.addEventListener('pointermove', function (e) {
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 8) return;
      moved = true;
      dragging = true;
      e.preventDefault(); // 拖按钮时别滚页面
      applyPos(startLeft + dx, startTop + dy);
    }, { passive: false });

    btn.addEventListener('touchend', function () {
      btn.style.transform = 'scale(1)';
      dragging = false;
      if (!moved) return;
      // 记住相对视频右下角的偏移，之后滚动时按钮跟着视频走
      var v = usableVideo();
      var r = btn.getBoundingClientRect();
      if (v) {
        var a = anchorPos(v);
        offset = {
          x: r.left + window.scrollX - a.left,
          y: r.top + window.scrollY - a.top
        };
        // 拖回默认位置附近就吸附回默认
        if (Math.abs(offset.x) < 24 && Math.abs(offset.y) < 24) {
          offset = { x: 0, y: 0 };
          btn.style.transition = 'left .22s ease, top .22s ease, opacity .25s ease, transform .15s ease';
          placeAtAnchor(v);
          setTimeout(function () {
            btn.style.transition = 'opacity .25s ease, transform .15s ease';
          }, 310);
        }
      }
      suppressClickUntil = Date.now() + 400; // 拖完松手别误触全屏
      wake();
    });

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() < suppressClickUntil) return;
      enterFullscreen();
    }, true);
  }

  function desktopK() {
    // 桌面排版页面被整体缩小，按钮反向放大回手指可点大小
    var sw = window.screen && window.screen.width ? window.screen.width : 402;
    var sh = window.screen && window.screen.height ? window.screen.height : 874;
    var baseW = window.innerWidth > window.innerHeight
      ? Math.max(sw, sh) : Math.min(sw, sh);
    var k = window.innerWidth / baseW;
    return k > 1.3 ? k : 1;
  }

  function removeForeignButtons() {
    var all = document.querySelectorAll('#safari-fullscreen-btn');
    for (var i = 0; i < all.length; i++) {
      if (all[i] !== btn) all[i].remove();
    }
  }

  function ensureButton() {
    removeForeignButtons();
    if (btn && document.documentElement.contains(btn)) return btn;
    btn = document.createElement('button');
    btn.id = 'safari-fullscreen-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', '进入原生全屏播放，可拖动');
    btn.innerHTML =
      '<svg width="' + (14 * desktopK()) + '" height="' + (14 * desktopK()) + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" ' +
      'stroke-linejoin="round" style="display:block">' +
      '<path d="M8 3H5a2 2 0 0 0-2 2v3"/>' +
      '<path d="M16 3h3a2 2 0 0 1 2 2v3"/>' +
      '<path d="M8 21H5a2 2 0 0 1-2-2v-3"/>' +
      '<path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>' +
      '<span>全屏</span>';
    btn.style.cssText = [
      'position:absolute',
      'left:-999px',
      'top:-999px',
      'z-index:999999',
      'display:none',
      'align-items:center',
      'justify-content:center',
      'gap:' + (5 * desktopK()) + 'px',
      'width:' + (72 * desktopK()) + 'px',
      'height:' + (34 * desktopK()) + 'px',
      'padding:0',
      'border:0.5px solid rgba(255,255,255,.38)',
      'border-radius:999px',
      'background:rgba(28,28,30,' + (desktopK() > 1 ? '.85' : '.52') + ')',
      '-webkit-backdrop-filter:blur(14px) saturate(160%)',
      'backdrop-filter:blur(14px) saturate(160%)',
      'box-shadow:0 6px 20px rgba(0,0,0,.28), inset 0 0.5px 0 rgba(255,255,255,.35)',
      'color:#fff',
      'font-size:' + (13 * desktopK()) + 'px',
      'font-weight:500',
      'letter-spacing:.04em',
      'line-height:1',
      '-webkit-tap-highlight-color:transparent',
      'touch-action:none',
      'white-space:nowrap',
      'box-sizing:border-box',
      'overflow:visible',
      'opacity:0',
      'transform:scale(0.92)',
      'transform-origin:top right',
      'transition:opacity .3s ease'
    ].join(';');
    makeDraggable();
    (document.body || document.documentElement).appendChild(btn);
    return btn;
  }

  function refresh() {
    var b = ensureButton();
    var v = usableVideo();
    if (v && !visible) {
      visible = true;
      b.style.display = 'flex';
      placeAtAnchor(v);
      requestAnimationFrame(function () {
        b.style.opacity = '1';
        b.style.transform = 'scale(1)';
        wake();
      });
    } else if (!v && visible) {
      visible = false;
      b.style.opacity = '0';
      b.style.transform = 'scale(0.92)';
      setTimeout(function () {
        if (!visible) b.style.display = 'none';
      }, 220);
    } else if (v && visible && !dragging) {
      // 桌面视口后生效时校准真实大小（同扳手，不用 transform 放大）
      var k = desktopK();
      var w = (72 * k) + 'px';
      if (b.style.width !== w) {
        b.style.width = w;
        b.style.height = (34 * k) + 'px';
        b.style.fontSize = (13 * k) + 'px';
        b.style.gap = (5 * k) + 'px';
        var svg = b.querySelector('svg');
        if (svg) {
          svg.setAttribute('width', 14 * k);
          svg.setAttribute('height', 14 * k);
        }
      }
      placeAtAnchor(v);
      if (b.style.zIndex !== '999999') b.style.zIndex = '999999';
      var bg = 'rgba(28,28,30,' + (desktopK() > 1 ? '.85' : '.52') + ')';
      if (b.style.background !== bg) b.style.background = bg;
    }
  }

  // 清掉旧版本存下的位置，免得残留
  try {
    localStorage.removeItem('safari-video-fullscreen-pos');
    localStorage.removeItem('safari-video-fullscreen-offset-v2');
    localStorage.removeItem('safari-video-fullscreen-offset-v3');
  } catch (e) { /* 忽略 */ }
  refresh();
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      var fs = document.fullscreenElement ||
        document.webkitFullscreenElement;
      var b = document.getElementById('safari-fullscreen-btn');
      if (b) b.style.display = fs ? 'none' : 'flex';
      if (!fs) refresh();
    });
  });
  var refreshQueued = false;
  function refreshSoon() {
    if (refreshQueued) return;
    refreshQueued = true;
    setTimeout(function () { refreshQueued = false; refresh(); }, 200);
  }
  setInterval(refresh, 1000);
  new MutationObserver(refreshSoon)
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('play', refresh, true);
  document.addEventListener('pause', refresh, true);
  // 手指滑动或点击屏幕时按钮恢复清晰，停下 2.5 秒后才慢慢变淡；
  // 页面滚动本身不需要追赶（按钮在页面坐标上），refresh 只为内层滚动容器兜底
  var lastWakeAt = 0;
  function wakeThrottled() {
    var now = Date.now();
    if (now - lastWakeAt < 200) return;
    lastWakeAt = now;
    if (visible) wake();
  }
  document.addEventListener('scroll', function () {
    wakeThrottled();
    refresh();
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', wakeThrottled, { passive: true });
  // 点击屏幕任意处也恢复清晰（手指落下就算，不用等滑动）
  document.addEventListener('touchstart', wakeThrottled, { passive: true });
  window.addEventListener('resize', refresh);
})();
