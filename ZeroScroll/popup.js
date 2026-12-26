document.addEventListener('DOMContentLoaded', () => {
  const masterToggle = document.getElementById('masterToggle');
  const ytToggle = document.getElementById('ytToggle');
  const igToggle = document.getElementById('igToggle');
  const ttToggle = document.getElementById('ttToggle');
  const fbToggle = document.getElementById('fbToggle');
  const univToggle = document.getElementById('univToggle');
  const hudToggle = document.getElementById('hudToggle');
  const delaySlider = document.getElementById('delaySlider');
  const delayVal = document.getElementById('delayVal');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const siteName = document.getElementById('siteName');

  let masterEnabled = true;
  let platformEnabled = true; // platform of the tab the popup was opened on

  const defaultKeys = {
    enabled: true,
    scrollDelay: 400,
    hudEnabled: true,
    ytEnabled: true,
    igEnabled: true,
    ttEnabled: true,
    fbEnabled: true,
    universalEnabled: true
  };

  // Load stored settings
  chrome.storage.local.get(defaultKeys, (items) => {
    masterToggle.checked = items.enabled;
    ytToggle.checked = items.ytEnabled;
    igToggle.checked = items.igEnabled;
    ttToggle.checked = items.ttEnabled;
    if (fbToggle) fbToggle.checked = items.fbEnabled;
    if (univToggle) univToggle.checked = items.universalEnabled;
    hudToggle.checked = items.hudEnabled;
    delaySlider.value = items.scrollDelay;
    delayVal.textContent = `${items.scrollDelay} ms`;
    masterEnabled = items.enabled;
    updateStatusBadge();
  });

  // Query active tab to detect site
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || !tabs[0]) {
      siteName.textContent = 'Unknown';
      return;
    }

    const url = tabs[0].url || '';
    if (url.includes('youtube.com')) {
      siteName.textContent = 'YouTube Shorts';
    } else if (url.includes('instagram.com')) {
      siteName.textContent = 'Instagram Reels';
    } else if (url.includes('tiktok.com')) {
      siteName.textContent = 'TikTok Web';
    } else if (url.includes('facebook.com')) {
      siteName.textContent = 'Facebook Reels';
    } else {
      siteName.textContent = 'Universal Video Feed';
    }

    // Try messaging active tab for status
    chrome.tabs.sendMessage(tabs[0].id, { type: 'GET_STATUS' }, (res) => {
      if (chrome.runtime.lastError || !res) {
        return;
      }
      if (res.platform) {
        siteName.textContent = res.platform;
      }
      if (res.platformEnabled !== undefined) {
        platformEnabled = res.platformEnabled !== false;
        updateStatusBadge();
      }
    });
  });

  function updateStatusBadge() {
    const effective = masterEnabled && platformEnabled;
    if (effective) {
      statusDot.classList.remove('disabled');
      statusText.textContent = 'Active';
    } else {
      statusDot.classList.add('disabled');
      statusText.textContent = masterEnabled ? 'Platform OFF' : 'Disabled';
    }
  }

  function saveAndBroadcast(updatedSettings) {
    chrome.storage.local.set(updatedSettings, () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { type: 'SET_CONFIG', config: updatedSettings });
        }
      });
    });
  }

  masterToggle.addEventListener('change', (e) => {
    const val = e.target.checked;
    masterEnabled = val;
    updateStatusBadge();
    saveAndBroadcast({ enabled: val });
  });

  ytToggle.addEventListener('change', (e) => saveAndBroadcast({ ytEnabled: e.target.checked }));
  igToggle.addEventListener('change', (e) => saveAndBroadcast({ igEnabled: e.target.checked }));
  ttToggle.addEventListener('change', (e) => saveAndBroadcast({ ttEnabled: e.target.checked }));
  if (fbToggle) fbToggle.addEventListener('change', (e) => saveAndBroadcast({ fbEnabled: e.target.checked }));
  if (univToggle) univToggle.addEventListener('change', (e) => saveAndBroadcast({ universalEnabled: e.target.checked }));
  hudToggle.addEventListener('change', (e) => saveAndBroadcast({ hudEnabled: e.target.checked }));

  delaySlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    delayVal.textContent = `${val} ms`;
    saveAndBroadcast({ scrollDelay: val });
  });
});


