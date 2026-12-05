/* Quick Calendar — popup: paste text to add an event + settings */
(() => {
  'use strict';
  const P = globalThis.VNCalParser;
  const UI = globalThis.VNCalUI;
  const DEFAULTS = { enabled: true, alwaysShow: false, authuser: '', duration: 60, aiEnabled: false, quickAdd: false, model: '' };
  const $ = (id) => document.getElementById(id);

  const style = document.createElement('style');
  style.textContent = UI.CSS;
  document.head.appendChild(style);

  let settings = { ...DEFAULTS };
  const wrap = $('formWrap');
  let reqId = 0;

  const form = UI.createForm(wrap, {
    hideClose: true,
    onSubmit(ev) {
      chrome.tabs.create({ url: P.buildCalendarUrl(ev, { authuser: settings.authuser, duration: settings.duration }) });
      window.close();
    },
    onCancel() {
      reqId++;
      wrap.hidden = true;
      $('paste').hidden = false;
      $('raw').focus();
    },
  });

  $('parse').addEventListener('click', async () => {
    const text = $('raw').value.trim();
    const ev = P.parseEvent(text);
    if (text) ev.details = '— Quote: ' + text;
    form.fill(ev);
    $('paste').hidden = true;
    wrap.hidden = false;
    form.focus();
    if (!settings.aiEnabled || !text) return;
    const id = ++reqId;
    form.setStatus('AI is filling in the details…', 'loading');
    const res = await chrome.runtime.sendMessage({ type: 'VNCAL_AI', text, ctx: {}, guess: ev });
    if (id !== reqId) return;
    if (res && res.ok) {
      form.update({ ...res.ev, details: (res.ev.description ? res.ev.description + '\n\n' : '') + ev.details });
      form.setStatus('✨ Filled in by AI. Check before saving.', 'ok');
    } else if (res && !res.skipped) {
      form.setStatus('AI error: ' + res.error, 'error');
    } else form.setStatus('');
  });
  $('raw').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('parse').click();
  });
  $('raw').focus();

  chrome.storage.sync.get(DEFAULTS, (s) => {
    settings = s;
    $('enabled').checked = !!s.enabled;
    $('alwaysShow').checked = !!s.alwaysShow;
    $('authuser').value = s.authuser || '';
    $('duration').value = String(s.duration || 60);
    $('aiEnabled').checked = !!s.aiEnabled;
    $('quickAdd').checked = !!s.quickAdd;
    $('model').value = s.model || '';
  });
  chrome.storage.local.get({ apiKey: '' }, (s) => {
    $('apiKey').value = s.apiKey || '';
  });

  const save = () => {
    settings = {
      enabled: $('enabled').checked,
      alwaysShow: $('alwaysShow').checked,
      authuser: $('authuser').value.trim(),
      duration: Number($('duration').value) || 60,
      aiEnabled: $('aiEnabled').checked,
      quickAdd: $('quickAdd').checked,
      model: $('model').value.trim(),
    };
    chrome.storage.sync.set(settings);
  };
  ['enabled', 'alwaysShow', 'duration', 'aiEnabled', 'quickAdd'].forEach((id) => $(id).addEventListener('change', save));
  ['authuser', 'model'].forEach((id) => $(id).addEventListener('input', save));
  $('apiKey').addEventListener('input', () => {
    chrome.storage.local.set({ apiKey: $('apiKey').value.trim() });
    if ($('apiKey').value.trim() && !$('aiEnabled').checked) {
      $('aiEnabled').checked = true;
      save();
    }
  });

  $('testAI').addEventListener('click', async () => {
    const out = $('aiResult');
    out.className = '';
    out.textContent = 'Testing…';
    await chrome.storage.local.set({ apiKey: $('apiKey').value.trim() });
    const res = await chrome.runtime.sendMessage({
      type: 'VNCAL_AI',
      force: true,
      text: '31/3/2027',
      ctx: { pageTitle: 'MSc Artificial Intelligence | University of Edinburgh', around: 'Application deadline (Round 3): 31/3/2027' },
      guess: {},
    });
    if (res && res.ok) {
      out.className = 'ok';
      out.textContent = `OK: “${res.ev.title}” · ${res.ev.date}`;
    } else {
      out.className = 'err';
      out.textContent = (res && res.error) || 'Unknown error';
    }
  });
})();
