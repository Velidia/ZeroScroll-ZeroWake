/**
 * ZeroScroll v4.3.1 - Universal Continuous Auto-Scroll Engine
 * Supported: YouTube Shorts, Instagram Reels, TikTok Web, Facebook Reels, and ANY Video Feed Website!
 */

(function () {
  'use strict';

  if (window.__ZeroScrollV4) return;
  window.__ZeroScrollV4 = true;

  // ═══════════════════════════════════
  // Platform Detection
  // ═══════════════════════════════════
  const hostname = location.hostname;
  const isYouTube   = hostname.includes('youtube.com');
  const isInstagram = hostname.includes('instagram.com');
  const isTikTok    = hostname.includes('tiktok.com');
  const isFacebook  = hostname.includes('facebook.com');
  const isGeneric   = !isYouTube && !isInstagram && !isTikTok && !isFacebook;

  const PLATFORM_LABEL = isYouTube   ? 'YouTube Shorts' 
                       : isInstagram ? 'Instagram Reels' 
                       : isTikTok    ? 'TikTok Web' 
                       : isFacebook  ? 'Facebook Reels' 
                       : 'Universal Feed';

  const PLATFORM_KEY   = isYouTube   ? 'ytEnabled' 
                       : isInstagram ? 'igEnabled' 
                       : isTikTok    ? 'ttEnabled' 
                       : isFacebook  ? 'fbEnabled' 
                       : 'universalEnabled';

  const log = (...args) => console.log('%c[ZeroScroll v4.0]', 'color:#8b5cf6;font-weight:bold', ...args);
  log(`Loaded on ${PLATFORM_LABEL} (${hostname})`);

  // ═══════════════════════════════════
  // Configuration & Storage
  // ═══════════════════════════════════
  let config = {
    enabled: true,
    scrollDelay: 400,
    hudEnabled: true,
    ytEnabled: true,
    igEnabled: true,
    ttEnabled: true,
    fbEnabled: true,
    universalEnabled: true,
  };

  let configLoaded = false;

  function loadConfig() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(Object.keys(config), (items) => {
          if (items) Object.assign(config, items);
          configLoaded = true;
          updateHud();
        });
        // Safety net: never stay locked out if the storage callback stalls.
        setTimeout(() => {
          if (!configLoaded) { configLoaded = true; updateHud(); }
        }, 3000);
      } else {
        configLoaded = true;
      }
    } catch (e) {
      configLoaded = true;
    }
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes) => {
        for (const k in changes) config[k] = changes[k].newValue;
        updateHud();
      });
    }
  } catch (e) {}

  loadConfig();

  function isActive() {
    // configLoaded gate: config starts as all-true defaults, so without
    // this gate a tab could auto-scroll for a few frames on an old
    // stored "disabled" setting before storage finishes loading.
    return configLoaded && config.enabled && config[PLATFORM_KEY];
  }

  // ═══════════════════════════════════
  // MAIN World bridge (CSP-safe)
  // Inline <script> injection is blocked by strict page CSP. Instead we
  // dispatch a CustomEvent that main.js (loaded in MAIN world) listens for.
  // ═══════════════════════════════════
  function fireMainWorldArrowDown() {
    try {
      // Dispatch ONLY on document (bubbles to the MAIN-world window
      // listener exactly once). Dispatching on window too made the
      // page's ArrowDown handler fire multiple times per scroll.
      const ev = new CustomEvent('__zeroscroll_go', { bubbles: true, composed: true });
      document.dispatchEvent(ev);
    } catch (e) {}
  }

  // ═══════════════════════════════════
  // HUD Widget (Shadow DOM)
  // ═══════════════════════════════════
  let hudEl = null, hudShadow = null;

  function createHud() {
    if (hudEl) return;
    hudEl = document.createElement('div');
    hudEl.id = 'zerscrl-hud';
    hudEl.style.cssText = 'all:initial;position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:system-ui,-apple-system,sans-serif;';
    hudShadow = hudEl.attachShadow({ mode: 'closed' });
    hudShadow.innerHTML = `
      <style>
        :host{all:initial}
        .h{background:rgba(15,23,42,.92);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:8px 12px;display:flex;align-items:center;gap:8px;color:#f8fafc;font-size:12px;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.45);user-select:none;transition:opacity .3s}
        .h.off{opacity:.45;filter:grayscale(.7)}
        .dot{width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 8px #10b981;transition:background .3s}
        .h.off .dot{background:#ef4444;box-shadow:0 0 8px #ef4444}
        .nm{font-weight:700;background:linear-gradient(135deg,#a855f7,#6366f1);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
        .pl{background:rgba(255,255,255,.12);padding:2px 6px;border-radius:5px;font-size:10px;color:#cbd5e1}
        .btn{background:rgba(255,255,255,.12);border:none;color:#fff;padding:3px 8px;border-radius:6px;cursor:pointer;font-size:10px;font-weight:600;transition:background .15s}
        .btn:hover{background:rgba(255,255,255,.25)}
        .pb{position:absolute;bottom:0;left:10px;right:10px;height:2px;background:rgba(255,255,255,.1);border-radius:2px;overflow:hidden}
        .pf{height:100%;width:0%;background:linear-gradient(90deg,#a855f7,#6366f1);transition:width .15s linear}
      </style>
      <div class="h" id="card">
        <div class="dot" id="dot"></div>
        <span class="nm">ZeroScroll</span>
        <span class="pl">${PLATFORM_LABEL}</span>
        <button class="btn" id="btn">AUTO</button>
        <div class="pb"><div class="pf" id="bar"></div></div>
      </div>
    `;
    document.body.appendChild(hudEl);
    hudShadow.getElementById('btn').addEventListener('click', () => {
      config.enabled = !config.enabled;
      try { chrome.storage.local.set({ enabled: config.enabled }); } catch(e) {}
      updateHud();
    });
  }

  function updateHud() {
    if (!config.hudEnabled) { if (hudEl) hudEl.style.display = 'none'; return; }
    createHud();
    if (!hudShadow) return;
    hudEl.style.display = '';
    const on = isActive();
    hudShadow.getElementById('card').className = on ? 'h' : 'h off';
    hudShadow.getElementById('btn').textContent = on ? 'ON' : 'OFF';
  }

  function setProgress(pct) {
    if (!hudShadow) return;
    const b = hudShadow.getElementById('bar');
    if (b) b.style.width = Math.min(100, Math.max(0, pct)) + '%';
  }

  // ═══════════════════════════════════
  // User Interaction Guard
  // Prevents auto-scroll from firing when the user is interacting
  // (e.g. clicking/dragging the video seek bar to jump to a different
  // minute, scrolling manually, or pressing keys).
  // ═══════════════════════════════════
  let lastUserInput = 0;
  const USER_INPUT_GRACE_MS = 2500;
  // Window during which OUR OWN scroll dispatches (smooth scrollIntoView,
  // ArrowDown keydown, wheel) must not be recorded as user interaction —
  // otherwise a <2.5s video right after a long one gets skipped.
  let ownScrollUntil = 0;

  function markUserInput() {
    if (Date.now() < ownScrollUntil) return;
    lastUserInput = Date.now();
  }
  function isUserInteracting() {
    if (Date.now() < ownScrollUntil) return false;
    return Date.now() - lastUserInput < USER_INPUT_GRACE_MS;
  }

  // Capture-phase so we catch the interaction even if the page calls stopPropagation.
  // Include *move* events so that a long drag on the seek timeline (which fires
  // mousemove/touchmove continuously) keeps `lastUserInput` fresh — otherwise a
  // drag longer than USER_INPUT_GRACE_MS would let auto-scroll fire mid-drag.
  ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'touchstart', 'touchmove', 'keydown', 'wheel', 'scroll'].forEach((evtName) => {
    document.addEventListener(evtName, markUserInput, { capture: true, passive: true });
  });
  // Also cover interactions that start before content script attaches
  markUserInput();

  // ═══════════════════════════════════
  // Universal Multi-Strategy Scroll Engine
  // ═══════════════════════════════════
  let scrollLock = false;
  let lastScrollAt = 0;
  const SCROLL_COOLDOWN_MS = 1200; // min gap between auto-scrolls

  // getClientRects-based visibility: offsetParent is null for fixed-position
  // elements, which wrongly rejected visible buttons.
  function visible(el) {
    return !!el && el.getClientRects().length > 0;
  }

  function clickFirst(selectors) {
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && visible(btn)) { btn.click(); return true; }
    }
    return false;
  }

  // Identity of the currently active video. Movement = different element
  // or different source. currentTime is deliberately excluded: it always
  // advances, which would fake "movement" on the same video.
  function videoSig() {
    const v = getActiveVideo();
    if (!v) return null;
    return { el: v, src: v.currentSrc || v.src || '' };
  }

  function videoMoved(before) {
    const nowSig = videoSig();
    if (!nowSig) return true; // unknown (navigating?) — stop the chain
    if (!before) return true;
    return nowSig.el !== before.el || nowSig.src !== before.src;
  }

  function doScroll() {
    if (!isActive() || scrollLock) return false;
    const now = Date.now();
    if (now - lastScrollAt < SCROLL_COOLDOWN_MS) return false;
    scrollLock = true;
    lastScrollAt = now;
    setProgress(100);
    log('Auto-scrolling to next video...');

    const before = videoSig();

    setTimeout(() => {
      ownScrollUntil = Date.now() + 1500;
      const steps = [];

      // ═══ Platform-specific primary step (click/scroll) ═══
      if (isYouTube) {
        steps.push(() => {
          if (clickFirst([
            '#navigation-button-down button',
            '#navigation-button-down ytd-button-renderer button',
            '#navigation-button-down tp-yt-paper-button',
            'ytd-reel-video-renderer[is-active] #navigation-button-down button',
            'button[aria-label="Next video"]',
            'button[aria-label*="Next" i]',
          ])) return true;
          const container = document.querySelector('#shorts-container');
          if (container && container.scrollHeight > container.clientHeight) {
            container.scrollBy({ top: container.clientHeight, behavior: 'smooth' });
            return true;
          }
          const activeReel = document.querySelector('ytd-reel-video-renderer[is-active]');
          if (activeReel && activeReel.nextElementSibling) {
            activeReel.nextElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return true;
          }
          return false;
        });
      }

      if (isTikTok) {
        steps.push(() => clickFirst([
          'button[data-e2e="arrow-right"]',
          '[data-e2e="arrow-right"]',
          'button[aria-label="Go to next video"]',
          'button[aria-label="Scroll down"]',
          'button[aria-label*="Next" i]',
        ]));
      }

      if (isFacebook) {
        steps.push(() => clickFirst([
          'div[role="button"][aria-label*="Next" i]',
          'div[role="button"][aria-label*="Selanjutnya" i]',
          'div[aria-label="Next Reel"]',
          'div[aria-label="Reel berikutnya"]',
          'div[role="button"][aria-label*="Down" i]',
          'a[aria-label*="Next" i]',
        ]));
      }

      if (isInstagram) {
        steps.push(() => {
          const videos = document.querySelectorAll('video');
          for (const v of videos) {
            const rect = v.getBoundingClientRect();
            const centerY = rect.top + rect.height / 2;
            if (centerY > 0 && centerY < window.innerHeight && !v.paused) {
              let parent = v;
              for (let i = 0; i < 15; i++) {
                parent = parent.parentElement;
                if (!parent) break;
                const next = parent.nextElementSibling;
                if (next && next.querySelector('video')) {
                  next.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  return true;
                }
              }
            }
          }
          return false;
        });
      }

      // ═══ Universal fallback A: next video element into view ═══
      steps.push(() => {
        const videos = Array.from(document.querySelectorAll('video'));
        const activeV = getActiveVideo();
        if (activeV && videos.length > 1) {
          const idx = videos.indexOf(activeV);
          if (idx !== -1 && idx < videos.length - 1) {
            videos[idx + 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
            return true;
          }
        }
        return false;
      });

      // ═══ Fallback B: trusted ArrowDown from MAIN world ═══
      steps.push(() => { fireMainWorldArrowDown(); return true; });

      // ═══ Fallback C: viewport scrollBy (last resort, exclusive) ═══
      steps.push(() => { window.scrollBy({ top: window.innerHeight, behavior: 'smooth' }); return true; });

      // Run steps one at a time; advance only if the active video did
      // not actually change. Steps NEVER stack in the same tick.
      const runStep = (i) => {
        if (i >= steps.length) return;
        let dispatched = false;
        try { dispatched = !!steps[i](); } catch (e) {}
        if (i === steps.length - 1) return;
        setTimeout(() => {
          if (videoMoved(before)) return;
          // No verifiable movement: try the next fallback. If the step
          // did not even dispatch (selector miss), fall through at once
          // on the next tick instead of waiting the full verify window.
          runStep(i + 1);
        }, dispatched ? 700 : 50);
      };
      runStep(0);

      // Unlock after animations/verification settle
      setTimeout(() => {
        setProgress(0);
        scrollLock = false;
      }, 1500);
    }, Math.max(50, config.scrollDelay));

    return true;
  }

  // ═══════════════════════════════════
  // Video Tracking Engine
  // ═══════════════════════════════════
  const attached = new WeakSet();
  // Tracks when a video was last manually seeked, so we don't auto-scroll a
  // video the user deliberately scrubbed near its end.
  const lastSeekAt = new WeakMap();
  const SEEK_SKIP_MS = 4000;

  function attachVideoListeners(video) {
    if (attached.has(video)) return;
    attached.add(video);

    // Event 1: `ended`
    video.addEventListener('ended', () => {
      if (!isActive()) return;
      // If the user is still dragging/scrubbing or just seeked to the very end,
      // don't yank them to the next video.
      if (isUserInteracting()) return;
      if (Date.now() - (lastSeekAt.get(video) || 0) < SEEK_SKIP_MS) return;
      log('EVENT: video ended');
      doScroll();
    });

    // Any seek (manual scrub or jump) marks the video as "seeking" for a window
    video.addEventListener('seeked', () => {
      lastSeekAt.set(video, Date.now());
    });

    // Event 2: `timeupdate` (near-end trigger)
    let timeupdateTriggered = false;
    video.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      // If the user is seeking/scrubbing, do NOT auto-scroll.
      if (isUserInteracting()) {
        timeupdateTriggered = false; // reset so one real end still fires once later
        return;
      }
      const dur = video.duration;
      const ct = video.currentTime;
      if (!dur || isNaN(dur) || dur <= 0) return;

      if (video === getActiveVideo()) {
        setProgress((ct / dur) * 100);
      }

      // Skip near-end scroll if the user recently seeked this video (e.g. scrubbed
      // to just before the end) — don't jump away from what they're watching.
      const recentlySeeked = Date.now() - (lastSeekAt.get(video) || 0) < SEEK_SKIP_MS;

      if (dur - ct <= 0.3 && ct > 0.5 && !timeupdateTriggered && !recentlySeeked) {
        log('EVENT: timeupdate near-end trigger');
        if (doScroll()) timeupdateTriggered = true;
      }
      if (ct < 1.0) {
        timeupdateTriggered = false;
      }
    });

    // Event 3: `seeking` (loop-jump trigger for platforms with loop attribute)
    video.addEventListener('seeking', () => {
      // Only treat as a genuine loop-restart when the user is NOT interacting
      // AND the video was near its end moments ago (a real loop-back).
      if (!isActive() || scrollLock) return;
      if (isUserInteracting()) return;
      const recentlySeeked = Date.now() - (lastSeekAt.get(video) || 0) < SEEK_SKIP_MS;
      if (recentlySeeked) return;
      // Near-end window check via last known progress
      const nearEnd = (video.duration > 0 &&
                       lastTrackedTime > video.duration * 0.85);
      if (nearEnd && video.currentTime < 0.5 && video.duration > 0) {
        log('EVENT: seeking loop-jump detected (near-end)');
        doScroll();
      }
    });
  }

  // ── RAF Polling (safety net for dynamic SPA videos) ──
  let lastTrackedVideo = null;
  let lastTrackedTime = -1;

  let lastRafCheck = 0;
  function rafPoll() {
    requestAnimationFrame(rafPoll);
    if (!isActive()) return;
    const rafNow = performance.now();
    if (rafNow - lastRafCheck < 150) return;
    lastRafCheck = rafNow;

    const video = getActiveVideo();
    if (!video) return;

    attachVideoListeners(video);

    const ct = video.currentTime;
    const dur = video.duration;
    if (!dur || isNaN(dur) || dur <= 0) { lastTrackedTime = ct; return; }

    if (video !== lastTrackedVideo) {
      lastTrackedVideo = video;
      lastTrackedTime = ct;
      return;
    }

    if (lastTrackedTime > dur * 0.85 && lastTrackedTime > 1.0 && ct < 0.5 && !scrollLock && !isUserInteracting()
        && (Date.now() - (lastSeekAt.get(video) || 0) >= SEEK_SKIP_MS)) {
      log('RAF: loop-jump detected');
      doScroll();
    }

    lastTrackedTime = ct;
  }

  // ═══════════════════════════════════
  // Active Video Finder
  // ═══════════════════════════════════
  function getActiveVideo() {
    if (isYouTube) {
      const activeReel = document.querySelector('ytd-reel-video-renderer[is-active]');
      if (activeReel) {
        const v = activeReel.querySelector('video');
        if (v) return v;
      }
    }

    const all = document.querySelectorAll('video');
    let best = null, bestScore = -Infinity;
    const cy = window.innerHeight / 2;

    for (const v of all) {
      const r = v.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > window.innerHeight) continue;
      let score = -Math.abs((r.top + r.height / 2) - cy);
      if (!v.paused && v.readyState >= 2) score += 10000;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }

  // ═══════════════════════════════════
  // DOM Observer & Scanner
  // ═══════════════════════════════════
  function scanVideos() {
    document.querySelectorAll('video').forEach(attachVideoListeners);
  }

  let scanQueued = false;
  const domObserver = new MutationObserver(() => {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => { scanQueued = false; scanVideos(); });
  });

  function init() {
    log('Initializing Universal Auto-Scroll...');
    scanVideos();
    rafPoll();
    updateHud();

    if (document.body) {
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(scanVideos, 5000);
  }

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }

  // ═══════════════════════════════════
  // Popup Message Listener
  // ═══════════════════════════════════
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg.type === 'GET_STATUS') {
          sendResponse({
            platform: PLATFORM_LABEL,
            enabled: config.enabled,
            platformEnabled: config[PLATFORM_KEY],
            config,
          });
        } else if (msg.type === 'SET_CONFIG') {
          Object.assign(config, msg.config);
          updateHud();
          sendResponse({ success: true, config });
        }
        return true;
      });
    }
  } catch (e) {}

})();
