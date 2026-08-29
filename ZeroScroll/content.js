/**
 * ZeroScroll v4.3 - Universal Continuous Auto-Scroll Engine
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

  function loadConfig() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(Object.keys(config), (items) => {
          if (items) Object.assign(config, items);
          updateHud();
        });
      }
    } catch (e) {}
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
    return config.enabled && config[PLATFORM_KEY];
  }

  // ═══════════════════════════════════
  // MAIN World bridge (CSP-safe)
  // Inline <script> injection is blocked by strict page CSP. Instead we
  // dispatch a CustomEvent that main.js (loaded in MAIN world) listens for.
  // ═══════════════════════════════════
  function fireMainWorldArrowDown() {
    try {
      const ev = new CustomEvent('__zeroscroll_go', { bubbles: true, composed: true });
      document.dispatchEvent(ev);
      window.dispatchEvent(ev);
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

  function markUserInput() { lastUserInput = Date.now(); }
  function isUserInteracting() {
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

  function doScroll() {
    if (!isActive() || scrollLock) return;
    scrollLock = true;
    log('⬇ Auto-scrolling to next video...');
    setProgress(100);

    setTimeout(() => {
      let done = false;

      // ═══ YOUTUBE SHORTS ═══
      if (isYouTube) {
        const btnSelectors = [
          '#navigation-button-down button',
          '#navigation-button-down ytd-button-renderer button',
          '#navigation-button-down tp-yt-paper-button',
          'ytd-reel-video-renderer[is-active] #navigation-button-down button',
          'button[aria-label="Next video"]',
          'button[aria-label*="Next" i]',
        ];
        for (const sel of btnSelectors) {
          const btn = document.querySelector(sel);
          if (btn && btn.offsetParent !== null) {
            btn.click();
            done = true;
            break;
          }
        }
        if (!done) {
          const container = document.querySelector('#shorts-container');
          if (container && container.scrollHeight > container.clientHeight) {
            container.scrollBy({ top: container.clientHeight, behavior: 'smooth' });
            done = true;
          }
        }
        if (!done) {
          const activeReel = document.querySelector('ytd-reel-video-renderer[is-active]');
          if (activeReel?.nextElementSibling) {
            activeReel.nextElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
            done = true;
          }
        }
      }

      // ═══ TIKTOK ═══
      if (isTikTok && !done) {
        const ttSelectors = [
          'button[data-e2e="arrow-right"]',
          '[data-e2e="arrow-right"]',
          'button[aria-label="Go to next video"]',
          'button[aria-label="Scroll down"]',
          'button[aria-label*="Next" i]',
        ];
        for (const sel of ttSelectors) {
          const btn = document.querySelector(sel);
          if (btn) {
            btn.click();
            done = true;
            break;
          }
        }
      }

      // ═══ FACEBOOK REELS ═══
      if (isFacebook && !done) {
        const fbSelectors = [
          'div[role="button"][aria-label*="Next" i]',
          'div[role="button"][aria-label*="Selanjutnya" i]',
          'div[aria-label="Next Reel"]',
          'div[aria-label="Reel berikutnya"]',
          'div[role="button"][aria-label*="Down" i]',
          'a[aria-label*="Next" i]',
        ];
        for (const sel of fbSelectors) {
          const btn = document.querySelector(sel);
          if (btn && btn.offsetParent !== null) {
            btn.click();
            done = true;
            break;
          }
        }
      }

      // ═══ INSTAGRAM REELS ═══
      if (isInstagram && !done) {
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
                done = true;
                break;
              }
            }
            if (done) break;
          }
        }
      }

      // ═══ UNIVERSAL FALLBACK (For Facebook, Reddit, X, and any Video Site) ═══
      if (!done) {
        // Fallback A: Find next video element in DOM and scroll into view
        const videos = Array.from(document.querySelectorAll('video'));
        const activeV = getActiveVideo();
        if (activeV && videos.length > 1) {
          const idx = videos.indexOf(activeV);
          if (idx !== -1 && idx < videos.length - 1) {
            const nextV = videos[idx + 1];
            nextV.scrollIntoView({ behavior: 'smooth', block: 'center' });
            done = true;
          }
        }
      }

      // Fallback B: Fire trusted ArrowDown from MAIN world (only if nothing worked)
      if (!done) {
        fireMainWorldArrowDown();
      }

      // Fallback C: Viewport scrollBy
      if (!done) {
        window.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
      }

      // Fallback D: Synthetic Wheel event (only as last resort)
      if (!done) {
        try {
          const wheelEv = new WheelEvent('wheel', {
            deltaY: 700,
            bubbles: true,
            cancelable: true,
            composed: true
          });
          window.dispatchEvent(wheelEv);
          document.dispatchEvent(wheelEv);
        } catch (e) {}
      }

      // Unlock after scroll animation settles
      setTimeout(() => {
        setProgress(0);
        scrollLock = false;
      }, 1500);

    }, Math.max(50, config.scrollDelay));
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
        timeupdateTriggered = true;
        log('EVENT: timeupdate near-end trigger');
        doScroll();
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

  function rafPoll() {
    requestAnimationFrame(rafPoll);
    if (!isActive()) return;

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

  const domObserver = new MutationObserver(() => scanVideos());

  function init() {
    log('Initializing Universal Auto-Scroll...');
    scanVideos();
    rafPoll();
    updateHud();

    if (document.body) {
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(scanVideos, 2000);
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
