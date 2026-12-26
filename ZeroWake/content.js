/**
 * ZeroWake v1.5 - Prevent system sleep while media is playing
 * Toggle is GLOBAL (chrome.storage.local), shared by all tabs.
 * 
 * Strategy:
 * 1. Detect audio/video playback on page (robust: handles SPA, element removal, mute)
 * 2. Play silent audio loop (keeps Windows audio session active = no timer sleep)
 * 3. Request Wake Lock (prevents screen sleep while tab visible)
 * 4. Release everything when ALL media stops
 * 5. Background alarm keepalive (survives tab throttle)
 * 
 * Fixes:
 * - Double-fire ended+pause (use per-element state tracking)
 * - AudioContext suspended (resume on user gesture)
 * - Orphaned media elements (periodic DOM validation)
 * - Tab background throttle (chrome.alarms keepalive via background.js)
 * - Wake Lock permission-policy guard (avoid console errors on restricted pages)
 */

(function () {
  'use strict';

  if (window.__ZeroWakeLoaded) return;
  window.__ZeroWakeLoaded = true;

  let storedLoaded = false;
  let enabled = true; // replaced by the stored global value on load
  let silentAudioCtx = null;
  let silentSource = null;
  let silentGain = null;
  let wakeLock = null;
  let gestureRegistered = false;

  // Per-element tracking (WeakMap: element → { playing: bool })
  const mediaState = new WeakMap();
  const trackedElements = new Set();

  const log = (...args) => console.log('%c[ZeroWake]', 'color:#22c55e;font-weight:bold', ...args);

  // ═══════════════════════════════════
  // Silent Audio Engine
  // ═══════════════════════════════════
  function startSilentAudio() {
    try {
      // If context exists but is closed, discard it
      if (silentAudioCtx && silentAudioCtx.state === 'closed') {
        silentAudioCtx = null;
        silentSource = null;
        silentGain = null;
      }

      // Already running, nothing to do
      if (silentAudioCtx && silentAudioCtx.state === 'running') return;

      if (!silentAudioCtx) {
        silentAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const buffer = silentAudioCtx.createBuffer(1, 44100, 44100);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = 0.0001 * Math.sin(i * 0.01);
        }
        silentSource = silentAudioCtx.createBufferSource();
        silentSource.buffer = buffer;
        silentSource.loop = true;
        silentGain = silentAudioCtx.createGain();
        silentGain.gain.value = 0.001;
        silentSource.connect(silentGain);
        silentGain.connect(silentAudioCtx.destination);
        silentSource.start();
      }

      // Resume if suspended (Chrome autoplay policy)
      if (silentAudioCtx.state === 'suspended') {
        silentAudioCtx.resume().then(() => {
          log('AudioContext resumed');
        }).catch(() => {});
      }

      log('Silent audio active (state:', silentAudioCtx.state, ')');
    } catch (e) {
      log('Silent audio failed:', e);
    }
  }

  function stopSilentAudio() {
    if (!silentAudioCtx) return;
    try {
      if (silentSource) { try { silentSource.stop(); } catch(e) {} silentSource.disconnect(); }
      if (silentGain) silentGain.disconnect();
      if (silentAudioCtx.state !== 'closed') silentAudioCtx.close();
    } catch (e) {}
    silentAudioCtx = null;
    silentSource = null;
    silentGain = null;
    log('Silent audio stopped');
  }

  // Resume AudioContext on ANY user gesture (fixes autoplay policy)
  function registerGestureResume() {
    if (gestureRegistered) return;
    gestureRegistered = true;
    const resume = () => {
      if (silentAudioCtx && silentAudioCtx.state === 'suspended') {
        silentAudioCtx.resume();
        log('AudioContext resumed via gesture');
      }
    };
    document.addEventListener('click', resume, { capture: true, passive: true });
    document.addEventListener('keydown', resume, { capture: true, passive: true });
    document.addEventListener('touchstart', resume, { capture: true, passive: true });
  }

  // ═══════════════════════════════════
  // Wake Lock (feature-policy-gated)
  // ═══════════════════════════════════
  // Many sites forbid screen-wake-lock via Permissions-Policy; calling
  // request() there prints a console error. Gate on feature policy so we
  // never request (and never error) on such pages.
  function screenWakeLockAllowed() {
    try {
      if (typeof document.featurePolicy !== 'undefined' && document.featurePolicy.allowsFeature) {
        return document.featurePolicy.allowsFeature('screen-wake-lock');
      }
      if (typeof document.permissionsPolicy !== 'undefined' && document.permissionsPolicy.allowsFeature) {
        return document.permissionsPolicy.allowsFeature('screen-wake-lock');
      }
    } catch (e) {}
    return true;
  }

  async function requestWakeLock() {
    if (wakeLock) return;
    if (!screenWakeLockAllowed()) return;
    try {
      if ('wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
          wakeLock = null;
        });
      }
    } catch (e) {}
  }

  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }

  // Re-acquire wake lock when tab becomes visible
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getActiveCount() > 0 && enabled) {
      requestWakeLock();
      // Also resume audio context
      if (silentAudioCtx && silentAudioCtx.state === 'suspended') {
        silentAudioCtx.resume();
      }
    }
  });

  // ═══════════════════════════════════
  // Activation / Deactivation
  // ═══════════════════════════════════
  function getActiveCount() {
    let count = 0;
    for (const el of trackedElements) {
      const state = mediaState.get(el);
      if (state && state.playing) count++;
    }
    return count;
  }

  function activate() {
    if (!enabled || !storedLoaded) return;
    startSilentAudio();
    registerGestureResume();
    requestWakeLock();
    log('ACTIVE — preventing sleep');
    notifyBackground(true);
  }

  function deactivate() {
    stopSilentAudio();
    releaseWakeLock();
    log('INACTIVE — sleep allowed');
    notifyBackground(false);
  }

  function notifyBackground(active) {
    try {
      chrome.runtime.sendMessage({ type: 'STATE', active, url: location.hostname });
    } catch (e) {}
  }

  // ═══════════════════════════════════
  // Media Detection (per-element state, no double-fire)
  // ═══════════════════════════════════
  function updateState(el, isPlaying) {
    let state = mediaState.get(el);
    if (!state) {
      state = { playing: false };
      mediaState.set(el, state);
    }

    // Only act on actual state CHANGE (prevents double-fire)
    if (state.playing === isPlaying) return;
    state.playing = isPlaying;

    if (isPlaying) {
      if (getActiveCount() === 1) activate(); // first media started
    } else {
      if (getActiveCount() === 0) deactivate(); // last media stopped
    }
  }

  function isEffectivelyPlaying(el) {
    // Single source of truth, used by events AND periodic validation.
    // Muted / zero-volume media must not keep the system awake, and must
    // not flip-flop back on at the next validation tick.
    return !el.paused && !el.ended && el.readyState >= 2 && !el.muted && el.volume > 0;
  }

  function attachMediaListeners(el) {
    if (trackedElements.has(el)) return;
    trackedElements.add(el);
    mediaState.set(el, { playing: false });

    el.addEventListener('play', () => {
      if (isEffectivelyPlaying(el)) updateState(el, true);
    });

    el.addEventListener('pause', () => {
      updateState(el, false);
    });

    el.addEventListener('ended', () => {
      updateState(el, false);
    });

    el.addEventListener('volumechange', () => {
      updateState(el, isEffectivelyPlaying(el));
    });

    // `playing` fires when buffering finishes and playback truly starts;
    // without it, readyState<2 at `play` time would stick as "paused".
    el.addEventListener('playing', () => {
      updateState(el, isEffectivelyPlaying(el));
    });

    // If already playing when attached
    if (isEffectivelyPlaying(el)) {
      updateState(el, true);
    }
  }

  // ═══════════════════════════════════
  // Scan, Observe & Validate
  // ═══════════════════════════════════
  function scanMedia() {
    document.querySelectorAll('video, audio').forEach(attachMediaListeners);
  }

  // Periodic validation: remove orphaned elements, re-check state
  function validateMedia() {
    for (const el of trackedElements) {
      // Element removed from DOM?
      if (!el.isConnected) {
        const state = mediaState.get(el);
        if (state && state.playing) {
          state.playing = false;
          if (getActiveCount() === 0) deactivate();
        }
        trackedElements.delete(el);
        mediaState.delete(el);
        continue;
      }
      // State drift check (browser quirk: paused but no event fired)
      const state = mediaState.get(el);
      if (state) {
        const actuallyPlaying = isEffectivelyPlaying(el);
        if (state.playing !== actuallyPlaying) {
          updateState(el, actuallyPlaying);
        }
      }
    }
  }

  const observer = new MutationObserver(() => scanMedia());

  function loadStoredEnabled() {
    try {
      chrome.storage.local.get({ enabled: true }, (items) => {
        enabled = !!(items && items.enabled);
        storedLoaded = true;
        if (enabled && getActiveCount() > 0) activate();
        log('stored enabled =', enabled);
      });
    } catch (e) {
      storedLoaded = true; // storage unavailable: fall back to default ON
    }
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.enabled) return;
        enabled = changes.enabled.newValue !== false;
        storedLoaded = true;
        if (!enabled) deactivate();
        else if (getActiveCount() > 0) activate();
        log('enabled changed via storage =', enabled);
      });
    } catch (e) {}
  }

  function init() {
    loadStoredEnabled();
    scanMedia();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    // Periodic scan for new elements (SPA)
    setInterval(scanMedia, 3000);
    // Periodic validation for orphaned/drifted elements
    setInterval(validateMedia, 5000);
    log('Initialized on', location.hostname);
  }

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }

  // ═══════════════════════════════════
  // Background Keepalive Response
  // (background.js pings via alarm to survive tab throttle)
  // ═══════════════════════════════════
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'GET_STATE') {
      const mediaCount = getActiveCount();
      sendResponse({
        enabled,
        // `active` = actually keeping the system awake right now.
        active: enabled && storedLoaded && mediaCount > 0,
        playing: mediaCount > 0,
        mediaCount,
        audioCtxState: silentAudioCtx ? silentAudioCtx.state : 'none'
      });
    } else if (msg.type === 'TOGGLE') {
      // Popup normally writes chrome.storage directly (global); this handler
      // stays consistent and answers with the FULL state.
      enabled = !!msg.enabled;
      storedLoaded = true;
      try { chrome.storage.local.set({ enabled }); } catch (e) {}
      if (!enabled) deactivate();
      else if (getActiveCount() > 0) activate();
      log('enabled =', enabled);
      const mediaCount = getActiveCount();
      sendResponse({
        enabled,
        active: enabled && mediaCount > 0,
        playing: mediaCount > 0,
        mediaCount,
        audioCtxState: silentAudioCtx ? silentAudioCtx.state : 'none'
      });
    } else if (msg.type === 'KEEPALIVE') {
      // Background alarm ping: re-assert silent audio if media still playing.
      // Report honestly: `kept` only when the AudioContext truly runs
      // (it stays 'suspended' until a user gesture in this tab).
      const playing = getActiveCount() > 0;
      if (enabled && storedLoaded && playing) {
        startSilentAudio(); // no-op if already running, resumes if suspended
      }
      sendResponse({
        kept: !!silentAudioCtx && silentAudioCtx.state === 'running',
        playing,
        enabled,
        audioCtxState: silentAudioCtx ? silentAudioCtx.state : 'none'
      });
    }
    return true;
  });

})();
