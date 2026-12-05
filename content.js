/* Quick Calendar — 📅 bubble on text selection (like the Google Translate bubble) */
(() => {
  'use strict';
  if (window.top !== window || window.__vnCalLoaded) return;
  window.__vnCalLoaded = true;

  const P = globalThis.VNCalParser;
  const UI = globalThis.VNCalUI;
  if (!P || !UI) return;

  const clamp = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
  const settings = { enabled: true, alwaysShow: false, authuser: '', duration: 60, aiEnabled: false, quickAdd: false };
  try {
    chrome.storage.sync.get({ ...settings }, (s) => Object.assign(settings, s));
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'sync') for (const k in ch) settings[k] = ch[k].newValue;
    });
  } catch (e) {
    /* extension was just reloaded */
  }

  // Everything lives in a shadow DOM so the page's CSS can't affect it.
  const host = document.createElement('vncal-root');
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent =
    UI.CSS +
    `.vc-bubble{position:fixed;width:32px;height:32px;border-radius:50%;border:0;background:#fff;padding:0;cursor:pointer;
       display:flex;align-items:center;justify-content:center;
       box-shadow:0 1px 3px rgba(60,64,67,.3),0 4px 8px 3px rgba(60,64,67,.15);animation:vc-pop .12s ease-out}
     .vc-bubble:hover{background:#e8f0fe}
     .vc-panel{position:fixed;border-radius:12px;background:#fff;
       box-shadow:0 2px 6px rgba(60,64,67,.3),0 8px 24px rgba(60,64,67,.2);animation:vc-pop .12s ease-out}
     @keyframes vc-pop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}`;

  const bubble = document.createElement('button');
  bubble.type = 'button';
  bubble.className = 'vc-bubble';
  bubble.title = 'Add to Google Calendar';
  bubble.innerHTML = UI.ICON;
  bubble.hidden = true;

  const panel = document.createElement('div');
  panel.className = 'vc-panel';
  panel.hidden = true;

  shadow.append(style, bubble, panel);
  // Keep keystrokes inside the form from reaching the page (avoids triggering Gmail/YouTube shortcuts)
  ['keydown', 'keyup', 'keypress'].forEach((t) => shadow.addEventListener(t, (e) => e.stopPropagation()));

  const mount = () => {
    if (!host.isConnected) (document.body || document.documentElement).appendChild(host);
  };
  const hideBubble = () => {
    bubble.hidden = true;
  };
  let reqId = 0;
  const hidePanel = () => {
    panel.hidden = true;
    reqId++;
  };

  const form = UI.createForm(panel, {
    onSubmit(ev) {
      const url = P.buildCalendarUrl(ev, { authuser: settings.authuser, duration: settings.duration });
      try {
        chrome.runtime.sendMessage({ type: 'VNCAL_OPEN_URL', url });
      } catch (e) {
        window.open(url, '_blank', 'noopener');
      }
      hidePanel();
    },
    onCancel: hidePanel,
  });

  // ------------------------------------------------------- read selection + context
  const textOf = (el) =>
    String((el && (el.innerText || el.textContent)) || '')
      .replace(/[ \t ]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();
  const cellsText = (tr) => Array.from(tr.cells || []).map((c) => textOf(c).replace(/\n+/g, ' ')).join(' | ');

  function nearestHeading(node) {
    let best = null;
    for (const h of document.querySelectorAll('h1,h2,h3,h4,[role="heading"]')) {
      if (h.contains(node)) continue;
      if (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) best = h;
      else break;
    }
    return best ? textOf(best).replace(/\n+/g, ' ').slice(0, 200) : '';
  }

  function getContext(range, selText) {
    const ctx = { pageTitle: document.title.slice(0, 200), site: location.hostname };
    try {
      const h1 = document.querySelector('h1');
      if (h1) ctx.h1 = textOf(h1).replace(/\n+/g, ' ').slice(0, 200);
      let node = range && range.commonAncestorContainer;
      if (node && node.nodeType !== 1) node = node.parentElement;
      if (!node || node === document.body) return ctx;

      const parts = [];
      const tr = node.closest('tr');
      if (tr) {
        parts.push(cellsText(tr)); // table row: "MSc AI | Round 3 | 31/3/2027"
        const table = tr.closest('table');
        const head = table && table.querySelector('thead tr, tr');
        if (head && head !== tr) parts.push('Columns: ' + cellsText(head));
      }
      let block = node.closest('p,li,dd,dt,blockquote,td,th,div,section,article') || node;
      while (block.parentElement && block !== document.body && textOf(block).length < 200) block = block.parentElement;
      let around = textOf(block);
      if (around.length > 2400) {
        const i = Math.max(0, around.indexOf(selText.slice(0, 40)));
        around = around.slice(Math.max(0, i - 1200), i + 1200);
      }
      parts.push(around);
      ctx.around = parts.join('\n').slice(0, 3000);
      ctx.heading = nearestHeading(node);
    } catch (e) {
      /* context is optional; ignore errors */
    }
    return ctx;
  }

  function getSelected() {
    const a = document.activeElement;
    if (
      a &&
      (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|url)$/i.test(a.type))) &&
      typeof a.selectionStart === 'number'
    ) {
      const text = a.value.slice(a.selectionStart, a.selectionEnd);
      return { text, rect: null, ctx: { pageTitle: document.title, site: location.hostname, around: a.value.slice(0, 3000) } };
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return { text: '', rect: null, range: null };
    const range = sel.getRangeAt(sel.rangeCount - 1);
    const r = range.getBoundingClientRect();
    return { text: sel.toString(), rect: r && (r.width || r.height) ? r : null, range };
  }

  // ------------------------------------------------------------------ open form
  const baseDetails = (text) => (text ? '— Quote: ' + text + '\n' : '') + 'Source: ' + location.href;

  async function openPanel(text, x, y, ctx) {
    mount();
    hideBubble();
    const id = ++reqId;
    let ev;
    try {
      ev = P.parseEvent(text || '', new Date(), ctx);
    } catch (e) {
      ev = P.parseEvent('');
    }
    ev.details = baseDetails(text);
    form.fill(ev);
    panel.hidden = false;
    const w = panel.offsetWidth || 330;
    const h = (panel.offsetHeight || 420) + 40;
    let top = y + 10;
    if (top + h > innerHeight - 8) top = y - h - 28;
    panel.style.left = clamp(x - 20, 8, innerWidth - w - 8) + 'px';
    panel.style.top = clamp(top, 8, innerHeight - h - 8) + 'px';
    form.focus();

    if (!settings.aiEnabled || !text) {
      if (settings.quickAdd && ev.found.date) form.submit();
      return;
    }

    form.setStatus('AI is reading the page and filling in…', 'loading');
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'VNCAL_AI', text, ctx, guess: ev });
    } catch (e) {
      res = { ok: false, error: 'Lost connection to the extension. Please reload the page.' };
    }
    if (id !== reqId) return; // form was closed or reopened for another selection

    if (res && res.ok) {
      const a = res.ev;
      form.update({ ...a, details: (a.description ? a.description + '\n\n' : '') + baseDetails(text) });
      form.setStatus('✨ Filled in by AI. Check before saving.', 'ok');
      if (settings.quickAdd && !form.isDirty()) form.submit();
    } else if (res && res.skipped) {
      form.setStatus('');
    } else {
      form.setStatus('AI error: ' + ((res && res.error) || 'unknown') + ' Using the basic detection instead.', 'error');
    }
  }

  // ------------------------------------------------------------- mouse events
  let pending = null;

  document.addEventListener(
    'mouseup',
    (e) => {
      if (!settings.enabled || e.button !== 0) return;
      if (e.composedPath().includes(host)) return;
      setTimeout(() => {
        const sel = getSelected();
        const t = sel.text.trim();
        if (t.length < 3 || t.length > 3000) return hideBubble();
        let ev;
        try {
          ev = P.parseEvent(t);
        } catch (err) {
          return hideBubble();
        }
        if (!settings.alwaysShow && !ev.found.date && !ev.found.time) return hideBubble();
        const { rect } = sel;
        const x = rect ? rect.right : e.clientX;
        const y = rect ? rect.bottom : e.clientY;
        pending = { text: t, x: rect ? rect.left : x, y, ctx: sel.ctx || getContext(sel.range, t) };
        mount();
        bubble.style.left = clamp(x + 4, 4, innerWidth - 36) + 'px';
        bubble.style.top = clamp(y + 6, 4, innerHeight - 36) + 'px';
        bubble.hidden = false;
      }, 10);
    },
    true
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (e.composedPath().includes(host)) return;
      hideBubble();
      if (!panel.hidden) hidePanel();
    },
    true
  );
  window.addEventListener('scroll', hideBubble, true);
  bubble.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection
  bubble.addEventListener('click', () => pending && openPanel(pending.text, pending.x, pending.y, pending.ctx));

  // From the context menu or the Alt+Shift+C shortcut
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== 'VNCAL_OPEN_PANEL') return;
    const sel = getSelected();
    const t = (sel.text && sel.text.trim()) || msg.text || '';
    const ctx = sel.ctx || getContext(sel.range, t);
    openPanel(t, sel.rect ? sel.rect.left : innerWidth / 2 - 145, sel.rect ? sel.rect.bottom : 80, ctx);
    sendResponse({ ok: true });
  });
})();
