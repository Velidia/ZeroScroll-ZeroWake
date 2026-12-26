// ZeroWake Background Service Worker v1.5
// Tracks active tabs, updates badge, and runs a keepalive alarm.
//
// MV3 service workers are killed after ~30s idle, which used to wipe the
// in-memory activeTabs set and silently stop the keepalive. To survive
// that, the set is rebuilt from scratch whenever the worker wakes:
// query all YouTube Music tabs and ping each for its real state.

const KEEPALIVE_ALARM = 'zerowake-keepalive';
const ALARM_PERIOD_MIN = 0.5; // 30s — Chrome minimum period for alarms

let activeTabs = new Set();
let rebuildInFlight = null;

// ═══════════════════════════════════
// Badge
// ═══════════════════════════════════
function setBadge(tabId, on) {
  chrome.action.setBadgeText({ text: on ? 'ON' : '', tabId }, () => void chrome.runtime.lastError);
  if (on) {
    chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId }, () => void chrome.runtime.lastError);
  }
}

// ═══════════════════════════════════
// Keepalive alarm (lifecycle-safe)
// ═══════════════════════════════════
function ensureAlarm() {
  chrome.alarms.get(KEEPALIVE_ALARM, (alarm) => {
    void chrome.runtime.lastError;
    if (!alarm) {
      chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: ALARM_PERIOD_MIN });
    }
  });
}

function maybeStopAlarm() {
  if (activeTabs.size === 0) {
    chrome.alarms.clear(KEEPALIVE_ALARM, () => void chrome.runtime.lastError);
  }
}

// ═══════════════════════════════════
// Rebuild active-tab state after worker restart
// ═══════════════════════════════════
function rebuildActiveTabs() {
  if (rebuildInFlight) return rebuildInFlight;
  rebuildInFlight = new Promise((resolve) => {
    chrome.tabs.query({ url: ['*://music.youtube.com/*', '*://*.music.youtube.com/*'] }, (tabs) => {
      void chrome.runtime.lastError;
      const found = new Set();
      const list = tabs || [];
      if (list.length === 0) {
        activeTabs = found;
        resolve(found);
        return;
      }
      let pending = list.length;
      const done = () => {
        if (--pending === 0) {
          activeTabs = found;
          if (found.size > 0) ensureAlarm();
          else maybeStopAlarm();
          resolve(found);
        }
      };
      for (const tab of list) {
        setBadge(tab.id, false);
        chrome.tabs.sendMessage(tab.id, { type: 'GET_STATE' }, (res) => {
          const err = chrome.runtime.lastError;
          if (!err && res && res.active) {
            found.add(tab.id);
            setBadge(tab.id, true);
          }
          done();
        });
      }
    });
  }).finally(() => { rebuildInFlight = null; });
  return rebuildInFlight;
}

// Run a rebuild on every wake-up (install, worker restart, alarm tick).
chrome.runtime.onStartup.addListener(() => { rebuildActiveTabs(); });
rebuildActiveTabs();

// ═══════════════════════════════════
// State reports from content scripts
// ═══════════════════════════════════
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'STATE' && sender.tab) {
    const tabId = sender.tab.id;
    if (msg.active) {
      activeTabs.add(tabId);
      setBadge(tabId, true);
      ensureAlarm();
    } else {
      activeTabs.delete(tabId);
      setBadge(tabId, false);
      maybeStopAlarm();
    }
  }
  return true;
});

// ═══════════════════════════════════
// Keepalive alarm tick
// ═══════════════════════════════════
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== KEEPALIVE_ALARM) return;

  // Worker may have just woken with an empty set: rebuild first, then ping.
  if (activeTabs.size === 0) {
    await rebuildActiveTabs();
  }
  if (activeTabs.size === 0) {
    maybeStopAlarm();
    return;
  }

  for (const tabId of [...activeTabs]) {
    chrome.tabs.sendMessage(tabId, { type: 'KEEPALIVE' }, (res) => {
      if (chrome.runtime.lastError) {
        // Tab closed or content script gone
        activeTabs.delete(tabId);
        setBadge(tabId, false);
        maybeStopAlarm();
      } else if (res && res.playing === false) {
        // Media stopped but STATE-off was missed (edge case)
        activeTabs.delete(tabId);
        setBadge(tabId, false);
        maybeStopAlarm();
      }
      // res.playing === true but audio suspended: keep tracking the tab,
      // a user gesture in it will resume the AudioContext. The status
      // line in the popup surfaces 'suspended' honestly.
    });
  }
});

// ═══════════════════════════════════
// Cleanup
// ═══════════════════════════════════
chrome.tabs.onRemoved.addListener((tabId) => {
  activeTabs.delete(tabId);
  maybeStopAlarm();
});

// On install, clear stale state. (onUpdate intentionally keeps settings.)
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    activeTabs.clear();
    chrome.alarms.clear(KEEPALIVE_ALARM, () => void chrome.runtime.lastError);
    setBadge(undefined, false);
  }
});
