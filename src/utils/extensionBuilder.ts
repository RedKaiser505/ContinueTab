export type ExtensionEdition = 'simple' | 'pro';
export type ExtensionBrowser = 'chrome' | 'firefox';

export interface ExtensionFile {
  name: string;
  language: string;
  description: string;
  content: string;
}

function buildManifestJson(edition: ExtensionEdition, browser: ExtensionBrowser = 'chrome'): string {
  const isFirefox = browser === 'firefox';
  const manifestObj: Record<string, unknown> = {
    manifest_version: 3,
    name:
      edition === 'simple'
        ? 'ContinueTab — OneTab for Media'
        : 'ContinueTab Pro — Timeline Studio & Auto-Resume',
    short_name: edition === 'simple' ? 'ContinueTab' : 'ContinueTab Pro',
    version: '1.0.0',
    description:
      edition === 'simple'
        ? 'One-click pinned tab that saves your video and audio timestamps so you can continue right where you left off.'
        : 'Auto-track playback positions across media sites, save OneTab-style pinned snapshots, pin cue notes, and export or import JSON backups.',
    permissions: ['tabs', 'storage', 'activeTab', 'contextMenus'],
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    action:
      edition === 'simple'
        ? {
            default_title: 'Open ContinueTab (Pinned Tab)',
            default_icon: {
              '16': 'icons/icon16.png',
              '48': 'icons/icon48.png',
            },
          }
        : {
            default_popup: 'popup.html',
            default_title: 'ContinueTab Pro',
            default_icon: {
              '16': 'icons/icon16.png',
              '48': 'icons/icon48.png',
            },
          },
    background: isFirefox
      ? { scripts: ['background.js'] }
      : { service_worker: 'background.js' },
    content_scripts: [
      {
        matches: ['https://*/*', 'http://*/*'],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
  };

  if (isFirefox) {
    manifestObj.browser_specific_settings = {
      gecko: {
        id: edition === 'simple' ? 'continuetab@continuetab.app' : 'continuetab-pro@continuetab.app',
        strict_min_version: '140.0',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    };
  } else {
    manifestObj.minimum_chrome_version = '102';
  }

  return `${JSON.stringify(manifestObj, null, 2)}\n`;
}

const SIMPLE_CONTENT_JS = `// ContinueTab Simple: reads active HTML5 video/audio playback time only when requested.
// Zero background polling, zero network requests.
(function () {
  function findPrimaryMedia() {
    const els = Array.from(document.querySelectorAll('video, audio'));
    if (!els.length) return null;
    const playing = els.find((el) => !el.paused && !el.ended && el.currentTime > 0);
    return playing || els.sort((a, b) => (b.duration || 0) - (a.duration || 0))[0] || null;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'CONTINUETAB_QUERY_MEDIA') {
      const media = findPrimaryMedia();
      if (!media || !Number.isFinite(media.duration) || media.duration < 5) {
        sendResponse({ payload: null });
        return true;
      }
      sendResponse({
        payload: {
          url: location.href,
          title: document.title || location.hostname,
          currentTime: Math.floor(media.currentTime || 0),
          duration: Math.floor(media.duration || 0)
        }
      });
      return true;
    }
    return false;
  });
})();
`;

const SIMPLE_BACKGROUND_JS = `// ContinueTab Simple: full OneTab-parity pinned tab extension + right-click context menus.
const STORAGE_KEY = 'continuetab_ext_state_v1';
const LIST_URL = chrome.runtime.getURL('tabs.html');

const DEFAULT_PREFS = {
  alwaysOpenPinned: true,
  closeAfterSave: true,
  ignorePinned: true,
  restoreMode: 'remove', // 'remove' | 'keep'
  duplicates: 'reject',  // 'reject' | 'allow'
};

function defaultState() {
  return { version: 2, prefs: { ...DEFAULT_PREFS }, groups: [], items: [], collections: [] };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const prefs = { ...DEFAULT_PREFS, ...(raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {}) };
  let groups = Array.isArray(raw.groups) ? raw.groups : [];
  // Migrate legacy v1 flat items array into one group
  if (!groups.length && Array.isArray(raw.items) && raw.items.length) {
    groups = [{
      id: 'grp_migrated',
      name: 'Saved tabs',
      createdAt: new Date().toISOString(),
      starred: false,
      locked: false,
      entries: raw.items,
    }];
  }
  return { version: 2, prefs, groups, items: Array.isArray(raw.items) ? raw.items : [], collections: Array.isArray(raw.collections) ? raw.collections : [] };
}

function stripTimestamp(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('t');
    u.searchParams.delete('start');
    u.searchParams.delete('time_continue');
    if (u.hash && u.hash.startsWith('#t=')) u.hash = '';
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function normalizeKey(rawUrl) {
  return stripTimestamp(rawUrl).toLowerCase().replace(/\\/$/, '');
}

function extractSeconds(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const param = u.searchParams.get('t') || u.searchParams.get('start') || u.searchParams.get('time_continue');
    if (param) {
      const m = param.match(/(?:(\\d+)h)?(?:(\\d+)m)?(?:(\\d+)s?)/i);
      if (m && (m[1] || m[2] || m[3])) {
        return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
      }
      if (/^\\d+$/.test(param)) return Number(param);
    }
    const hm = u.hash.match(/t=(\\d+)/i);
    if (hm) return Number(hm[1]);
  } catch {}
  return 0;
}

async function loadState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(data[STORAGE_KEY]);
}

async function saveState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

async function openOrFocusPinnedTab(activate) {
  const existing = await chrome.tabs.query({ url: LIST_URL });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, {
      active: activate !== false,
      pinned: true,
    });
    if (activate !== false && existing[0].windowId !== undefined) {
      try {
        await chrome.windows.update(existing[0].windowId, { focused: true });
      } catch {}
    }
    return existing[0];
  }
  return chrome.tabs.create({ url: LIST_URL, pinned: true, active: activate !== false });
}

async function readTabEntry(t) {
  if (!t || !t.url || t.url === LIST_URL || !/^https?:\\/\\//i.test(t.url)) return null;
  let payload = null;
  if (t.id !== undefined) {
    try {
      const res = await chrome.tabs.sendMessage(t.id, { type: 'CONTINUETAB_QUERY_MEDIA' });
      if (res && res.payload) payload = res.payload;
    } catch {}
  }
  const sourceUrl = (payload && payload.url) || t.url;
  const cleanUrl = stripTimestamp(sourceUrl);
  return {
    id: 'it_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
    title: String((payload && payload.title) || t.title || cleanUrl).slice(0, 220),
    url: cleanUrl,
    currentTime: Math.max(0, Math.floor(Number((payload && payload.currentTime) || extractSeconds(sourceUrl)) || 0)),
    duration: Math.max(0, Math.floor(Number((payload && payload.duration) || 0) || 0)),
    savedAt: new Date().toISOString(),
  };
}

function collectExistingKeys(state) {
  const set = new Set();
  for (const g of state.groups) {
    for (const e of g.entries || []) {
      set.add(normalizeKey(e.url));
    }
  }
  return set;
}

async function saveTabsAsGroup(tabs, opts) {
  const state = await loadState();
  const ignorePinned = state.prefs.ignorePinned !== false;
  const shouldClose = typeof opts?.close === 'boolean' ? opts.close : state.prefs.closeAfterSave !== false;
  const rejectDups = state.prefs.duplicates !== 'allow';
  const existingKeys = rejectDups ? collectExistingKeys(state) : new Set();

  const entries = [];
  const toClose = [];
  let skippedDups = 0;

  for (const t of tabs) {
    if (!t || !t.url || t.url === LIST_URL || !/^https?:\\/\\//i.test(t.url)) continue;
    if (ignorePinned && t.pinned) continue;
    const entry = await readTabEntry(t);
    if (!entry) continue;
    const key = normalizeKey(entry.url);
    if (rejectDups && existingKeys.has(key)) {
      skippedDups += 1;
      if (shouldClose && t.id !== undefined) toClose.push(t.id);
      continue;
    }
    existingKeys.add(key);
    entries.push(entry);
    if (shouldClose && t.id !== undefined) toClose.push(t.id);
  }

  if (entries.length > 0) {
    const label = opts?.label || new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    state.groups.unshift({
      id: 'grp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: label,
      createdAt: new Date().toISOString(),
      starred: false,
      locked: false,
      entries,
    });
    await saveState(state);
  }

  await openOrFocusPinnedTab(true);
  if (toClose.length) {
    try { await chrome.tabs.remove(toClose); } catch {}
  }
  return { saved: entries.length, skippedDups };
}

async function removeDuplicatesAcrossGroups() {
  const state = await loadState();
  const seen = new Set();
  let removed = 0;
  for (const g of state.groups) {
    if (g.locked) {
      for (const e of g.entries || []) seen.add(normalizeKey(e.url));
      continue;
    }
    const next = [];
    for (const e of g.entries || []) {
      const k = normalizeKey(e.url);
      if (seen.has(k)) {
        removed += 1;
      } else {
        seen.add(k);
        next.push(e);
      }
    }
    g.entries = next;
  }
  state.groups = state.groups.filter((g) => g.locked || (g.entries && g.entries.length > 0));
  if (removed > 0) await saveState(state);
  return removed;
}

function setupMenus() {
  chrome.contextMenus.removeAll(() => {
    const allCtx = ['page', 'video', 'audio', 'action'];
    chrome.contextMenus.create({ id: 'ct-root', title: 'ContinueTab', contexts: ['page', 'video', 'audio', 'link', 'action'] });
    chrome.contextMenus.create({ id: 'ct-display', parentId: 'ct-root', title: 'Display ContinueTab (Pinned)', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-sep0', parentId: 'ct-root', type: 'separator', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-page-close', parentId: 'ct-root', title: 'Send this tab & close', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-page-keep', parentId: 'ct-root', title: 'Save this tab (keep open)', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-link', parentId: 'ct-root', title: 'Save link to ContinueTab', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'ct-sep1', parentId: 'ct-root', type: 'separator', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-all', parentId: 'ct-root', title: 'Send all tabs (this window)', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-all-windows', parentId: 'ct-root', title: 'Send tabs in all windows', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-left', parentId: 'ct-root', title: 'Send tabs to the left', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-right', parentId: 'ct-root', title: 'Send tabs to the right', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-save-others', parentId: 'ct-root', title: 'Send all except this tab', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-sep2', parentId: 'ct-root', type: 'separator', contexts: allCtx });
    chrome.contextMenus.create({ id: 'ct-dedupe', parentId: 'ct-root', title: 'Remove duplicates', contexts: allCtx });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  setupMenus();
  const state = await loadState();
  if (state.prefs.alwaysOpenPinned !== false) {
    await openOrFocusPinnedTab(true);
  }
});

chrome.runtime.onStartup.addListener(async () => {
  setupMenus();
  const state = await loadState();
  if (state.prefs.alwaysOpenPinned !== false) {
    await openOrFocusPinnedTab(false);
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'ct-display') {
    await openOrFocusPinnedTab(true);
    return;
  }
  if (info.menuItemId === 'ct-dedupe') {
    await removeDuplicatesAcrossGroups();
    await openOrFocusPinnedTab(true);
    return;
  }
  if (info.menuItemId === 'ct-save-link' && info.linkUrl && /^https?:\\/\\//i.test(info.linkUrl)) {
    const state = await loadState();
    const cleanUrl = stripTimestamp(info.linkUrl);
    const rejectDups = state.prefs.duplicates !== 'allow';
    if (rejectDups && collectExistingKeys(state).has(normalizeKey(cleanUrl))) {
      await openOrFocusPinnedTab(true);
      return;
    }
    state.groups.unshift({
      id: 'grp_' + Date.now().toString(36),
      name: 'Saved link',
      createdAt: new Date().toISOString(),
      starred: false,
      locked: false,
      entries: [{
        id: 'it_' + Date.now().toString(36),
        title: String(info.selectionText || cleanUrl).slice(0, 220),
        url: cleanUrl,
        currentTime: extractSeconds(info.linkUrl),
        duration: 0,
        savedAt: new Date().toISOString(),
      }],
    });
    await saveState(state);
    await openOrFocusPinnedTab(true);
    return;
  }

  if (info.menuItemId === 'ct-save-page-close' && tab) {
    await saveTabsAsGroup([tab], { close: true });
    return;
  }
  if (info.menuItemId === 'ct-save-page-keep' && tab) {
    await saveTabsAsGroup([tab], { close: false });
    return;
  }
  if (info.menuItemId === 'ct-save-all-windows') {
    const everyTab = await chrome.tabs.query({});
    await saveTabsAsGroup(everyTab, { label: 'All windows' });
    return;
  }

  const allTabs = await chrome.tabs.query({ currentWindow: true });
  const ref = tab && typeof tab.index === 'number' ? tab : allTabs.find((t) => t.active);
  if (info.menuItemId === 'ct-save-all') {
    await saveTabsAsGroup(allTabs);
  } else if (info.menuItemId === 'ct-save-left' && ref) {
    await saveTabsAsGroup(allTabs.filter((t) => t.index < ref.index), { label: 'Tabs to the left' });
  } else if (info.menuItemId === 'ct-save-right' && ref) {
    await saveTabsAsGroup(allTabs.filter((t) => t.index > ref.index), { label: 'Tabs to the right' });
  } else if (info.menuItemId === 'ct-save-others' && ref) {
    await saveTabsAsGroup(allTabs.filter((t) => t.id !== ref.id), { label: 'Other tabs' });
  }
});

chrome.action.onClicked.addListener(() => {
  openOrFocusPinnedTab(true);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'CT_CAPTURE_WINDOW') {
    chrome.tabs.query({ currentWindow: true }).then(async (tabs) => {
      const res = await saveTabsAsGroup(tabs, { close: msg.close });
      sendResponse(res);
    });
    return true;
  }
  if (msg && msg.type === 'CT_DEDUPE') {
    removeDuplicatesAcrossGroups().then((removed) => sendResponse({ removed }));
    return true;
  }
  return false;
});
`;

const TABS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ContinueTab</title>
  <link rel="stylesheet" href="tabs.css" />
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div class="brand">
        <span class="mark"></span>
        <span>ContinueTab</span>
        <span id="summary" class="summary"></span>
      </div>
      <div class="actions">
        <button id="save-close" class="btn btn-primary">Save &amp; close</button>
        <button id="save-keep" class="btn btn-secondary">Save (keep open)</button>
        <button id="dedupe" class="btn btn-secondary">Remove dups</button>
        <button id="toggle-opts" class="btn btn-secondary">Options</button>
      </div>
    </header>

    <section id="options-panel" class="options" hidden>
      <div class="opts-grid">
        <label class="opt-row"><input id="opt-pin" type="checkbox" /> Always open &amp; pin on browser startup</label>
        <label class="opt-row"><input id="opt-close" type="checkbox" /> Close tabs after saving (default OneTab behavior)</label>
        <label class="opt-row"><input id="opt-ignore-pinned" type="checkbox" /> Don't save pinned tabs</label>
        <label class="opt-row">
          Duplicates:
          <select id="opt-dups">
            <option value="reject">Silently reject duplicates</option>
            <option value="allow">Allow duplicate URLs</option>
          </select>
        </label>
        <label class="opt-row">
          On "Restore all":
          <select id="opt-restore">
            <option value="remove">Remove unlocked group</option>
            <option value="keep">Keep group in list</option>
          </select>
        </label>
      </div>
      <div class="io-row">
        <button id="import-urls-toggle" class="link-btn">Import / Export URL list</button>
        <button id="export-json" class="link-btn">Export JSON backup</button>
        <label class="link-btn">
          Import JSON backup
          <input id="import-json" type="file" accept="application/json" hidden />
        </label>
      </div>
      <div id="urls-panel" class="urls-panel" hidden>
        <textarea id="urls-text" rows="5" placeholder="One URL per line, e.g. https://example.com | Page title"></textarea>
        <div class="urls-actions">
          <button id="urls-import" class="btn btn-primary">Import URLs</button>
          <button id="urls-export" class="btn btn-secondary">Fill with saved URLs</button>
        </div>
      </div>
    </section>

    <div class="search-wrap">
      <input id="search" type="search" placeholder="Filter groups, titles, or URLs..." />
      <span id="status" class="status"></span>
    </div>

    <main id="groups" class="groups"></main>
  </div>

  <script src="tabs.js"></script>
</body>
</html>
`;

const TABS_CSS = `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  min-height: 100vh;
  background: #0C0E12;
  color: #EEF0F4;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 14px;
}
.wrap { max-width: 820px; margin: 0 auto; padding: 24px 20px 64px; }
.topbar {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 12px; padding-bottom: 16px; border-bottom: 1px solid #242934;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }
.mark { width: 8px; height: 18px; background: #E8A317; border-radius: 2px; display: inline-block; }
.summary { font-size: 12px; font-weight: 400; color: #9AA3B2; font-variant-numeric: tabular-nums; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
.btn {
  border: 1px solid #242934; border-radius: 6px; padding: 7px 12px;
  font-size: 12px; font-weight: 600; cursor: pointer;
}
.btn-primary { background: #E8A317; color: #0C0E12; border-color: #E8A317; }
.btn-primary:hover { background: #F2B431; }
.btn-secondary { background: #13161C; color: #EEF0F4; }
.btn-secondary:hover { background: #1A1E26; }
.options {
  margin-top: 14px; padding: 14px 16px; background: #13161C;
  border: 1px solid #242934; border-radius: 8px;
}
.opts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px 18px; font-size: 12px; color: #EEF0F4; }
.opt-row { display: flex; align-items: center; gap: 8px; }
.opt-row select {
  background: #0C0E12; color: #EEF0F4; border: 1px solid #242934;
  border-radius: 5px; padding: 4px 8px; font-size: 12px;
}
.io-row { margin-top: 12px; padding-top: 10px; border-top: 1px solid #242934; display: flex; flex-wrap: wrap; gap: 16px; }
.link-btn { background: none; border: none; color: #9AA3B2; font-size: 12px; cursor: pointer; }
.link-btn:hover { color: #E8A317; }
.urls-panel { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
.urls-panel textarea {
  width: 100%; background: #0C0E12; color: #EEF0F4; border: 1px solid #242934;
  border-radius: 6px; padding: 8px 10px; font-family: ui-monospace, monospace; font-size: 12px;
}
.urls-actions { display: flex; gap: 8px; }
.search-wrap { margin: 16px 0; display: flex; align-items: center; gap: 12px; }
#search {
  flex: 1; background: #13161C; border: 1px solid #242934; border-radius: 8px;
  padding: 9px 12px; color: #EEF0F4; font-size: 13px; outline: none;
}
#search:focus { border-color: #E8A317; }
.status { font-size: 12px; color: #E8A317; white-space: nowrap; }
.groups { display: flex; flex-direction: column; gap: 14px; }
.group { background: #13161C; border: 1px solid #242934; border-radius: 8px; overflow: hidden; }
.group-head {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 8px; padding: 10px 14px; border-bottom: 1px solid #242934; background: #161A22;
}
.group-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
.group-title { font-weight: 600; font-size: 14px; cursor: pointer; }
.group-title:hover { color: #E8A317; }
.group-meta { font-size: 11px; color: #9AA3B2; font-variant-numeric: tabular-nums; }
.group-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.gbtn {
  background: none; border: 1px solid transparent; color: #9AA3B2; border-radius: 5px;
  padding: 3px 8px; font-size: 11px; cursor: pointer;
}
.gbtn:hover:not(:disabled) { color: #EEF0F4; background: #1A1E26; border-color: #242934; }
.gbtn.active { color: #E8A317; }
.gbtn.danger:hover:not(:disabled) { color: #EF4444; }
.gbtn:disabled { opacity: 0.35; cursor: not-allowed; }
.rows { list-style: none; }
.row {
  display: flex; align-items: center; gap: 10px; padding: 9px 14px;
  border-bottom: 1px solid #1E232D;
}
.row:last-child { border-bottom: none; }
.row:hover { background: #1A1E26; }
.row-title {
  flex: 1; color: #EEF0F4; text-decoration: none; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; font-size: 13px;
}
.row-title:hover { color: #E8A317; }
.time { color: #E8A317; font-family: ui-monospace, monospace; font-size: 11px; font-variant-numeric: tabular-nums; }
.host { color: #6B7382; font-size: 11px; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.del-btn { background: none; border: none; color: #6B7382; cursor: pointer; font-size: 15px; line-height: 1; padding: 2px 5px; }
.del-btn:hover:not(:disabled) { color: #EF4444; }
.del-btn:disabled { opacity: 0.25; cursor: not-allowed; }
.empty { padding: 48px 16px; text-align: center; color: #6B7382; font-size: 13px; line-height: 1.6; border: 1px dashed #242934; border-radius: 8px; }
`;

const TABS_JS = `const STORAGE_KEY = 'continuetab_ext_state_v1';
const DEFAULT_PREFS = {
  alwaysOpenPinned: true,
  closeAfterSave: true,
  ignorePinned: true,
  restoreMode: 'remove',
  duplicates: 'reject',
};

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? [h, m, r].map((n) => String(n).padStart(2, '0')).join(':')
    : [m, r].map((n) => String(n).padStart(2, '0')).join(':');
}

function stripTimestamp(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('t');
    u.searchParams.delete('start');
    u.searchParams.delete('time_continue');
    if (u.hash && u.hash.startsWith('#t=')) u.hash = '';
    return u.toString();
  } catch { return rawUrl; }
}

function normalizeKey(rawUrl) {
  return stripTimestamp(rawUrl).toLowerCase().replace(/\\/$/, '');
}

function buildResumeUrl(rawUrl, sec) {
  try {
    const u = new URL(stripTimestamp(rawUrl));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '#';
    if (sec && sec > 0) {
      const h = u.hostname.toLowerCase();
      if (h.includes('youtube') || h === 'youtu.be') u.searchParams.set('t', Math.floor(sec) + 's');
      else if (h.includes('twitch')) {
        const hh = Math.floor(sec / 3600);
        const mm = Math.floor((sec % 3600) / 60);
        const ss = Math.floor(sec % 60);
        u.searchParams.set('t', hh + 'h' + String(mm).padStart(2, '0') + 'm' + String(ss).padStart(2, '0') + 's');
      } else if (h.includes('spotify')) u.searchParams.set('t', String(Math.floor(sec)));
      else if (h.includes('dailymotion')) u.searchParams.set('start', String(Math.floor(sec)));
      else u.hash = 't=' + Math.floor(sec) + 's';
    }
    return u.toString();
  } catch { return '#'; }
}

function hostOf(rawUrl) {
  try { return new URL(rawUrl).hostname.replace(/^www\\./, ''); } catch { return rawUrl; }
}

function setStatus(msg) {
  const el = document.getElementById('status');
  el.textContent = msg;
  if (msg) setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3000);
}

function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return { version: 2, prefs: { ...DEFAULT_PREFS }, groups: [], items: [], collections: [] };
  const prefs = { ...DEFAULT_PREFS, ...(raw.prefs || {}) };
  let groups = Array.isArray(raw.groups) ? raw.groups : [];
  if (!groups.length && Array.isArray(raw.items) && raw.items.length) {
    groups = [{ id: 'grp_migrated', name: 'Saved tabs', createdAt: new Date().toISOString(), starred: false, locked: false, entries: raw.items }];
  }
  return { version: 2, prefs, groups, items: Array.isArray(raw.items) ? raw.items : [], collections: Array.isArray(raw.collections) ? raw.collections : [] };
}

async function loadState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(data[STORAGE_KEY]);
}

async function persist(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

document.addEventListener('DOMContentLoaded', async () => {
  const search = document.getElementById('search');
  const groupsEl = document.getElementById('groups');
  const summaryEl = document.getElementById('summary');
  const optsPanel = document.getElementById('options-panel');
  const urlsPanel = document.getElementById('urls-panel');
  const urlsText = document.getElementById('urls-text');
  const optPin = document.getElementById('opt-pin');
  const optClose = document.getElementById('opt-close');
  const optIgnorePinned = document.getElementById('opt-ignore-pinned');
  const optDups = document.getElementById('opt-dups');
  const optRestore = document.getElementById('opt-restore');

  let state = await loadState();

  function syncOptInputs() {
    optPin.checked = state.prefs.alwaysOpenPinned !== false;
    optClose.checked = state.prefs.closeAfterSave !== false;
    optIgnorePinned.checked = state.prefs.ignorePinned !== false;
    optDups.value = state.prefs.duplicates === 'allow' ? 'allow' : 'reject';
    optRestore.value = state.prefs.restoreMode === 'keep' ? 'keep' : 'remove';
  }

  function render() {
    syncOptInputs();
    const q = (search.value || '').trim().toLowerCase();
    const totalTabs = state.groups.reduce((acc, g) => acc + (g.entries ? g.entries.length : 0), 0);
    summaryEl.textContent = state.groups.length + ' groups · ' + totalTabs + ' tabs';

    const ordered = [...state.groups].sort((a, b) => {
      if (Boolean(b.starred) !== Boolean(a.starred)) return b.starred ? 1 : -1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    groupsEl.replaceChildren();
    let shown = 0;

    ordered.forEach((group) => {
      const entries = (group.entries || []).filter((e) => !q || (group.name + ' ' + e.title + ' ' + e.url).toLowerCase().includes(q));
      if (!entries.length && q) return;
      shown += 1;

      const card = document.createElement('section');
      card.className = 'group';

      const head = document.createElement('div');
      head.className = 'group-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'group-title-wrap';
      const title = document.createElement('span');
      title.className = 'group-title';
      title.textContent = (group.starred ? '★ ' : '') + (group.name || 'Saved tabs');
      title.title = 'Click to rename group';
      title.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = group.name || '';
        input.style.cssText = 'background:#0C0E12;color:#EEF0F4;border:1px solid #E8A317;border-radius:4px;padding:2px 6px;font-size:13px;';
        title.replaceWith(input);
        input.focus();
        const commit = async () => {
          const v = input.value.trim();
          if (v) group.name = v;
          await persist(state);
          render();
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
      });

      const meta = document.createElement('span');
      meta.className = 'group-meta';
      meta.textContent = (group.entries || []).length + ' tabs' + (group.locked ? ' · Locked' : '');
      titleWrap.append(title, meta);

      const gActions = document.createElement('div');
      gActions.className = 'group-actions';

      const restoreBtn = document.createElement('button');
      restoreBtn.className = 'gbtn';
      restoreBtn.textContent = 'Restore all';
      restoreBtn.addEventListener('click', async () => {
        for (const e of group.entries || []) {
          const targetUrl = buildResumeUrl(e.url, e.currentTime);
          if (targetUrl !== '#') await chrome.tabs.create({ url: targetUrl, active: false });
        }
        if (!group.locked && state.prefs.restoreMode !== 'keep') {
          state.groups = state.groups.filter((g) => g.id !== group.id);
          await persist(state);
        }
        render();
        setStatus('Restored ' + (group.entries || []).length + ' tabs');
      });

      const copyBtn = document.createElement('button');
      copyBtn.className = 'gbtn';
      copyBtn.textContent = 'Copy URLs';
      copyBtn.addEventListener('click', async () => {
        const text = (group.entries || []).map((e) => buildResumeUrl(e.url, e.currentTime)).join('\\n');
        await navigator.clipboard.writeText(text);
        setStatus('Copied ' + (group.entries || []).length + ' URLs');
      });

      const starBtn = document.createElement('button');
      starBtn.className = 'gbtn' + (group.starred ? ' active' : '');
      starBtn.textContent = group.starred ? 'Unstar' : 'Star';
      starBtn.addEventListener('click', async () => {
        group.starred = !group.starred;
        await persist(state);
        render();
      });

      const lockBtn = document.createElement('button');
      lockBtn.className = 'gbtn' + (group.locked ? ' active' : '');
      lockBtn.textContent = group.locked ? 'Unlock' : 'Lock';
      lockBtn.addEventListener('click', async () => {
        group.locked = !group.locked;
        await persist(state);
        render();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'gbtn danger';
      delBtn.textContent = 'Delete all';
      delBtn.disabled = Boolean(group.locked);
      delBtn.addEventListener('click', async () => {
        if (group.locked) return;
        state.groups = state.groups.filter((g) => g.id !== group.id);
        await persist(state);
        render();
        setStatus('Deleted group');
      });

      gActions.append(restoreBtn, copyBtn, starBtn, lockBtn, delBtn);
      head.append(titleWrap, gActions);

      const ul = document.createElement('ul');
      ul.className = 'rows';

      entries.forEach((entry) => {
        const li = document.createElement('li');
        li.className = 'row';

        const link = document.createElement('a');
        link.className = 'row-title';
        link.textContent = entry.title || entry.url;
        link.href = buildResumeUrl(entry.url, entry.currentTime);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const host = document.createElement('span');
        host.className = 'host';
        host.textContent = hostOf(entry.url);

        li.append(link);
        if (entry.currentTime > 0) {
          const t = document.createElement('span');
          t.className = 'time';
          t.textContent = fmt(entry.currentTime);
          li.append(t);
        }
        li.append(host);

        const rm = document.createElement('button');
        rm.className = 'del-btn';
        rm.textContent = '×';
        rm.disabled = Boolean(group.locked);
        rm.title = group.locked ? 'Unlock group to remove items' : 'Remove';
        rm.addEventListener('click', async () => {
          if (group.locked) return;
          group.entries = group.entries.filter((x) => x.id !== entry.id);
          if (!group.entries.length) state.groups = state.groups.filter((g) => g.id !== group.id);
          await persist(state);
          render();
        });
        li.append(rm);
        ul.append(li);
      });

      card.append(head, ul);
      groupsEl.append(card);
    });

    if (!shown) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = q
        ? 'No matching saved tabs.'
        : 'Your ContinueTab pinned tab is ready. Click "Save & close" or right-click any page to send tabs here.';
      groupsEl.append(empty);
    }
  }

  render();
  search.addEventListener('input', render);

  document.getElementById('save-close').addEventListener('click', async () => {
    const res = await chrome.runtime.sendMessage({ type: 'CT_CAPTURE_WINDOW', close: true });
    state = await loadState();
    render();
    setStatus(res && res.saved ? 'Saved & closed ' + res.saved + (res.skippedDups ? ' (' + res.skippedDups + ' dup skipped)' : '') : 'No tabs to save');
  });

  document.getElementById('save-keep').addEventListener('click', async () => {
    const res = await chrome.runtime.sendMessage({ type: 'CT_CAPTURE_WINDOW', close: false });
    state = await loadState();
    render();
    setStatus(res && res.saved ? 'Saved ' + res.saved + ' (kept open)' : 'No new tabs saved');
  });

  document.getElementById('dedupe').addEventListener('click', async () => {
    const res = await chrome.runtime.sendMessage({ type: 'CT_DEDUPE' });
    state = await loadState();
    render();
    setStatus(res && res.removed ? 'Removed ' + res.removed + ' duplicate(s)' : 'No duplicates found');
  });

  document.getElementById('toggle-opts').addEventListener('click', () => {
    optsPanel.hidden = !optsPanel.hidden;
  });

  const savePref = async () => {
    state.prefs = {
      alwaysOpenPinned: optPin.checked,
      closeAfterSave: optClose.checked,
      ignorePinned: optIgnorePinned.checked,
      duplicates: optDups.value,
      restoreMode: optRestore.value,
    };
    await persist(state);
    setStatus('Preferences saved');
  };
  [optPin, optClose, optIgnorePinned, optDups, optRestore].forEach((el) => el.addEventListener('change', savePref));

  document.getElementById('import-urls-toggle').addEventListener('click', () => {
    urlsPanel.hidden = !urlsPanel.hidden;
  });

  document.getElementById('urls-export').addEventListener('click', () => {
    const lines = [];
    for (const g of state.groups) {
      for (const e of g.entries || []) lines.push(buildResumeUrl(e.url, e.currentTime) + ' | ' + (e.title || e.url));
    }
    urlsText.value = lines.join('\\n');
    setStatus('Filled ' + lines.length + ' URLs');
  });

  document.getElementById('urls-import').addEventListener('click', async () => {
    const lines = urlsText.value.split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean);
    const entries = [];
    const seen = state.prefs.duplicates !== 'allow' ? new Set(state.groups.flatMap((g) => (g.entries || []).map((e) => normalizeKey(e.url)))) : new Set();
    for (const line of lines) {
      const [rawUrl, ...rest] = line.split('|');
      const url = (rawUrl || '').trim();
      if (!/^https?:\\/\\//i.test(url)) continue;
      const k = normalizeKey(url);
      if (state.prefs.duplicates !== 'allow' && seen.has(k)) continue;
      seen.add(k);
      entries.push({ id: 'it_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6), url: stripTimestamp(url), title: rest.join('|').trim() || url, currentTime: 0, duration: 0, savedAt: new Date().toISOString() });
    }
    if (entries.length) {
      state.groups.unshift({ id: 'grp_' + Date.now().toString(36), name: 'Imported URLs', createdAt: new Date().toISOString(), starred: false, locked: false, entries });
      await persist(state);
      urlsText.value = '';
      render();
      setStatus('Imported ' + entries.length + ' URLs');
    } else {
      setStatus('No new valid URLs found');
    }
  });

  document.getElementById('export-json').addEventListener('click', async () => {
    const cur = await loadState();
    const blob = new Blob([JSON.stringify({ app: 'ContinueTab', exportedAt: new Date().toISOString(), ...cur }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'continuetab-backup.json';
    a.click();
    setStatus('Exported JSON');
  });

  document.getElementById('import-json').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      state = normalizeState(JSON.parse(await file.text()));
      await persist(state);
      render();
      setStatus('Backup imported');
    } catch {
      setStatus('Invalid JSON');
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue) {
      state = normalizeState(changes[STORAGE_KEY].newValue);
      render();
    }
  });
});
`;

const PRO_CONTENT_JS = `// ContinueTab Pro: reads active HTML5 video/audio playback time and auto-saves every 10s locally.
// Zero data leaves the browser.
(function () {
  const SAVE_INTERVAL_MS = 10000;

  function findPrimaryMedia() {
    const els = Array.from(document.querySelectorAll('video, audio'));
    if (!els.length) return null;
    const playing = els.find((el) => !el.paused && !el.ended && el.currentTime > 0);
    return playing || els.sort((a, b) => (b.duration || 0) - (a.duration || 0))[0] || null;
  }

  function getMediaSnapshot() {
    const media = findPrimaryMedia();
    if (!media || !Number.isFinite(media.duration) || media.duration < 5) {
      return null;
    }
    return {
      url: location.href,
      title: document.title || location.hostname,
      currentTime: Math.floor(media.currentTime || 0),
      duration: Math.floor(media.duration || 0),
      paused: Boolean(media.paused),
      updatedAt: new Date().toISOString()
    };
  }

  function reportProgress() {
    const snapshot = getMediaSnapshot();
    if (snapshot && !snapshot.paused && snapshot.currentTime > 2) {
      chrome.runtime.sendMessage({ type: 'CONTINUETAB_PROGRESS', payload: snapshot }).catch(() => {});
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'CONTINUETAB_QUERY_MEDIA') {
      sendResponse({ payload: getMediaSnapshot() });
      return true;
    }
    if (msg && msg.type === 'CONTINUETAB_SEEK' && typeof msg.seconds === 'number') {
      const media = findPrimaryMedia();
      if (media) {
        media.currentTime = Math.max(0, Math.min(media.duration || msg.seconds, msg.seconds));
      }
      sendResponse({ ok: Boolean(media) });
      return true;
    }
    return false;
  });

  setInterval(reportProgress, SAVE_INTERVAL_MS);
})();
`;

const PRO_BACKGROUND_JS = `// ContinueTab Pro MV3 service worker: persists timelines locally in chrome.storage.local.
const STORAGE_KEY = 'continuetab_ext_state_v1';

function stripTimestamp(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('t');
    u.searchParams.delete('start');
    u.searchParams.delete('time_continue');
    if (u.hash && u.hash.startsWith('#t=')) u.hash = '';
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function detectPlatform(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    if (h.includes('youtube') || h === 'youtu.be') return 'youtube';
    if (h.includes('vimeo')) return 'vimeo';
    if (h.includes('twitch')) return 'twitch';
    if (h.includes('spotify')) return 'spotify';
    if (h.includes('soundcloud')) return 'soundcloud';
    if (h.includes('dailymotion')) return 'dailymotion';
    return 'web';
  } catch {
    return 'web';
  }
}

async function getState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || { version: 1, collections: [], items: [], snapshots: [] };
}

async function upsertItem(entry) {
  if (!entry || typeof entry.url !== 'string' || !/^https?:\\/\\//i.test(entry.url)) {
    return getState();
  }
  const state = await getState();
  const cleanUrl = stripTimestamp(entry.url);
  const key = cleanUrl.toLowerCase().replace(/\\/$/, '');
  const now = new Date().toISOString();
  const idx = state.items.findIndex(
    (it) => stripTimestamp(it.url).toLowerCase().replace(/\\/$/, '') === key
  );

  const safeCurrent = Math.max(0, Math.floor(Number(entry.currentTime) || 0));
  const safeDuration = Math.max(1, Math.floor(Number(entry.duration) || 3600));

  if (idx >= 0) {
    state.items[idx] = {
      ...state.items[idx],
      title: String(entry.title || state.items[idx].title).slice(0, 200),
      currentTime: safeCurrent,
      duration: Math.max(state.items[idx].duration || 0, safeDuration),
      completed: safeCurrent >= safeDuration * 0.95,
      updatedAt: now
    };
  } else {
    state.items.unshift({
      id: 'item_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      title: String(entry.title || cleanUrl).slice(0, 200),
      url: cleanUrl,
      platform: detectPlatform(cleanUrl),
      currentTime: safeCurrent,
      duration: safeDuration,
      completed: safeCurrent >= safeDuration * 0.95,
      collectionId: null,
      tags: [],
      notes: [],
      createdAt: now,
      updatedAt: now
    });
  }

  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  return state;
}

async function saveProTab(t) {
  if (!t || !t.url || !/^https?:\\/\\//i.test(t.url)) return;
  let payload = null;
  if (t.id !== undefined) {
    try {
      const res = await chrome.tabs.sendMessage(t.id, { type: 'CONTINUETAB_QUERY_MEDIA' });
      if (res && res.payload) payload = res.payload;
    } catch {}
  }
  await upsertItem(payload || {
    url: t.url,
    title: t.title || t.url,
    currentTime: 0,
    duration: 3600
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'ct-pro-root',
      title: 'ContinueTab',
      contexts: ['page', 'video', 'audio', 'link', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-page',
      parentId: 'ct-pro-root',
      title: 'Save this tab',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-link',
      parentId: 'ct-pro-root',
      title: 'Save link',
      contexts: ['link']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-sep',
      parentId: 'ct-pro-root',
      type: 'separator',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-all',
      parentId: 'ct-pro-root',
      title: 'Save all tabs (this window)',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-all-windows',
      parentId: 'ct-pro-root',
      title: 'Save tabs in all windows',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-left',
      parentId: 'ct-pro-root',
      title: 'Save tabs to the left',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-right',
      parentId: 'ct-pro-root',
      title: 'Save tabs to the right',
      contexts: ['page', 'video', 'audio', 'action']
    });
    chrome.contextMenus.create({
      id: 'ct-pro-save-others',
      parentId: 'ct-pro-root',
      title: 'Save all except this tab',
      contexts: ['page', 'video', 'audio', 'action']
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'ct-pro-save-link' && info.linkUrl) {
    await upsertItem({
      url: info.linkUrl,
      title: info.selectionText || info.linkUrl,
      currentTime: 0,
      duration: 3600
    });
    return;
  }

  if (info.menuItemId === 'ct-pro-save-page' && tab) {
    await saveProTab(tab);
    return;
  }

  if (info.menuItemId === 'ct-pro-save-all-windows') {
    const everyTab = await chrome.tabs.query({});
    for (const t of everyTab) {
      if (!t.pinned) await saveProTab(t);
    }
    return;
  }

  const allTabs = await chrome.tabs.query({ currentWindow: true });
  const ref = tab && typeof tab.index === 'number' ? tab : allTabs.find((t) => t.active);
  let targets = [];
  if (info.menuItemId === 'ct-pro-save-all') {
    targets = allTabs;
  } else if (info.menuItemId === 'ct-pro-save-left' && ref) {
    targets = allTabs.filter((t) => t.index < ref.index);
  } else if (info.menuItemId === 'ct-pro-save-right' && ref) {
    targets = allTabs.filter((t) => t.index > ref.index);
  } else if (info.menuItemId === 'ct-pro-save-others' && ref) {
    targets = allTabs.filter((t) => t.id !== ref.id);
  }

  for (const t of targets) {
    if (!t.pinned) await saveProTab(t);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'CONTINUETAB_PROGRESS' && msg.payload) {
    upsertItem(msg.payload).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg && msg.type === 'CONTINUETAB_UPSERT' && msg.payload) {
    upsertItem(msg.payload).then((state) => sendResponse({ ok: true, state }));
    return true;
  }
  return false;
});
`;

const PRO_POPUP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ContinueTab Pro</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <header class="topbar">
    <span class="brand">ContinueTab</span>
    <div class="actions">
      <button id="save-current" class="btn btn-secondary">Save tab</button>
      <button id="save-all" class="btn btn-primary">Save all</button>
    </div>
  </header>

  <div class="search-wrap">
    <input id="search" type="search" placeholder="Search saved places..." />
  </div>

  <main id="list" class="list"></main>

  <footer class="footer">
    <button id="export-json" class="link-btn">Export JSON</button>
    <label class="link-btn">
      Import JSON
      <input id="import-json" type="file" accept="application/json" hidden />
    </label>
    <span id="status" class="status"></span>
  </footer>

  <script src="popup.js"></script>
</body>
</html>
`;

const PRO_POPUP_CSS = `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 360px;
  min-height: 360px;
  max-height: 520px;
  background: #0C0E12;
  color: #EEF0F4;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 13px;
  display: flex;
  flex-direction: column;
}
.topbar { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid #242934; background: #13161C; }
.brand { font-weight: 700; font-size: 14px; letter-spacing: -0.01em; }
.actions { display: flex; gap: 6px; }
.btn { border: 1px solid #242934; border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
.btn-secondary { background: #1A1E26; color: #EEF0F4; }
.btn-secondary:hover { background: #242934; }
.btn-primary { background: #E8A317; color: #0C0E12; border-color: #E8A317; }
.btn-primary:hover { background: #F2B431; }
.search-wrap { padding: 10px 14px; border-bottom: 1px solid #242934; }
#search { width: 100%; background: #13161C; border: 1px solid #242934; border-radius: 6px; padding: 7px 10px; color: #EEF0F4; font-size: 12px; outline: none; }
#search:focus { border-color: #E8A317; }
.list { flex: 1; overflow-y: auto; }
.row { padding: 10px 14px; border-bottom: 1px solid #1A1E26; display: flex; flex-direction: column; gap: 6px; }
.row:hover { background: #13161C; }
.row-top { display: flex; align-items: center; gap: 8px; }
.row-title { flex: 1; font-weight: 500; color: #EEF0F4; text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-title:hover { color: #E8A317; }
.del-btn { background: none; border: none; color: #6B7382; cursor: pointer; font-size: 14px; line-height: 1; padding: 0 2px; }
.del-btn:hover { color: #EF4444; }
.row-meta { display: flex; justify-content: space-between; font-size: 11px; color: #9AA3B2; font-variant-numeric: tabular-nums; }
.track { height: 2px; background: #1A1E26; border-radius: 99px; overflow: hidden; }
.fill { height: 100%; background: #E8A317; }
.empty { padding: 36px 20px; text-align: center; color: #6B7382; font-size: 12px; line-height: 1.5; }
.footer { padding: 10px 14px; border-top: 1px solid #242934; background: #13161C; display: flex; align-items: center; gap: 12px; }
.link-btn { background: none; border: none; color: #9AA3B2; font-size: 12px; cursor: pointer; }
.link-btn:hover { color: #EEF0F4; }
.status { margin-left: auto; font-size: 11px; color: #E8A317; }
`;

const PRO_POPUP_JS = `const STORAGE_KEY = 'continuetab_ext_state_v1';

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? [h, m, r].map((n) => String(n).padStart(2, '0')).join(':') : [m, r].map((n) => String(n).padStart(2, '0')).join(':');
}

function stripTimestamp(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('t');
    u.searchParams.delete('start');
    if (u.hash && u.hash.startsWith('#t=')) u.hash = '';
    return u.toString();
  } catch { return rawUrl; }
}

function buildResumeUrl(rawUrl, sec) {
  try {
    const u = new URL(stripTimestamp(rawUrl));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '#';
    const h = u.hostname.toLowerCase();
    if (h.includes('youtube') || h === 'youtu.be') u.searchParams.set('t', Math.floor(sec) + 's');
    else if (h.includes('twitch')) {
      const hh = Math.floor(sec / 3600);
      const mm = Math.floor((sec % 3600) / 60);
      const ss = Math.floor(sec % 60);
      u.searchParams.set('t', hh + 'h' + String(mm).padStart(2, '0') + 'm' + String(ss).padStart(2, '0') + 's');
    } else if (h.includes('spotify')) u.searchParams.set('t', String(Math.floor(sec)));
    else u.hash = 't=' + Math.floor(sec) + 's';
    return u.toString();
  } catch { return '#'; }
}

function setStatus(msg) {
  const el = document.getElementById('status');
  el.textContent = msg;
  if (msg) setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 2400);
}

async function loadState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || { version: 1, collections: [], items: [], snapshots: [] };
}

function render(state, query, onDelete) {
  const list = document.getElementById('list');
  const q = (query || '').trim().toLowerCase();
  const filtered = state.items.filter((it) => !q || (it.title + ' ' + it.url).toLowerCase().includes(q));
  list.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = q ? 'No matching items.' : 'Nothing saved yet. Click Save tab or Save all.';
    list.appendChild(empty);
    return;
  }
  filtered.slice(0, 40).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'row';
    const top = document.createElement('div');
    top.className = 'row-top';
    const link = document.createElement('a');
    link.className = 'row-title';
    link.textContent = item.title || item.url;
    link.href = buildResumeUrl(item.url, item.currentTime);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const del = document.createElement('button');
    del.className = 'del-btn';
    del.textContent = '×';
    del.addEventListener('click', () => onDelete(item.id));
    top.append(link, del);
    const meta = document.createElement('div');
    meta.className = 'row-meta';
    const pct = item.duration > 0 ? Math.min(100, Math.round((item.currentTime / item.duration) * 100)) : 0;
    const left = document.createElement('span');
    left.textContent = (item.platform || 'web') + ' · ' + pct + '%';
    const right = document.createElement('span');
    right.textContent = fmt(item.currentTime) + ' / ' + fmt(item.duration);
    meta.append(left, right);
    const track = document.createElement('div');
    track.className = 'track';
    const fill = document.createElement('div');
    fill.className = 'fill';
    fill.style.width = pct + '%';
    track.appendChild(fill);
    row.append(top, meta, track);
    list.appendChild(row);
  });
}

async function queryTabMedia(tab) {
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'CONTINUETAB_QUERY_MEDIA' });
    if (res && res.payload) return res.payload;
  } catch {}
  return { url: tab.url, title: tab.title || tab.url, currentTime: 0, duration: 3600 };
}

document.addEventListener('DOMContentLoaded', async () => {
  const search = document.getElementById('search');
  let state = await loadState();
  const refresh = () => render(state, search.value, async (id) => {
    state.items = state.items.filter((it) => it.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
    refresh();
  });
  refresh();
  search.addEventListener('input', refresh);
  document.getElementById('save-current').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !/^https?:\\/\\//i.test(tab.url)) return;
    const payload = await queryTabMedia(tab);
    const res = await chrome.runtime.sendMessage({ type: 'CONTINUETAB_UPSERT', payload });
    state = res && res.state ? res.state : await loadState();
    refresh();
    setStatus('Saved');
  });
  document.getElementById('save-all').addEventListener('click', async () => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    for (const tab of tabs) {
      if (!tab.url || !/^https?:\\/\\//i.test(tab.url)) continue;
      const payload = await queryTabMedia(tab);
      await chrome.runtime.sendMessage({ type: 'CONTINUETAB_UPSERT', payload });
    }
    state = await loadState();
    refresh();
    setStatus('Saved all');
  });
  document.getElementById('export-json').addEventListener('click', async () => {
    const cur = await loadState();
    const blob = new Blob([JSON.stringify({ version: 1, app: 'ContinueTab', exportedAt: new Date().toISOString(), ...cur }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'continuetab-backup.json';
    a.click();
    setStatus('Exported');
  });
  document.getElementById('import-json').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed.items)) {
        state = { version: 1, collections: parsed.collections || [], items: parsed.items, snapshots: parsed.snapshots || [] };
        await chrome.storage.local.set({ [STORAGE_KEY]: state });
        refresh();
        setStatus('Imported ' + state.items.length);
      }
    } catch { setStatus('Invalid JSON'); }
  });
});
`;

const PRIVACY_MD = `# Privacy Policy — ContinueTab

Last updated: ${new Date().toISOString().slice(0, 10)}

## Overview
ContinueTab saves media playback timestamps and tab snapshots strictly on your device.

## Data Storage
- Saved URLs, page titles, timestamps, durations, tags, and notes live only in \`chrome.storage.local\`.
- Zero remote servers, zero analytics, zero ads, and zero third-party data sharing.

## Permissions Used
- \`storage\`: Persist saved timestamps locally in your browser.
- \`tabs\`: Open/focus the pinned ContinueTab page and capture media tab timestamps on demand.
- \`activeTab\`: Read the active tab's playback time when you click Save.
- \`contextMenus\`: Add right-click menu options to save a page timestamp, link, or all media tabs.
- Content script (\`http/https\`): Read HTML5 \`<video>\` and \`<audio>\` playback position locally.
`;

const STORE_LISTING_MD = `# Chrome Web Store & Firefox Add-ons Checklist — ContinueTab

## Single Purpose Statement
ContinueTab saves media playback timestamps into a clean OneTab-style pinned tab so users can continue watching or listening right where they left off.

## Permission Justifications
- **storage**: Persist saved URLs and timestamps locally in chrome.storage.local.
- **tabs**: Open or focus the single pinned ContinueTab tab and read open media tabs when saving.
- **activeTab**: Access the focused tab's video/audio position when requested.
- **contextMenus**: Provide right-click shortcuts to save the current page timestamp, a hovered link, or all open media tabs without leaving the page.
- **Content script (https://*/*, http://*/*)**: Detect HTML5 <video> and <audio> currentTime/duration locally. Zero data leaves the browser.

## Required Dashboard Assets
- [x] Bundled PNG icons: \`icons/icon16.png\`, \`icons/icon48.png\`, \`icons/icon128.png\`
- [ ] Store icon: 128x128 PNG
- [ ] 1–5 screenshots: 1280x800 PNG (or 640x400 PNG)
- [ ] Small promo tile: 440x280 PNG
- [ ] Public Privacy Policy URL (host \`PRIVACY.md\`)
`;

const README_TXT_CHROME = `ContinueTab — Manifest V3 Browser Extension (Chrome / Edge / Brave)
=================================================================

Install locally (free):
1. Extract this ZIP into a permanent folder.
2. Open chrome://extensions (or edge://extensions or brave://extensions).
3. Enable "Developer mode" and click "Load unpacked".
4. Select the extracted folder.

Simple edition behavior:
- Clicking the ContinueTab toolbar icon opens or focuses ONE pinned tab (just like OneTab).
- Right-click any page or link for the ContinueTab submenu (Save this tab, Save link, Save all tabs, Save tabs in all windows, Save left/right, Save except this).
- Click "Save open tabs" to snapshot every tab with playing video/audio, or "Save & close tabs" to declutter.

Using Firefox?
- Download the dedicated Firefox (.zip) bundle from ContinueTab so it includes background.scripts and browser_specific_settings.gecko.data_collection_permissions.
`;

const README_TXT_FIREFOX = `ContinueTab — Manifest V3 Firefox Add-on (AMO Ready)
====================================================

IMPORTANT — manifest.json is now at the ROOT of this ZIP so Firefox can read it directly!

Test locally in Firefox (temporary — no signing required):
1. Open about:debugging#/runtime/this-firefox in Firefox.
2. Click "Load Temporary Add-on…"
3. Select the downloaded .zip file directly (OR extract it and pick manifest.json).

Note: Do NOT double-click or drop an unsigned .zip into about:addons — release Firefox blocks unsigned permanent installs with "not verified" or "corrupt". To install permanently in Firefox, submit this .zip at https://addons.mozilla.org/developers/ (free account — Mozilla signs it automatically).

OneTab-parity features included:
- Automatically opens & stays pinned on browser startup (toggleable in Options).
- Save & close vs Save (keep open) buttons + right-click context menu (send this tab & close, keep open, save link, all tabs, all windows, left, right, except this, remove duplicates).
- Tab groups with Rename, Star to top, Lock / Unlock, Restore all, Keep vs Remove on restore, Copy URLs, Delete all.
- Duplicate handling option: Silently reject duplicates OR Allow duplicate URLs, plus one-click Remove duplicates.
- Plain-text OneTab URL list import/export AND full JSON backup.
`;

export function getExtensionFiles(
  edition: ExtensionEdition = 'pro',
  browser: ExtensionBrowser = 'chrome'
): ExtensionFile[] {
  const isFirefox = browser === 'firefox';
  const readmeText = isFirefox ? README_TXT_FIREFOX : README_TXT_CHROME;
  const manifestDesc = isFirefox
    ? 'Firefox MV3 manifest with background.scripts, gecko ID & data_collection_permissions: none'
    : edition === 'simple'
      ? 'MV3 manifest with pinned-tab toolbar action, icons & strict CSP'
      : 'Store-compliant MV3 manifest with service worker, icons & strict CSP';

  if (edition === 'simple') {
    return [
      {
        name: 'manifest.json',
        language: 'json',
        description: manifestDesc,
        content: buildManifestJson('simple', browser),
      },
      {
        name: 'background.js',
        language: 'javascript',
        description: 'Opens or focuses a single pinned tabs.html tab like OneTab',
        content: SIMPLE_BACKGROUND_JS,
      },
      {
        name: 'content.js',
        language: 'javascript',
        description: 'Reads video/audio time only when clicked (zero background polling)',
        content: SIMPLE_CONTENT_JS,
      },
      {
        name: 'tabs.html',
        language: 'html',
        description: 'Pinned OneTab-style list page',
        content: TABS_HTML,
      },
      {
        name: 'tabs.css',
        language: 'css',
        description: 'Dark studio stylesheet for the pinned tab',
        content: TABS_CSS,
      },
      {
        name: 'tabs.js',
        language: 'javascript',
        description: 'Save open tabs, Save & close tabs, resume links & JSON backup',
        content: TABS_JS,
      },
      {
        name: 'PRIVACY.md',
        language: 'markdown',
        description: 'Store-ready privacy policy template',
        content: PRIVACY_MD,
      },
      {
        name: 'STORE_LISTING.md',
        language: 'markdown',
        description: 'Chrome Web Store & Firefox Add-ons checklist',
        content: STORE_LISTING_MD,
      },
      {
        name: 'README.txt',
        language: 'text',
        description: isFirefox ? 'Firefox about:debugging & AMO submission guide' : 'Chrome/Edge/Brave install instructions',
        content: readmeText,
      },
    ];
  }

  return [
    {
      name: 'manifest.json',
      language: 'json',
      description: manifestDesc,
      content: buildManifestJson('pro', browser),
    },
    {
      name: 'content.js',
      language: 'javascript',
      description: 'Detects playing HTML5 video/audio elements locally every 10s',
      content: PRO_CONTENT_JS,
    },
    {
      name: 'background.js',
      language: 'javascript',
      description: 'Event-driven MV3 service worker backed by chrome.storage.local',
      content: PRO_BACKGROUND_JS,
    },
    {
      name: 'popup.html',
      language: 'html',
      description: 'Compact quick-resume popup markup',
      content: PRO_POPUP_HTML,
    },
    {
      name: 'popup.css',
      language: 'css',
      description: 'Self-contained dark studio popup stylesheet',
      content: PRO_POPUP_CSS,
    },
    {
      name: 'popup.js',
      language: 'javascript',
      description: 'Safe DOM-based popup logic (zero innerHTML, strict URL validation)',
      content: PRO_POPUP_JS,
    },
    {
      name: 'PRIVACY.md',
      language: 'markdown',
      description: 'Store-ready privacy policy template',
      content: PRIVACY_MD,
    },
    {
      name: 'STORE_LISTING.md',
      language: 'markdown',
      description: 'Chrome Web Store & Firefox Add-ons checklist',
      content: STORE_LISTING_MD,
    },
    {
      name: 'README.txt',
      language: 'text',
      description: isFirefox ? 'Firefox about:debugging & AMO submission guide' : 'Chrome/Edge/Brave install instructions',
      content: readmeText,
    },
  ];
}

async function renderPngIcon(size: number): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();

  const r = Math.max(2, Math.round(size * 0.22));
  ctx.fillStyle = '#0C0E12';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.quadraticCurveTo(size, 0, size, r);
  ctx.lineTo(size, size - r);
  ctx.quadraticCurveTo(size, size, size - r, size);
  ctx.lineTo(r, size);
  ctx.quadraticCurveTo(0, size, 0, size - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#323948';
  ctx.lineWidth = Math.max(1, Math.round(size * 0.04));
  ctx.stroke();

  // Crisp play-forward amber arrow matching "ContinueTab"
  ctx.fillStyle = '#E8A317';
  ctx.fillRect(Math.round(size * 0.24), Math.round(size * 0.26), Math.max(2, Math.round(size * 0.12)), Math.round(size * 0.48));
  ctx.fillStyle = '#EEF0F4';
  ctx.beginPath();
  ctx.moveTo(size * 0.46, size * 0.26);
  ctx.lineTo(size * 0.78, size * 0.5);
  ctx.lineTo(size * 0.46, size * 0.74);
  ctx.closePath();
  ctx.fill();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return new Uint8Array();
  return new Uint8Array(await blob.arrayBuffer());
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val, true);
}

function writeU32(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

function getDosDateTime(date: Date): { modTime: number; modDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const modTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const modDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { modTime, modDate };
}

export async function buildExtensionZipBlob(
  edition: ExtensionEdition = 'pro',
  browser: ExtensionBrowser = 'chrome'
): Promise<Blob> {
  const files = getExtensionFiles(edition, browser);
  const encoder = new TextEncoder();
  const { modTime, modDate } = getDosDateTime(new Date());

  // manifest.json MUST sit directly at the ZIP root for Firefox about:debugging, AMO, and Chrome Web Store.
  const entries: { path: string; data: Uint8Array<ArrayBuffer> }[] = files.map((file) => ({
    path: file.name,
    data: new Uint8Array(encoder.encode(file.content)),
  }));

  for (const size of [16, 48, 128]) {
    const iconData = await renderPngIcon(size);
    if (iconData.length > 0) {
      entries.push({ path: `icons/icon${size}.png`, data: new Uint8Array(iconData) });
    }
  }

  const localParts: Uint8Array<ArrayBuffer>[] = [];
  const centralParts: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = new Uint8Array(encoder.encode(entry.path));
    const dataBytes = entry.data;
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(localHeader.buffer);
    writeU32(lhv, 0, 0x04034b50); // local file header sig
    writeU16(lhv, 4, 10);         // version needed (1.0 for STORE)
    writeU16(lhv, 6, 0x0800);     // UTF-8 filename flag
    writeU16(lhv, 8, 0);          // compression method = STORE (0)
    writeU16(lhv, 10, modTime);   // valid DOS mod time
    writeU16(lhv, 12, modDate);   // valid DOS mod date
    writeU32(lhv, 14, checksum);
    writeU32(lhv, 18, dataBytes.length);
    writeU32(lhv, 22, dataBytes.length);
    writeU16(lhv, 26, nameBytes.length);
    writeU16(lhv, 28, 0);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    writeU32(cv, 0, 0x02014b50);  // central file header sig
    writeU16(cv, 4, 0x0314);      // version made by (Unix, 2.0)
    writeU16(cv, 6, 10);          // version needed (1.0 for STORE)
    writeU16(cv, 8, 0x0800);      // UTF-8 filename flag
    writeU16(cv, 10, 0);          // compression method = STORE
    writeU16(cv, 12, modTime);
    writeU16(cv, 14, modDate);
    writeU32(cv, 16, checksum);
    writeU32(cv, 20, dataBytes.length);
    writeU32(cv, 24, dataBytes.length);
    writeU16(cv, 28, nameBytes.length);
    writeU16(cv, 30, 0);
    writeU16(cv, 32, 0);
    writeU16(cv, 34, 0);
    writeU16(cv, 36, 0);
    writeU32(cv, 38, 0x81a40000); // regular file permissions (-rw-r--r--)
    writeU32(cv, 42, offset);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeU32(ev, 0, 0x06054b50);
  writeU16(ev, 4, 0);
  writeU16(ev, 6, 0);
  writeU16(ev, 8, entries.length);
  writeU16(ev, 10, entries.length);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, offset);
  writeU16(ev, 20, 0);

  return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
