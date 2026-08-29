// ZeroScroll MAIN-world helper (CSP-safe)
// Runs in the page's MAIN world (extension-priv SAR, NOT subject to page CSP).
// Receives a CustomEvent from the isolated-world content script and
// synthesizes a trusted ArrowDown keydown that page scripts can observe.
(() => {
  'use strict';
  if (window.__zeroscrollMain) return;
  window.__zeroscrollMain = true;

  function fireArrowDown() {
    const opts = {
      key: 'ArrowDown',
      code: 'ArrowDown',
      keyCode: 40,
      which: 40,
      bubbles: true,
      cancelable: true,
      composed: true
    };
    const ev = new KeyboardEvent('keydown', opts);
    document.dispatchEvent(ev);
    if (document.activeElement && document.activeElement.dispatchEvent) {
      document.activeElement.dispatchEvent(ev);
    }
    window.dispatchEvent(ev);
  }

  document.addEventListener('__zeroscroll_go', fireArrowDown);
  window.addEventListener('__zeroscroll_go', fireArrowDown);
})();
