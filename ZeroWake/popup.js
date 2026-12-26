// ZeroWake popup v1.5
// The toggle is GLOBAL: one setting in chrome.storage.local, applied to
// every YouTube Music tab via storage.onChanged in content.js.
// The status line below it describes only the tab the popup was opened on.

const toggle = document.getElementById('toggle');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

let currentTabId = null;

function setStatus(text, active) {
  statusText.textContent = text;
  statusDot.classList.toggle('active', !!active);
}

function updateUI(state) {
  if (!state) return;
  toggle.checked = !!state.enabled;
  toggle.disabled = false;
  if (state.active) {
    statusDot.classList.add('active');
    statusText.textContent = `Media playing (${state.mediaCount} source${state.mediaCount > 1 ? 's' : ''})`;
  } else if (state.playing) {
    statusDot.classList.remove('active');
    statusText.textContent = 'Media playing — ZeroWake is OFF';
  } else {
    statusDot.classList.remove('active');
    statusText.textContent = 'No media playing';
  }
}

function loadGlobal() {
  chrome.storage.local.get({ enabled: true }, (items) => {
    toggle.checked = !!(items && items.enabled);
    toggle.disabled = false;
  });
}

function loadTabState() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || !tabs[0]) {
      setStatus('Not active on this page', false);
      return;
    }
    currentTabId = tabs[0].id;
    chrome.tabs.sendMessage(currentTabId, { type: 'GET_STATE' }, (res) => {
      if (chrome.runtime.lastError || !res) {
        statusDot.classList.remove('active');
        statusText.textContent = 'Not active on this page';
        return;
      }
      updateUI(res);
    });
  });
}

function refresh() {
  loadGlobal();
  loadTabState();
}

// Registered synchronously at top level (not inside an async callback),
// so a fast click right after the popup opens is never lost.
toggle.addEventListener('change', () => {
  const val = toggle.checked;
  chrome.storage.local.set({ enabled: val }, () => {
    if (chrome.runtime.lastError) {
      statusText.textContent = 'Could not save setting';
      return;
    }
    // Nudge the current tab immediately; every other tab follows via
    // storage.onChanged. If there is no content script here (e.g. the
    // extension was just reloaded), inject it and retry once.
    if (currentTabId == null) {
      loadTabState();
      return;
    }
    chrome.tabs.sendMessage(currentTabId, { type: 'TOGGLE', enabled: val }, (res) => {
      if (chrome.runtime.lastError || !res) {
        chrome.scripting.executeScript({ target: { tabId: currentTabId }, files: ['content.js'] }, () => {
          if (chrome.runtime.lastError) {
            statusText.textContent = 'Not active on this page';
            return;
          }
          setTimeout(() => {
            chrome.tabs.sendMessage(currentTabId, { type: 'TOGGLE', enabled: val }, (r) => {
              if (!chrome.runtime.lastError && r) updateUI(r);
            });
          }, 300);
        });
      } else {
        updateUI(res);
      }
    });
  });
});

// Keep the popup live if the setting changes elsewhere (another tab).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.enabled) return;
  toggle.checked = changes.enabled.newValue !== false;
  loadTabState();
});

refresh();
