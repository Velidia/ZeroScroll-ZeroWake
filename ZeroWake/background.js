// ZeroWake Background Service Worker v1.1
// Tracks active tabs, updates badge, and runs keepalive alarm
// to survive Chrome's tab throttling in background.

let activeTabs = new Set();

// ═══════════════════════════════════
// State Tracking + Badge
// ═══════════════════════════════════
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'STATE' && sender.tab) {
    const tabId = sender.tab.id;
    if (msg.active) {
      activeTabs.add(tabId);
      chrome.action.setBadgeText({ text: 'ON', tabId });
      chrome.action.setBadgeBackgroundColor({ color: '#22c55e', tabId });
      // Start keepalive alarm when any tab is active
      ensureAlarm();
    } else {
      activeTabs.delete(tabId);
      chrome.action.setBadgeText({ text: '', tabId });
      // Stop alarm if no tabs active
      if (activeTabs.size === 0) {
        chrome.alarms.clear('zerowake-keepalive');
      }
    }
  }
  return true;
});

// ═══════════════════════════════════
// Keepalive Alarm
// Chrome throttles background tabs (setInterval → 1x/min).
// chrome.alarms fires reliably even when tab is throttled.
// Every 20s: ping all active tabs to re-assert silent audio.
// ═══════════════════════════════════
function ensureAlarm() {
  chrome.alarms.get('zerowake-keepalive', (alarm) => {
    if (!alarm) {
      chrome.alarms.create('zerowake-keepalive', { periodInMinutes: 20 / 60 }); // 20 seconds
    }
  });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== 'zerowake-keepalive') return;

  // Ping all active tabs
  for (const tabId of activeTabs) {
    chrome.tabs.sendMessage(tabId, { type: 'KEEPALIVE' }, (res) => {
      if (chrome.runtime.lastError) {
        // Tab closed or content script gone
        activeTabs.delete(tabId);
        chrome.action.setBadgeText({ text: '', tabId });
      } else if (res && !res.kept) {
        // Media stopped but didn't notify (edge case)
        activeTabs.delete(tabId);
        chrome.action.setBadgeText({ text: '', tabId });
      }
    });
  }

  // Stop alarm if no active tabs remain
  if (activeTabs.size === 0) {
    chrome.alarms.clear('zerowake-keepalive');
  }
});

// ═══════════════════════════════════
// Cleanup
// ═══════════════════════════════════
chrome.tabs.onRemoved.addListener((tabId) => {
  activeTabs.delete(tabId);
  if (activeTabs.size === 0) {
    chrome.alarms.clear('zerowake-keepalive');
  }
});

// On install/startup, clear stale state
chrome.runtime.onInstalled.addListener(() => {
  activeTabs.clear();
  chrome.alarms.clear('zerowake-keepalive');
});
