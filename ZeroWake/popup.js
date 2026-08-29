const toggle = document.getElementById('toggle');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

function updateUI(state) {
  if (!state) return;
  toggle.checked = state.enabled;
  if (state.active) {
    statusDot.classList.add('active');
    statusText.textContent = `Media playing (${state.mediaCount} source${state.mediaCount > 1 ? 's' : ''})`;
  } else {
    statusDot.classList.remove('active');
    statusText.textContent = 'No media playing';
  }
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (!tabs || !tabs[0]) return;
  const tabId = tabs[0].id;

  chrome.tabs.sendMessage(tabId, { type: 'GET_STATE' }, (res) => {
    if (chrome.runtime.lastError || !res) {
      statusText.textContent = 'Not active on this page';
      return;
    }
    updateUI(res);
  });

  toggle.addEventListener('change', () => {
    const val = toggle.checked;
    chrome.tabs.sendMessage(tabId, { type: 'TOGGLE', enabled: val }, (res) => {
      if (chrome.runtime.lastError) {
        // Inject content script if missing
        chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js']
        }, () => {
          setTimeout(() => {
            chrome.tabs.sendMessage(tabId, { type: 'TOGGLE', enabled: val }, (r) => updateUI(r));
          }, 300);
        });
      } else {
        updateUI(res);
      }
    });
  });
});
