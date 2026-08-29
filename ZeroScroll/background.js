// ZeroScroll Background Service Worker
const DEFAULT_SETTINGS = {
  enabled: true,
  scrollDelay: 400,
  hudEnabled: true,
  ytEnabled: true,
  igEnabled: true,
  ttEnabled: true,
  fbEnabled: true,
  universalEnabled: true
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (items) => {
    const initial = {};
    for (const key in DEFAULT_SETTINGS) {
      if (items[key] === undefined) {
        initial[key] = DEFAULT_SETTINGS[key];
      }
    }
    if (Object.keys(initial).length > 0) {
      chrome.storage.local.set(initial, () => {
        console.log('[ZeroScroll] Initialized default settings:', initial);
      });
    }
  });
});

