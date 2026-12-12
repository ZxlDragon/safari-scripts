// ==UserScript==
// @name         Safari F12 面板（Eruda + 源码编辑）
// @namespace    https://example.local/safari-f12-eruda
// @author       ZxlDragon
// @license      MIT
// @version      4.5.19
// @description  右下角小扳手：点按开关 Eruda 面板，长按先选要改什么、点到文字位置才弹键盘
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__safariF12Installed) return;
  window.__safariF12Installed = true;

  var ERUDA_URL = 'https://cdn.jsdelivr.net/npm/eruda@3.4.3/eruda.js';
  var ERUDA_SRI = 'sha256-My+VsUsdxTzb5gQuDqlaxgJaxpHChdUbZHxkNg/pOeI=';

  // ---------- 右下角小齿轮按钮 ----------
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', '开发者面板：点按开关，长按编辑源码');
  btn.setAttribute('contenteditable', 'false');
  btn.innerHTML =
    '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" ' +
    'stroke-linejoin="round" style="display:block">' +
    '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77' +
    'a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91' +
    'a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
  btn.style.cssText = [
    'position:fixed',
    'right:14px',
    'bottom:calc(24px + env(safe-area-inset-bottom))',
    'z-index:2147483646',
    'width:44px',
    'height:44px',
    'padding:0',
    'box-sizing:border-box',
    'flex:none',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'border:0.5px solid rgba(255,255,255,.45)',
    'border-radius:50%',
    'background:rgba(28,28,30,.55)',
    '-webkit-backdrop-filter:blur(24px) saturate(180%)',
    'backdrop-filter:blur(24px) saturate(180%)',
    'box-shadow:0 8px 24px rgba(0,0,0,.25), inset 0 0.5px 0 rgba(255,255,255,.5)',
    'color:#fff',
    '-webkit-tap-highlight-color:transparent',
    '-webkit-user-select:none',
    'user-select:none',
    '-webkit-touch-callout:none',
    'touch-action:none',
    'opacity:.5',
    'transition:opacity .3s ease, background .25s ease'
  ].join(';');

  var idleTimer = null;
  function wake() {
    btn.style.opacity = '1';
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      btn.style.opacity = '.5';
    }, 2500);
  }

  // ---------- Eruda 面板（点按齿轮） ----------
  var loading = false;
  var shown = false;

  function glassPanel() {
    try {
      var root = erudaRoot();
      if (!root) return;
      var st = root.querySelector('#safari-f12-glass');
      if (!st) {
        st = document.createElement('style');
        st.id = 'safari-f12-glass';
        root.appendChild(st);
      }
      var k = desktopK();
      st.textContent =
        '.eruda-dev-tools{' +
        'border-radius:22px;overflow:hidden;bottom:10px!important;clip-path:inset(0 round 22px);' +
        'zoom:' + k + ';width:100%!important;left:0!important;right:0!important}' +
        '.eruda-dev-tools .eruda-nav-bar{border-radius:22px 22px 0 0;overflow:hidden}' +
        '.eruda-dev-tools::before{content:"";position:absolute;top:3px;left:50%;' +
        'transform:translateX(-50%);width:44px;height:5px;border-radius:999px;' +
        'background:#b9b9c0;z-index:11;pointer-events:none}';
    } catch (e) { /* 注入失败就保持原样 */ }
  }

  function desktopK() {
    return window.innerWidth > 600 ? Math.max(1, window.innerWidth / 402) : 1;
  }

  function erudaRoot() {
    try {
      if (window.eruda && window.eruda._shadowRoot) return window.eruda._shadowRoot;
      var host = document.querySelector('#eruda');
      return host && host.shadowRoot;
    } catch (e) { return null; }
  }


  function hideGear() {
    try {
      var root = erudaRoot();
      var gear = root && root.querySelector('.eruda-entry-btn');
      if (gear) gear.style.display = 'none';
    } catch (e) { /* 藏不掉也不影响使用 */ }
  }

  // 面板高度：每次打开默认半屏，顶部拖动条可上下拉（25%~85%）
  // Eruda 自己的 displaySize 会被它存下的设置覆盖，所以直接改面板元素高度
  var panelPct = 38;
  var dragBar = null;

  function panelEl() {
    try {
      var root = erudaRoot();
      return root && root.querySelector('.eruda-dev-tools');
    } catch (e) { return null; }
  }
  function applyPanelHeight() {
    var el = panelEl();
    var k = desktopK();
    if (el) {
      var vh2 = window.visualViewport ? window.visualViewport.height
        : window.innerHeight;
      el.style.setProperty('height',
        (panelPct / 100 * vh2 / k) + 'px', 'important');
    }
    if (dragBar && dragBar._k !== k) {
      dragBar.remove();
      dragBar = null;
      ensureDragBar();
    }
    if (dragBar && el) {
      if (dragBar.parentNode !== el) el.appendChild(dragBar);
      var d = shown ? 'flex' : 'none';
      if (dragBar.style.display !== d) dragBar.style.display = d;
    }
  }
  function ensureDragBar() {
    if (dragBar) return;
    dragBar = document.createElement('div');
    dragBar.setAttribute('contenteditable', 'false');
    dragBar.setAttribute('aria-label', '拖动调整 F12 面板高度');
    var dk = desktopK();
    dragBar.innerHTML = '';
    dragBar.style.cssText = [
      'position:absolute',
      'top:0',
      'left:0',
      'right:0',
      'height:24px',
      'z-index:10',
      'display:none',
      'align-items:flex-start',
      'justify-content:center',
      'touch-action:none',
      'transform:translateZ(0)',
      'will-change:transform',
      'contain:strict',
      '-webkit-tap-highlight-color:transparent'
    ].join(';');
    var dragging = false;
    dragBar.addEventListener('touchstart', function (e) {
      dragging = true;
      e.preventDefault();
    }, { passive: false });
    dragBar.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      e.preventDefault();
      var y = e.touches[0].clientY;
      var vh = window.visualViewport ? window.visualViewport.height
        : window.innerHeight;
      var top = window.visualViewport ? window.visualViewport.offsetTop : 0;
      panelPct = Math.round(
        Math.min(85, Math.max(25, (top + vh - y) / vh * 100)));
      applyPanelHeight();
    }, { passive: false });
    dragBar.addEventListener('touchend', function () { dragging = false; });
    dragBar._k = dk;
    var host = panelEl();
    if (host) host.appendChild(dragBar);
  }

  // 广播面板/编辑器开关状态，让全屏按钮等其他脚本避让
  function announce() {
    var editorOpen = !!(editor && editor.parentNode &&
      editor.style.display !== 'none');
    var open = shown || editorOpen;
    document.documentElement.dataset.safariF12Open = open ? '1' : '';
    btn.style.display = open ? 'none' : 'flex';
    if (!open && typeof calibrateBtn === 'function') {
      calibrateBtn._sig = '';
      calibrateBtn();
    }
    if (typeof overlay !== 'undefined' && overlay) {
      overlay.style.display = open ? 'block' : 'none';
      if (open && !overlay.parentNode) {
        document.documentElement.appendChild(overlay);
      }
    }
    document.dispatchEvent(new CustomEvent('safari-f12-state',
      { detail: { open: open } }));
  }

  function togglePanel() {
    wake();
    // 编辑器开着时短按扳手无反应，防止误触把改了一半的界面弄没
    if (editor && editor.parentNode && editor.style.display !== 'none') return;
    if (document.designMode === 'on') return; // 整页编辑中扳手无反应
    if (window.eruda) {
      shown = !shown;
      if (shown) {
        panelPct = 38; // 每次打开默认 38% 高
        (function () {
          var panel = panelEl();
          if (panel) panel.style.visibility = '';
          window.eruda.show();
        })();
        ensureDragBar();
        glassPanel();
        applyPanelHeight();
        setTimeout(applyPanelHeight, 60);
      } else {
        (function () {
          var panel = panelEl();
          if (panel) { panel.style.transition = 'opacity .3s ease'; panel.style.opacity = '0'; }
          setTimeout(function () {
            window.eruda.hide();
            if (panel) { panel.style.visibility = 'hidden'; panel.style.opacity = ''; }
          }, 300);
          var ov = document.querySelector('#safari-f12-overlay');
          if (ov) ov.style.display = 'none';
          try {
            var root = erudaRoot();
            var entry = root && root.querySelector('.eruda-entry-btn');
            if (entry) entry.style.display = 'none';
          } catch (e) {}
          setTimeout(function () {
            if (typeof calibrateBtn === 'function') {
              calibrateBtn._sig = '';
              calibrateBtn();
            }
          }, 60);
        })();
      document.documentElement.style.background = '';
      try {
        var bg = window.getComputedStyle(document.body).backgroundColor;
        var theme = document.querySelector('meta[name="theme-color"]');
        
        document.documentElement.style.backgroundColor = bg;
        setTimeout(function () {
          window.scrollBy(0, 1);
          window.scrollBy(0, -1);
        }, 50);
      } catch (e) { /* 忽略 */ }
      if (document.body) {
        document.body.style.marginBottom = '';
        document.body.style.paddingBottom = '';
      }
        applyPanelHeight();
      }
      announce();
      return;
    }
    if (loading) return;
    loading = true;
    btn.style.transform = 'none';

    var s = document.createElement('script');
    s.src = ERUDA_URL;
    s.integrity = ERUDA_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = function () {
      loading = false;
      pressing = false;
      try {
        window.eruda.init({ defaults: { displaySize: 38, transparency: 0.95 } });
        (function () {
          var panel = panelEl();
          if (panel) panel.style.visibility = '';
          window.eruda.show();
        })();
        shown = true;
        panelPct = 38;
        ensureDragBar();
        glassPanel();
        applyPanelHeight();
        setTimeout(applyPanelHeight, 60);
        announce();
        hideGear();
        setTimeout(hideGear, 300);
      } catch (e) { /* 忽略 */ }
    };
    s.onerror = function () {
      loading = false;
      pressing = false;
      alert('本站的安全策略不让加载 Eruda 面板，长按扳手可以用自带编辑器。');
    };
    (document.head || document.documentElement).appendChild(s);
  }

  // ---------- 源码 / JS 编辑器（长按扳手） ----------
  // 用原生 textarea，点一下就能弹键盘（Eruda 面板里的输入框在 iOS 上经常弹不出）
  var editor = null;
  var editorMode = 'html'; // 'html' | 'js'

  function buildEditor() {
    var K = desktopK(); // 桌面排版时整体放大回手机视觉大小
    function px(n) { return (n * K) + 'px'; }
    var wrap = document.createElement('div');
    wrap.setAttribute('contenteditable', 'false');
    wrap.style.cssText = [
      'position:fixed',
      'inset:' + px(12) ,
      'z-index:2147483646',
      'display:flex',
      'flex-direction:column',
      'gap:' + px(10) ,
      'padding:' + px(16) ,
      'border:0.5px solid rgba(255,255,255,.35)',
      'border-radius:' + px(28) ,
      'background:rgba(32,32,38,.55)',
      '-webkit-backdrop-filter:blur(28px) saturate(180%)',
      'backdrop-filter:blur(28px) saturate(180%)',
      'box-shadow:0 16px 48px rgba(0,0,0,.35), inset 0 0.5px 0 rgba(255,255,255,.4)',
      'color:#fff',
      'font-family:-apple-system,system-ui,sans-serif',
      '-webkit-user-select:none',
      'user-select:none',
      '-webkit-touch-callout:none'
    ].join(';');

    var title = document.createElement('div');
    title.textContent = '想改什么？（只改当前页面，刷新恢复）';
    title.style.cssText = 'font-size:' + px(16) + ';font-weight:600';

    function mkBtn(label) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = [
        'padding:' + px(9) + ' ' + px(16) ,
        'border:0.5px solid rgba(255,255,255,.35)',
        'border-radius:999px',
        'background:rgba(255,255,255,.14)',
        'box-shadow:inset 0 0.5px 0 rgba(255,255,255,.35)',
        'color:#fff',
        'font-size:' + px(14) ,
        '-webkit-tap-highlight-color:transparent'
      ].join(';');
      return b;
    }
    function mkOption(label, hint) {
      var b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<div style="font-size:' + px(16) + ';font-weight:600">' + label +
        '</div><div style="font-size:' + px(13) + ';opacity:.7;margin-top:' + px(3) + '">' +
        hint + '</div>';
      b.style.cssText = [
        'display:block',
        'width:100%',
        'box-sizing:border-box',
        'text-align:left',
        'padding:' + px(14) + ' ' + px(16) ,
        'border:0.5px solid rgba(255,255,255,.28)',
        'border-radius:' + px(20) ,
        'background:rgba(255,255,255,.10)',
        'box-shadow:inset 0 0.5px 0 rgba(255,255,255,.35)',
        'color:#fff',
        '-webkit-tap-highlight-color:transparent'
      ].join(';');
      return b;
    }

    // ---- 第一层：选择菜单（不弹键盘、不显示源码） ----
    var menu = document.createElement('div');
    menu.style.cssText = 'display:flex;flex-direction:column;gap:' + px(10) + ';';
    var optHtml = mkOption('页面源码', '看整页 HTML，点到哪里的字母就改哪里');
    var optJs = mkOption('运行 JS', '写一段 JavaScript 在当前页面执行');
    var optDesign = mkOption('整页文字可编辑', '直接点页面上的文字改，整活截图用');
    menu.appendChild(optHtml);
    menu.appendChild(optJs);
    menu.appendChild(optDesign);

    // ---- 第二层：编辑区（点进文字位置才弹键盘） ----
    var editView = document.createElement('div');
    editView.style.cssText =
      'display:none;flex-direction:column;gap:' + px(10) + ';flex:1;min-height:0';

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:' + px(8) + ';flex-wrap:wrap';
    var backBtn = mkBtn('‹ 返回');
    var fontDownBtn = mkBtn('字号 −');
    var fontUpBtn = mkBtn('字号 ＋');
    var applyBtn = mkBtn('应用');
    applyBtn.style.background = 'rgba(10,132,255,.65)';
    row.appendChild(backBtn);
    row.appendChild(fontDownBtn);
    row.appendChild(fontUpBtn);
    row.appendChild(applyBtn);

    // 代码编辑器：底层是语法高亮层，上层是透明文字的输入层，
    // 光标和选区在输入层，颜色在高亮层，两层滚动同步
    var codeWrap = document.createElement('div');
    codeWrap.style.cssText = [
      'flex:1',
      'min-height:0',
      'display:flex',
      'border:0.5px solid rgba(255,255,255,.22)',
      'border-radius:' + px(16) ,
      'background:rgba(10,12,20,.55)',
      'overflow:hidden'
    ].join(';');

    var CODE_FONT = 'ui-monospace,SFMono-Regular,Menlo,monospace';
    var gutter = document.createElement('div');
    gutter.style.cssText = [
      'position:relative',
      'z-index:2',
      'flex:none',
      'width:' + px(38) ,
      'padding:' + px(12) + ' ' + px(8) + ' ' + px(12) + ' 0',
      'box-sizing:border-box',
      'text-align:right',
      'font-family:' + CODE_FONT,
      'font-size:' + px(12.5) ,
      'line-height:1.55',
      'color:rgba(255,255,255,.32)',
      'background:rgba(255,255,255,.04)',
      'overflow:hidden',
      'white-space:pre',
      '-webkit-user-select:none',
      'user-select:none'
    ].join(';');

    var stack = document.createElement('div');
    stack.style.cssText = 'position:relative;flex:1;min-width:0;overflow:hidden';

    var hl = document.createElement('pre');
    hl.setAttribute('aria-hidden', 'true');
    hl.style.cssText = [
      'position:absolute',
      'top:0',
      'left:0',
      'min-width:100%',
      'width:max-content',
      'min-height:100%',
      'margin:0',
      'padding:' + px(12) + ' 40vw ' + px(12) + ' ' + px(12) ,
      'box-sizing:border-box',
      'font-family:' + CODE_FONT,
      'font-size:' + px(12.5) ,
      'line-height:1.55',
      'color:#d6deeb',
      'white-space:pre',
      'overflow:hidden',
      'pointer-events:none'
    ].join(';');

    var area = document.createElement('textarea');
    area.setAttribute('autocapitalize', 'off');
    area.setAttribute('autocomplete', 'off');
    area.setAttribute('autocorrect', 'off');
    area.setAttribute('spellcheck', 'false');
    area.setAttribute('wrap', 'off');
    area.style.cssText = [
      'position:absolute',
      'inset:0',
      'width:100%',
      'height:100%',
      'box-sizing:border-box',
      'border:0',
      'outline:none',
      'resize:none',
      'background:transparent',
      'padding:' + px(12) + ' 40vw ' + px(12) + ' ' + px(12) ,
      'font-family:' + CODE_FONT,
      'font-size:' + px(12.5) ,
      'line-height:1.55',
      'color:transparent',
      'caret-color:#fff',
      'white-space:pre',
      'overflow:auto',
      'touch-action:pan-x pan-y',
      '-webkit-user-select:text',
      'user-select:text'
    ].join(';');

    stack.appendChild(hl);
    stack.appendChild(area);
    codeWrap.appendChild(gutter);
    codeWrap.appendChild(stack);

    function esc(t) {
      return t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
    function highlight(code) {
      var out = esc(code);
      if (editorMode === 'html') {
        out = out
          .replace(/(&lt;\!--[\s\S]*?--&gt;)/g,
            '<span style="color:#637777;font-style:italic">$1</span>')
          .replace(/(&lt;\/?)([a-zA-Z][\w-]*)/g,
            '$1<span style="color:#ff7a93">$2</span>')
          .replace(/([\w-]+)=(&quot;|")([^"]*?)\2/g,
            '<span style="color:#addb67">$1</span>=<span style="color:#ecc48d">"$3"</span>')
          .replace(/(&lt;!DOCTYPE[^&]*&gt;)/gi,
            '<span style="color:#82aaff">$1</span>');
      } else {
        out = out.split('\n').map(function (line) {
          var idx = line.indexOf('//');
          var codePart = idx >= 0 ? line.slice(0, idx) : line;
          var commentPart = idx >= 0 ? line.slice(idx) : '';
          codePart = codePart
            .replace(/('[^'\n]*'|"[^"\n]*")/g,
              '<span style="color:#ecc48d">$1</span>')
            .replace(/\b(var|let|const|function|return|if|else|for|while|new|typeof|document|window|console)\b/g,
              '<span style="color:#c792ea">$1</span>');
          if (commentPart) {
            commentPart = '<span style="color:#637777;font-style:italic">' +
              commentPart + '</span>';
          }
          return codePart + commentPart;
        }).join('\n');
      }
      return out + '\n';
    }
    function renderCode() {
      hl.innerHTML = highlight(area.value);
      var lines = area.value.split('\n').length;
      var nums = '';
      for (var i = 1; i <= lines; i++) nums += i + '\n';
      gutter.textContent = nums;
      syncScroll();
    }
    function syncScroll() {
      hl.style.transform = 'translate(' + (-area.scrollLeft) + 'px,' +
        (-area.scrollTop) + 'px)';
      gutter.scrollTop = area.scrollTop;
    }
    var codeFontSize = 12.5 * K;
    function applyCodeFont() {
      codeFontSize = Math.min(20 * K, Math.max(6 * K, codeFontSize));
      [gutter, hl, area].forEach(function (el) {
        el.style.fontSize = codeFontSize + 'px';
      });
      syncScroll();
    }
    fontDownBtn.addEventListener('click', function () {
      codeFontSize -= K; applyCodeFont();
    });
    fontUpBtn.addEventListener('click', function () {
      codeFontSize += K; applyCodeFont();
    });
    // 双指捏合缩放代码字号（页面缩放被锁住，改字号代替）
    var pinchDist = 0;
    var pinchSize = 12.5 * K;
    codeWrap.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY);
        pinchSize = codeFontSize;
      }
    }, { passive: true });
    codeWrap.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinchDist > 0) {
        e.preventDefault();
        var d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY);
        codeFontSize = pinchSize * d / pinchDist;
        applyCodeFont();
      }
    }, { passive: false });

    area.addEventListener('input', renderCode);
    area.addEventListener('blur', function () {
      setTimeout(function () {
        if (document.activeElement !== area &&
            editView.style.display !== 'none') {
          wrap.style.top = px(12);
          wrap.style.bottom = 'auto';
          wrap.style.height = (window.innerHeight - 24 * K) + 'px';
        }
      }, 0);
    });
    area.addEventListener('scroll', syncScroll);

    var status = document.createElement('div');
    status.style.cssText = 'font-size:' + px(13) + ';opacity:.75;min-height:' + px(18) + ';';

    editView.appendChild(row);
    editView.appendChild(codeWrap);
    editView.appendChild(status);

    function fadeIn(el) {
      if (el.animate) {
        el.animate(
          [{ opacity: 0, transform: 'scale(.97)' },
           { opacity: 1, transform: 'scale(1)' }],
          { duration: 280, easing: 'cubic-bezier(.34,1.3,.64,1)' });
      }
    }
    function showMenu() {
      if (document.activeElement) document.activeElement.blur();
      title.textContent = '想改什么？（只改当前页面，刷新恢复）';
      menu.style.display = 'flex';
      editView.style.display = 'none';
      // 菜单就几个按钮，做成居中小卡片，别占满屏留大片空白
      wrap.style.top = '50%';
      wrap.style.bottom = 'auto';
      wrap.style.height = 'auto';
      wrap.style.transform = 'translateY(-50%)';
      wrap.style.maxHeight = 'calc(100vh - ' + px(24) + ')';
      wrap.style.maxWidth = px(520);
      wrap.style.margin = '0 auto';
      wrap.style.overflowY = 'auto';
      fadeIn(menu);
      wrap.style.transition = 'top .3s ease, height .3s ease';
    }
    function showEdit(mode) {
      editorMode = mode;
      menu.style.display = 'none';
      editView.style.display = 'flex';
      wrap.style.transform = '';
      wrap.style.maxHeight = '';
      wrap.style.maxWidth = '';
      wrap.style.margin = '';
      wrap.style.overflowY = '';
      wrap.style.top = px(12);
      wrap.style.bottom = 'auto';
      wrap.style.height = (window.innerHeight - 24 * K) + 'px';
      wrap.style.transition = 'top .25s cubic-bezier(.32,.72,.24,1), height .25s cubic-bezier(.32,.72,.24,1)';
      fitEditor();
      if (mode === 'html') {
        title.textContent = '页面源码';
        var clone = document.documentElement.cloneNode(true);
        clone.removeAttribute('data-safari-f12-open');
        // 剔除脚本注入的界面元素，只留网站本身
        Array.prototype.forEach.call(
          clone.querySelectorAll('body > button, body > div'),
          function (el) {
            if (el === btn || el === editor || el === dragBar ||
                el === exitPill) el.remove();
          });
        var erudaHost = clone.querySelector('#eruda');
        if (erudaHost) erudaHost.remove();
        // 按特征兜底：带 contenteditable=false 的顶层元素多为脚本界面
        Array.prototype.forEach.call(
          clone.querySelectorAll('body > [contenteditable="false"], html > [contenteditable="false"], #safari-f12-overlay'),
          function (el) { el.remove(); });
        area.value = '<!DOCTYPE html>\n' + clone.outerHTML;
        status.textContent = '上下滑找到要改的地方，点到字母位置键盘才会弹出来。改完点「应用」。';
      } else {
        title.textContent = '运行 JS';
        area.value = '// 在这里写 JavaScript，点「应用」执行\n' +
          '// 改完只对当前页面生效，刷新就恢复\n' +
          '//\n' +
          '// 例子（删掉前面的 // 就能用）：\n' +
          "// document.title = '新标题';\n" +
          "// document.body.style.background = 'pink';\n" +
          "// alert('你好');";
        status.textContent = '点进输入框写 JavaScript，点「应用」执行。';
      }
      area.scrollTop = 0;
      area.scrollLeft = 0;
      renderCode();
      wrap.style.transition = 'top .3s ease, height .3s ease';
      fadeIn(editView);
      // 不自动聚焦：键盘等他自己点到文字位置再弹
    }

    optHtml.addEventListener('click', function () { showEdit('html'); });
    optJs.addEventListener('click', function () { showEdit('js'); });
    optDesign.addEventListener('click', function () {
      setDesignMode(document.designMode !== 'on');
      closeEditor();
    });
    backBtn.addEventListener('click', showMenu);

    applyBtn.addEventListener('click', function () {
      try {
        if (editorMode === 'js') {
          var result = (0, eval)(area.value);
          closeEditor();
          showToast('已执行，刷新后恢复');
          status.textContent = '已执行' +
            (result !== undefined ? '，返回值：' + String(result) : '。');
        } else {
          // 先记住每个视频的进度/暂停/倍速，换完源码再恢复，
          // 不然新视频元素会从头播
          var saved = Array.prototype.map.call(
            document.querySelectorAll('video'), function (v) {
              return {
                time: v.currentTime, paused: v.paused,
                rate: v.playbackRate, volume: v.volume, muted: v.muted
              };
            });
          var doc = new DOMParser().parseFromString(area.value, 'text/html');
          document.title = doc.title;
          document.body.innerHTML = doc.body.innerHTML;
          var videos = document.querySelectorAll('video');
          Array.prototype.forEach.call(videos, function (v, i) {
            var st = saved[i];
            if (!st) return;
            var restore = function () {
              try {
                v.currentTime = st.time;
                v.playbackRate = st.rate;
                v.volume = st.volume;
                v.muted = st.muted;
                if (!st.paused) v.play();
              } catch (e) { /* 忽略 */ }
            };
            if (v.readyState >= 1) restore();
            else v.addEventListener('loadedmetadata', restore, { once: true });
          });
          // 把扳手按钮和编辑器重新挂回去（body 内容被换掉了）
          document.documentElement.appendChild(btn);
          if (editor && editor.parentNode) document.documentElement.appendChild(editor);
          status.textContent = '已应用。刷新页面恢复原样。';
          closeEditor();
          showToast('已应用，刷新后恢复');
        }
      } catch (e) {
        status.textContent = '出错了：' + e.message;
      }
    });

    wrap.appendChild(title);
    wrap.appendChild(menu);
    wrap.appendChild(editView);
    wrap.querySelectorAll('button').forEach(function (b) {
      var origBg = b.style.background;
      b.style.transition = 'transform .18s cubic-bezier(.34,1.56,.64,1), background .18s ease';
      b.addEventListener('touchstart', function () {
        b.style.transform = 'scale(.94)';
        b.style.background = 'rgba(255,255,255,.32)';
      }, { passive: true });
      ['touchend', 'touchcancel'].forEach(function (ev) {
        b.addEventListener(ev, function () {
          b.style.transform = '';
          b.style.background = origBg;
        }, { passive: true });
      });
    });
    return { wrap: wrap, area: area, showMenu: showMenu };
  }

  // 整页编辑时拦住页面自己的按钮/链接点击：
  // 像「线路1/线路2」这种文字其实是换源按钮，点下去编辑等于按了换源，
  // 每条线路是独立视频源、各自记着进度，所以会跳到固定某一帧。
  var exitPill = null;
  function guardClick(e) {
    if (document.designMode !== 'on') return;
    if (editor && editor.contains(e.target)) return;
    if (e.target === btn || btn.contains(e.target)) return;
    if (exitPill && (e.target === exitPill || exitPill.contains(e.target))) return;
    var hit = e.target.closest &&
      e.target.closest('a,button,input,select,textarea,label,[onclick],[role="button"]');
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }
  document.addEventListener('click', guardClick, true);

  function positionExitPill() {
    if (!exitPill || exitPill.style.display === 'none') return;
    var vv = window.visualViewport;
    if (!vv) return;
    var scale = vv.scale || 1;
    exitPill.style.left = (vv.offsetLeft + vv.width / 2) + 'px';
    exitPill.style.top = (vv.offsetTop + vv.height - 28 / scale) + 'px';
    exitPill.style.bottom = 'auto';
    exitPill.style.transform =
      'translate(-50%, -100%) scale(' + (1 / scale) + ')';
    exitPill.style.transformOrigin = 'bottom center';
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', positionExitPill);
    window.visualViewport.addEventListener('scroll', positionExitPill);
  }

  function setDesignMode(on) {
    document.designMode = on ? 'on' : 'off';
    btn.style.display = on ? 'none' : 'flex'; // 编辑时扳手消失，免得点它弹键盘
    ['safari-desktop-toggle', 'safari-fullscreen-btn'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = on ? 'none' : 'flex';
    });
    if (on && !exitPill) {
      exitPill = document.createElement('div');
      exitPill.setAttribute('contenteditable', 'false');
      exitPill.style.cssText = [
        'position:fixed',
        'bottom:calc(28px + env(safe-area-inset-bottom))',
        'left:50%',
        'transform:translateX(-50%)',
        'z-index:2147483646',
        'display:flex',
        'gap:10px'
      ].join(';');
      function mkPill(label, bg) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = [
          'padding:10px 18px',
          'border:0.5px solid rgba(255,255,255,.38)',
          'border-radius:999px',
          'background:' + bg,
          '-webkit-backdrop-filter:blur(20px) saturate(180%)',
          'backdrop-filter:blur(20px) saturate(180%)',
          'box-shadow:0 8px 24px rgba(0,0,0,.25), inset 0 0.5px 0 rgba(255,255,255,.45)',
          'color:#fff',
          'font-size:14px',
          'font-weight:600',
          'white-space:nowrap',
          '-webkit-user-select:none',
          'user-select:none',
          '-webkit-touch-callout:none',
          '-webkit-tap-highlight-color:transparent'
        ].join(';');
        return b;
      }
      var backPill = mkPill('‹ 返回', 'rgba(40,40,46,.55)');
      var quitPill = mkPill('✎ 完成', 'rgba(10,132,255,.55)');
      backPill.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setDesignMode(false);
        openEditor(); // 回到选择菜单
      }, true);
      quitPill.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setDesignMode(false);
      }, true);
      exitPill.appendChild(backPill);
      exitPill.appendChild(quitPill);
    }
    if (exitPill) {
      if (on && !exitPill.parentNode) document.documentElement.appendChild(exitPill);
      exitPill.style.display = on ? 'flex' : 'none';
      if (on) positionExitPill();
    }
  }

  function fitEditor() {
    if (!editor || editor.style.display === 'none') return;
    if (editor.style.transform) return; // 菜单居中模式不用适配
    var vv = window.visualViewport;
    if (!vv) return;
    if (vv.height > window.innerHeight * 0.85) {
      // 键盘已收起：恢复铺满
      var K2 = desktopK();
      editor.style.top = (12 * K2) + 'px';
      editor.style.bottom = 'auto';
      editor.style.height = (window.innerHeight - 102 * K2) + 'px';
      editor.style.padding = (16 * K2) + 'px';
      editor.style.boxSizing = 'border-box';
      return;
    }
    editor.style.top = (vv.offsetTop + 12 * desktopK()) + 'px';
    editor.style.height = Math.max(200, vv.height - 24 * desktopK()) + 'px';
    editor.style.bottom = 'auto';
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitEditor);
    window.visualViewport.addEventListener('scroll', fitEditor);
  }

  var savedViewport = null;
  function lockZoom() {
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1';
      document.head.appendChild(meta);
    }
    if (savedViewport === null) savedViewport = meta.content;
    // 字号小于 16px 时 iOS 聚焦会自动放大页面，锁住最大缩放可阻止
    meta.content = savedViewport.replace(/,?\s*(maximum-scale|user-scalable)=[^,]*/g, '') +
      ', maximum-scale=1, user-scalable=no';
  }
  function unlockZoom() {
    if (savedViewport === null) return;
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta) meta.content = savedViewport;
    savedViewport = null;
  }

  function openEditor() {
    wake();
    if (shown) return; // F12 开着时长按不抢窗口，先短按关掉它
    if (document.designMode === 'on') return;
    lockZoom();
    if (editor && editor._k !== desktopK()) {
      editor.remove();
      editor = null;
    }
    if (!editor) {
      var built = buildEditor();
      editor = built.wrap;
      editor._area = built.area;
      editor._showMenu = built.showMenu;
      editor._k = desktopK();
    }
    if (!editor.parentNode) document.documentElement.appendChild(editor);
    editor.style.display = 'flex';
    try { window.getSelection().removeAllRanges(); } catch (e) { /* 忽略 */ }
    editor._showMenu(); // 先选择，不弹键盘、不甩源码
    if (editor.animate) {
      editor.animate(
        [{ opacity: 0, transform: 'translateY(-50%) scale(.9)' },
         { opacity: 1, transform: 'translateY(-50%) scale(1)' }],
        { duration: 380, easing: 'cubic-bezier(.34,1.45,.64,1)' });
    }
    announce();
    fitEditor();
  }

  function showToast(text) {
    var toast = document.createElement('div');
    toast.textContent = text;
    toast.style.cssText = 'position:fixed;left:50%;top:50%;' +
      'transform:translate(-50%,-50%);z-index:2147483647;' +
      'padding:14px 26px;border-radius:999px;color:#fff;' +
      'font:600 16px -apple-system,system-ui,sans-serif;' +
      'background:rgba(32,32,38,.55);border:0.5px solid rgba(255,255,255,.35);' +
      '-webkit-backdrop-filter:blur(28px) saturate(180%);' +
      'backdrop-filter:blur(28px) saturate(180%);pointer-events:none;';
    document.documentElement.appendChild(toast);
    if (toast.animate) {
      toast.animate(
        [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.9)' },
         { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .25 },
         { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .75 },
         { opacity: 0, transform: 'translate(-50%,-50%) scale(.94)' }],
        { duration: 2500, easing: 'ease-out' }).onfinish = function () {
          toast.remove();
        };
    } else {
      setTimeout(function () { toast.remove(); }, 2500);
    }
  }
  var closingEditor = false;
  function closeEditor() {
    if (editor && editor.style.display !== 'none' && !closingEditor &&
        editor.animate) {
      closingEditor = true;
      var base = editor.style.transform || '';
      var anim = editor.animate(
        [{ opacity: 1, transform: base + ' scale(1)' },
         { opacity: 0, transform: base + ' scale(.94)' }],
        { duration: 240, easing: 'ease-out' });
      anim.onfinish = function () {
        closingEditor = false;
        if (editor) editor.style.display = 'none';
        announce();
      };
    } else if (editor) {
      editor.style.display = 'none';
    }
    unlockZoom();
    announce();
    if (document.activeElement) document.activeElement.blur();
  }

  // ---------- 点按 / 长按区分 ----------
  var pressTimer = null;
  var longPressed = false;

  btn.addEventListener('touchstart', function () {
    wake();
    pressing = true; btn.style.transform = 'scale(' + (0.94 / (calibrateBtn.rel || 1)) + ')'; // 按下去液态玻璃式收缩
    btn.style.background = 'rgba(255,255,255,.32)';
    longPressed = false;
    pressTimer = setTimeout(function () {
      longPressed = true;
      btn.style.transform = 'scale(' + (1.05 / (calibrateBtn.rel || 1)) + ')';
      setTimeout(function () { btn.style.transform = ''; }, 180);
      openEditor();
    }, 550);
  }, { passive: true });

  function cancelPress() {
    clearTimeout(pressTimer);
    pressing = false;
    btn.style.background = 'rgba(28,28,30,.55)';
  }
  var dragState = null;
  var dragged = false;
  btn.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    var r = btn.getBoundingClientRect();
    dragState = { x: t.clientX, y: t.clientY, left: r.left, top: r.top };
    dragged = false;
  }, { passive: true });
  btn.addEventListener('pointermove', function (e) {
    if (!dragState) return;
    var dx = e.clientX - dragState.x;
    var dy = e.clientY - dragState.y;
    if (!dragged && Math.hypot(dx, dy) < 8) return;
    dragged = true;
    cancelPress();
    e.preventDefault();
    var bw = btn.getBoundingClientRect().width;
    var left = Math.max(4, Math.min(window.innerWidth - bw - 4,
      dragState.left + dx));
    var top = Math.max(4, Math.min(window.innerHeight - bw - 4,
      dragState.top + dy));
    btn.style.transform = 'scale(' + (1 / (calibrateBtn.rel || 1)) + ')';
    btn.style.left = left + 'px';
    btn.style.top = top + 'px';
    btn.style.right = 'auto';
    btn.style.bottom = 'auto';
  }, { passive: false });
  btn.addEventListener('touchend', function () {
    if (dragged) {
      try {
        var r2 = btn.getBoundingClientRect();
        var vv2 = window.visualViewport;
        var unit2 = desktopK() /
          ((vv2 ? vv2.scale : 1) / (calibrateBtn.baseScale || 1));
        posFrac = {
          mr: Math.max(4, ((vv2 ? vv2.width : window.innerWidth) -
            r2.right) / unit2),
          mb: Math.max(4, ((vv2 ? vv2.height : window.innerHeight) -
            r2.bottom) / unit2)
        };
        localStorage.setItem('safari-f12-btn-frac-v2',
          JSON.stringify(posFrac));
      } catch (e) {}
    }
    dragState = null;
  });
  // 位置按屏幕比例记，桌面/手机切换不错位
  var posFrac = null;
  try {
    var sp = null;
    if (sp && typeof sp.mr === 'number') posFrac = sp;
  } catch (e) {}

  btn.addEventListener('touchend', cancelPress, { passive: true });
  btn.addEventListener('touchcancel', cancelPress, { passive: true });

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (longPressed) { longPressed = false; return; }
    togglePanel();
  }, true);

  // 面板/菜单开着时，点窗口外只用来关闭，绝不透传给网页：
  // 不然点空白关窗口的同时会误触网页按钮、链接、视频控件。
  function outsideUI(target) {
    if (target === btn || btn.contains(target)) return false;
    if (editor && editor.parentNode && editor.style.display !== 'none' &&
        editor.contains(target)) return false;
    var host = document.querySelector('#eruda');
    if (host && (target === host || host.contains(target))) return false;
    if (dragBar && dragBar.contains(target)) return false;
    if (exitPill && (target === exitPill || exitPill.contains(target))) return false;
    return true;
  }
  function windowOpen() {
    var editorOpen = editor && editor.parentNode &&
      editor.style.display !== 'none';
    return editorOpen || shown;
  }
  function swallow(e) {
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  }
  // 等效于一层透明遮罩：窗口开着时窗口外的轻点归窗口管，
  // 只负责关闭，永不落到网页链接/按钮上。
  var lastOutsideClose = 0;
  function closeFromOutside() {
    var now = Date.now();
    if (now - lastOutsideClose < 400) return;
    lastOutsideClose = now;
    var menuMode = editor && editor.parentNode &&
      editor.style.display !== 'none' && editor.style.transform;
    if (menuMode) { closeEditor(); wake(); return; }
    var editorOpen = editor && editor.parentNode &&
      editor.style.display !== 'none';
    if (editorOpen) { closeEditor(); wake(); return; }
    if (shown && window.eruda) {
      shown = false;
      (function () {
          var panel = panelEl();
          if (panel) { panel.style.transition = 'opacity .3s ease'; panel.style.opacity = '0'; }
          setTimeout(function () {
            window.eruda.hide();
            if (panel) { panel.style.visibility = 'hidden'; panel.style.opacity = ''; }
          }, 300);
          var ov = document.querySelector('#safari-f12-overlay');
          if (ov) ov.style.display = 'none';
          try {
            var root = erudaRoot();
            var entry = root && root.querySelector('.eruda-entry-btn');
            if (entry) entry.style.display = 'none';
          } catch (e) {}
          setTimeout(function () {
            if (typeof calibrateBtn === 'function') {
              calibrateBtn._sig = '';
              calibrateBtn();
            }
          }, 60);
        })();
      document.documentElement.style.background = '';
      try {
        var bg = window.getComputedStyle(document.body).backgroundColor;
        var theme = document.querySelector('meta[name="theme-color"]');
        
        document.documentElement.style.backgroundColor = bg;
        setTimeout(function () {
          window.scrollBy(0, 1);
          window.scrollBy(0, -1);
        }, 50);
      } catch (e) { /* 忽略 */ }
      if (document.body) {
        document.body.style.marginBottom = '';
        document.body.style.paddingBottom = '';
      }
      applyPanelHeight();
      announce();
      calibrateBtn._sig = '';
      wake();
    }
  }
  document.addEventListener('click', function (e) {
    if (!windowOpen() || !outsideUI(e.target)) return;
    swallow(e);
    closeFromOutside();
  }, true);
  // 真透明遮罩层：窗口开着时铺满屏幕，盖在网页之上、窗口之下。
  // 点它只关闭窗口，手指根本碰不到下面的网页链接/按钮/视频控件。
  var overlay = document.createElement('div');
  overlay.id = 'safari-f12-overlay';
  overlay.setAttribute('contenteditable', 'false');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483645;' +
    'background:transparent;display:none;-webkit-tap-highlight-color:transparent;';
  document.documentElement.appendChild(overlay);
  overlay.addEventListener('touchstart', function (e) {
    e.preventDefault(); e.stopPropagation();
  }, { passive: false });
  overlay.addEventListener('touchend', function (e) {
    e.preventDefault(); e.stopPropagation();
    closeFromOutside();
  }, { passive: false });
  overlay.addEventListener('click', function (e) {
    e.preventDefault(); e.stopPropagation();
    closeFromOutside();
  }, true);
  setInterval(function () {
    var want = windowOpen() ? 'block' : 'none';
    if (overlay.style.display !== want) overlay.style.display = want;
    var host = document.querySelector('#eruda');
    if (host && host.style.zIndex !== '2147483647') {
      host.style.position = 'relative';
      host.style.zIndex = '2147483647';
    }
    if (host) { host.style.background = 'transparent'; if (host.style.visibility !== (shown ? '' : 'hidden')) host.style.visibility = shown ? '' : 'hidden'; }
    if (want === 'block' && !overlay.parentNode) {
      document.documentElement.appendChild(overlay);
    }
  }, 500);
  // 有些网页在 touchend 就触发动作，比 click 还早，一并拦下（仅轻点，滑动不拦）
  var tapStart = null;
  document.addEventListener('touchstart', function (e) {
    if (!windowOpen() || !outsideUI(e.target)) { tapStart = null; return; }
    var t = e.changedTouches[0];
    tapStart = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, true);
  document.addEventListener('touchend', function (e) {
    if (!tapStart || !windowOpen() || !outsideUI(e.target)) return;
    var t = e.changedTouches[0];
    var moved = Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y);
    var quick = Date.now() - tapStart.time < 500;
    tapStart = null;
    if (moved < 12 && quick) { swallow(e); closeFromOutside(); }
  }, true);

  document.addEventListener('touchstart', wake, { passive: true });

  // 扳手钉在手机屏幕上：right/bottom 锚定 + 反向缩放抵消捏合
  function calibrateBtn() {
    if (!btn.isConnected) {
      (document.body || document.documentElement).appendChild(btn);
      calibrateBtn._sig = '';
    }
    if (document.designMode !== 'on' &&
        document.documentElement.dataset.safariF12Open !== '1' &&
        btn.style.display === 'none') {
      btn.style.display = 'flex';
    }
    if (dragState) return;
    var k = desktopK();
    var vv = window.visualViewport;
    var scale = vv ? vv.scale : 1;
    // 放大倍数用可视区宽度算，比 scale 可靠
    calibrateBtn.baseScale = 402 / window.innerWidth;
    var rel = vv && vv.width ? window.innerWidth / vv.width
      : scale / (calibrateBtn.baseScale || 1);
    var mr = posFrac && typeof posFrac.mr === 'number' ? posFrac.mr : 14;
    var mb = posFrac && typeof posFrac.mb === 'number' ? posFrac.mb : 24;
    mr = Math.max(8, Math.min(344, mr));
    mb = Math.max(8, Math.min(646, mb));
    var sig = [k.toFixed(3), rel.toFixed(3), mr, mb, pressing ? 1 : 0].join('|');
    if (btn.style.left !== 'auto' || btn.style.top !== 'auto') {
      calibrateBtn._sig = '';
    }
    if (calibrateBtn._sig === sig) return;
    calibrateBtn._sig = sig;
    btn.style.zoom = '';
    btn.style.width = (44 * k) + 'px';
    btn.style.height = (44 * k) + 'px';
    var svg = btn.querySelector('svg');
    if (svg) {
      svg.setAttribute('width', 22 * k);
      svg.setAttribute('height', 22 * k);
      svg.style.width = (22 * k) + 'px';
      svg.style.height = (22 * k) + 'px';
      svg.style.flex = 'none'; svg.style.transform = 'none';
      svg.style.minWidth = (22 * k) + 'px';
    }
    btn.style.left = 'auto';
    btn.style.top = 'auto';
    btn.style.right = (mr * k) + 'px';
    btn.style.bottom = (mb * k) + 'px';
    btn.style.transformOrigin = 'center';
    if (!pressing) btn.style.transform = 'none';
    calibrateBtn.rel = rel;
    calibrateBtn.k = k;
  }
  var pressing = false;
  setInterval(calibrateBtn, 500);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', calibrateBtn);
    window.visualViewport.addEventListener('scroll', calibrateBtn);
  }
  setTimeout(calibrateBtn, 100);
  var orientTimer = null;
  function onOrient() {
    clearTimeout(orientTimer);
    orientTimer = setTimeout(function () {
      calibrateBtn._sig = '';
      calibrateBtn();
      if (shown) { glassPanel(); applyPanelHeight(); }
      if (editor && editor.style.display !== 'none') fitEditor();
    }, 120);
  }
  window.addEventListener('orientationchange', onOrient);
  window.addEventListener('resize', onOrient);

  btn.style.opacity = '0';
  (document.body || document.documentElement).appendChild(btn);
  wake();
})();
