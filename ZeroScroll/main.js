// ZeroScroll MAIN-world helper (CSP-safe)
// Runs in the page's MAIN world (extension-privileged, NOT subject to page CSP).
// Receives a CustomEvent from the isolated-world content script and
// synthesizes ONE trusted ArrowDown keydown at the focused element.
// The event bubbles body -> document -> window, so page handlers anywhere
// up the chain observe it exactly once. (Previously the same event object
// was dispatched to document, activeElement, AND window, and listened for
// on both document and window — a single scroll could fire the page's
// ArrowDown handler three or four times.)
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
    const target = document.activeElement || document.body || document;
    target.dispatchEvent(new KeyboardEvent('keydown', opts));
  }

  // Listen ONLY on window: the content script dispatches the CustomEvent
  // on document with bubbles:true, which reaches window exactly once;
  // a dispatch directly on window also lands here exactly once.
  window.addEventListener('__zeroscroll_go', fireArrowDown);
})();
