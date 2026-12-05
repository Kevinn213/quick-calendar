/* Quick Calendar — service worker: context menu, keyboard shortcut, AI calls, opening Google Calendar */
importScripts('parser.js', 'ai.js');

const DEFAULTS = { enabled: true, alwaysShow: false, authuser: '', duration: 60, aiEnabled: false, quickAdd: false, model: '' };

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'vncal-add', title: 'Add to Google Calendar', contexts: ['selection'] });
  });
});

// Calls Gemini. The key lives in chrome.storage.local (this device only, never synced).
async function aiFill({ text, ctx, guess, force }) {
  const s = await chrome.storage.sync.get(DEFAULTS);
  if (!s.aiEnabled && !force) return { ok: false, skipped: true };
  const { apiKey, apiBase } = await chrome.storage.local.get({ apiKey: '', apiBase: '' });
  try {
    const ev = await VNCalAI.callGemini({ apiKey, model: s.model || VNCalAI.DEFAULT_MODEL, apiBase }, { text, ctx: ctx || {}, guess: guess || {} });
    return { ok: true, ev };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// Fallback when the page cannot run the content script (PDF viewer, chrome:// pages, tabs opened before install…)
async function openDirect(tab, text) {
  const s = await chrome.storage.sync.get(DEFAULTS);
  const ev = VNCalParser.parseEvent(text || '');
  const src = tab && tab.url && /^https?:/.test(tab.url) ? 'Source: ' + tab.url : '';
  ev.details = [text && '— Quote: ' + text, src].filter(Boolean).join('\n');
  if (s.aiEnabled && text) {
    const r = await aiFill({ text, ctx: { pageTitle: tab && tab.title }, guess: ev });
    if (r.ok) Object.assign(ev, r.ev, { details: (r.ev.description ? r.ev.description + '\n\n' : '') + ev.details });
  }
  const url = VNCalParser.buildCalendarUrl(ev, { authuser: s.authuser, duration: s.duration });
  chrome.tabs.create({ url, index: tab ? tab.index + 1 : undefined });
}

async function openPanel(tab, text) {
  if (!tab || tab.id == null || tab.id < 0) return openDirect(tab, text);
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'VNCAL_OPEN_PANEL', text }, { frameId: 0 });
  } catch (e) {
    if (text) openDirect(tab, text);
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'vncal-add') openPanel(tab, info.selectionText || '');
});

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'open-panel') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) openPanel(tab, '');
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'VNCAL_OPEN_URL' && typeof msg.url === 'string' && msg.url.startsWith('https://calendar.google.com/')) {
    chrome.tabs.create({ url: msg.url, index: sender.tab ? sender.tab.index + 1 : undefined });
  } else if (msg.type === 'VNCAL_AI') {
    aiFill(msg).then(sendResponse);
    return true; // respond asynchronously
  }
});
