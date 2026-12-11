// ==UserScript==
// @name         Safari 视频真全屏
// @namespace    https://example.local/safari-video-fullscreen
// @version      2.3.4
// @description  在 iPhone Safari 里给网页视频内右上角加一个可拖动的小毛玻璃按钮，点一下进入 iOS 原生全屏播放器（没有地址栏和导航栏）
// @match        *://*/*
// @run-at       document-idle
// @author       ZxlDragon
// @license      MIT
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__safariVideoFullscreenInstalled) return;
  window.__safariVideoFullscreenInstalled = true;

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
    return {
      left: r.right + window.scrollX - sz.w - 8,
      top: r.top + window.scrollY + 8
    };
  }

  function placeAtAnchor(video) {
    var a = anchorPos(video);
    applyPos(a.left + offset.x, a.top + offset.y);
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
      btn.style.transform = 'scale(' + (0.96 * desktopK()) + ')';
      wake();
    }, { passive: true });

    btn.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 8) return;
      moved = true;
      dragging = true;
      e.preventDefault(); // 拖按钮时别滚页面
      applyPos(startLeft + dx, startTop + dy);
    }, { passive: false });

    btn.addEventListener('touchend', function () {
      btn.style.transform = 'scale(' + desktopK() + ')';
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
          }, 260);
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
    var k = window.innerWidth / 402;
    return k > 1.3 ? k : 1;
  }

  function ensureButton() {
    if (btn && document.documentElement.contains(btn)) return btn;
    btn = document.createElement('button');
    btn.id = 'safari-fullscreen-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', '进入原生全屏播放，可拖动');
    btn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" ' +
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
      'z-index:' + (desktopK() > 1 ? '9999' : '100') + ',',
      'display:none',
      'align-items:center',
      'justify-content:center',
      'gap:5px',
      'width:72px',
      'height:34px',
      'padding:0',
      'border:0.5px solid rgba(255,255,255,.38)',
      'border-radius:999px',
      'background:rgba(28,28,30,' + (desktopK() > 1 ? '.85' : '.52') + ')',
      '-webkit-backdrop-filter:blur(14px) saturate(160%)',
      'backdrop-filter:blur(14px) saturate(160%)',
      'box-shadow:0 6px 20px rgba(0,0,0,.28), inset 0 0.5px 0 rgba(255,255,255,.35)',
      'color:#fff',
      'font-size:13px',
      'font-weight:500',
      'letter-spacing:.04em',
      'line-height:1',
      '-webkit-tap-highlight-color:transparent',
      'touch-action:none',
      'opacity:0',
      'transform:scale(' + (0.92 * desktopK()) + ')',
      'transform-origin:top right',
      'transition:opacity .25s ease, transform .2s ease'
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
        b.style.transform = 'scale(' + desktopK() + ')';
        wake();
      });
    } else if (!v && visible) {
      visible = false;
      b.style.opacity = '0';
      b.style.transform = 'scale(' + (0.92 * desktopK()) + ')';
      setTimeout(function () {
        if (!visible) b.style.display = 'none';
      }, 220);
    } else if (v && visible && !dragging) {
      placeAtAnchor(v);
      // 桌面视口后生效时持续校准大小与层级
      b.style.transform = 'scale(' + desktopK() + ')';
      b.style.zIndex = desktopK() > 1 ? '9999' : '100';
      b.style.background = 'rgba(28,28,30,' +
        (desktopK() > 1 ? '.85' : '.52') + ')';
    }
  }

  // 清掉旧版本存下的位置，免得残留
  try {
    localStorage.removeItem('safari-video-fullscreen-pos');
    localStorage.removeItem('safari-video-fullscreen-offset-v2');
    localStorage.removeItem('safari-video-fullscreen-offset-v3');
  } catch (e) { /* 忽略 */ }
  refresh();
  setInterval(refresh, 600);
  new MutationObserver(function () { refresh(); })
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
