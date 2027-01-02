/**
 * YouTube-style playback speed utilities & reusable floating popover (0.25x – 2.00x).
 * Pure math helpers have zero DOM side effects so Node tests can import them directly.
 */

export const PLAYBACK_SPEED_MIN = 0.25;
export const PLAYBACK_SPEED_MAX = 2;
export const PLAYBACK_SPEED_STEP = 0.05;
export const YOUTUBE_SPEED_PRESETS = Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);

export function clampPlaybackSpeed(val) {
  if (val === null || val === undefined) return 1;
  if (typeof val === 'string' && !val.trim()) return 1;
  const n = Number(val);
  if (!Number.isFinite(n)) return 1;
  const clamped = Math.min(PLAYBACK_SPEED_MAX, Math.max(PLAYBACK_SPEED_MIN, n));
  const snapped = Math.round(clamped * 20) / 20;
  return Number(snapped.toFixed(2));
}

export function stepPlaybackSpeed(current, delta) {
  return clampPlaybackSpeed(clampPlaybackSpeed(current) + Number(delta || 0));
}

export function formatPlaybackSpeed(val) {
  const n = clampPlaybackSpeed(val);
  return `${Number(n.toFixed(2))}x`;
}

export function applyMediaPlaybackSpeed(mediaEl, rate) {
  if (!mediaEl) return 1;
  const clean = clampPlaybackSpeed(rate);
  if ('preservesPitch' in mediaEl) mediaEl.preservesPitch = true;
  if ('webkitPreservesPitch' in mediaEl) mediaEl.webkitPreservesPitch = true;
  if ('mozPreservesPitch' in mediaEl) mediaEl.mozPreservesPitch = true;
  try {
    mediaEl.defaultPlaybackRate = clean;
  } catch {}
  try {
    mediaEl.playbackRate = clean;
  } catch {}
  return clean;
}

// ---- Browser Singleton YouTube-style Popover ----
let popoverEl = null;
let activeSession = null;
let globalListenersBound = false;

function getLabels() {
  const isEn = typeof window !== 'undefined' && window.__POB__?.locale === 'en';
  return isEn
    ? {
        title: 'Playback speed',
        normal: 'Normal',
        reset: 'Reset',
        sliderAria: 'Custom playback speed',
        decAria: 'Decrease speed by 0.05x',
        incAria: 'Increase speed by 0.05x',
        presetsAria: 'Speed presets',
      }
    : {
        title: '播放速度',
        normal: '正常',
        reset: '重設',
        sliderAria: '自訂播放速度',
        decAria: '降低 0.05 倍速',
        incAria: '提高 0.05 倍速',
        presetsAria: '常用倍速選項',
      };
}

function positionPopover() {
  if (!popoverEl || popoverEl.hidden || !activeSession?.anchorEl) return;
  const anchor = activeSession.anchorEl;
  if (!anchor.isConnected) {
    closePlaybackSpeedPopover();
    return;
  }
  const rect = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  if (rect.width === 0 && rect.height === 0) {
    closePlaybackSpeedPopover();
    return;
  }
  if (
    activeSession.repositionOnScroll &&
    (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw)
  ) {
    closePlaybackSpeedPopover();
    return;
  }

  const margin = 12;
  const maxW = Math.max(220, Math.min(288, vw - margin * 2));
  popoverEl.style.width = `${maxW}px`;

  const popRect = popoverEl.getBoundingClientRect();
  const popW = popRect.width || maxW;
  const popH = popRect.height || 210;

  let left = rect.right - popW;
  if (left < margin) left = margin;
  if (left + popW > vw - margin) left = Math.max(margin, vw - popW - margin);

  const spaceAbove = rect.top - margin;
  const spaceBelow = vh - rect.bottom - margin;
  const preferTop = activeSession.preferPlacement !== 'bottom';
  let top;
  if (preferTop && spaceAbove >= popH) {
    top = rect.top - popH - 8;
  } else if (!preferTop && spaceBelow >= popH) {
    top = rect.bottom + 8;
  } else if (spaceAbove >= spaceBelow) {
    top = rect.top - popH - 8;
  } else {
    top = rect.bottom + 8;
  }
  const maxTop = Math.max(8, vh - popH - 8);
  top = Math.min(maxTop, Math.max(8, top));

  popoverEl.style.left = `${Math.round(left)}px`;
  popoverEl.style.top = `${Math.round(top)}px`;
}

function syncPopoverState(rate) {
  if (!popoverEl) return;
  const clean = clampPlaybackSpeed(rate);
  const formatted = formatPlaybackSpeed(clean);
  const valEl = popoverEl.querySelector('[data-speed-value]');
  const resetBtn = popoverEl.querySelector('[data-speed-reset]');
  const slider = popoverEl.querySelector('[data-speed-slider]');
  const decBtn = popoverEl.querySelector('[data-speed-dec]');
  const incBtn = popoverEl.querySelector('[data-speed-inc]');

  const activeEl = document.activeElement;
  const willHideReset = clean === 1;
  const willDisableDec = clean <= PLAYBACK_SPEED_MIN;
  const willDisableInc = clean >= PLAYBACK_SPEED_MAX;

  if (valEl) valEl.textContent = formatted;
  if (resetBtn) resetBtn.hidden = willHideReset;
  if (slider) {
    slider.value = String(clean);
    slider.setAttribute('aria-valuetext', formatted);
  }
  if (decBtn) decBtn.disabled = willDisableDec;
  if (incBtn) incBtn.disabled = willDisableInc;

  // Preserve keyboard focus inside the popover if the currently focused control becomes hidden or disabled
  if (
    slider &&
    ((willHideReset && activeEl === resetBtn) ||
      (willDisableDec && activeEl === decBtn) ||
      (willDisableInc && activeEl === incBtn))
  ) {
    slider.focus({ preventScroll: true });
  }

  popoverEl.querySelectorAll('[data-speed-preset]').forEach((btn) => {
    const presetVal = Number(btn.getAttribute('data-speed-preset'));
    const isMatch = Math.abs(presetVal - clean) < 0.001;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
  });
}

function applySpeedFromPopover(nextVal, { live = false } = {}) {
  if (!activeSession) return;
  const clean = clampPlaybackSpeed(nextVal);
  activeSession.currentSpeed = clean;
  syncPopoverState(clean);
  if (typeof activeSession.onChange === 'function') {
    activeSession.onChange(clean, { live });
  }
}

function ensurePopoverDom() {
  if (popoverEl) return popoverEl;
  const L = getLabels();
  const el = document.createElement('div');
  el.id = 'audioSpeedPopover';
  el.className = 'speed-popover';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', L.title);
  el.hidden = true;

  const head = document.createElement('div');
  head.className = 'speed-popover-head';
  const titleSpan = document.createElement('span');
  titleSpan.className = 'speed-popover-title';
  titleSpan.textContent = L.title;

  const readoutWrap = document.createElement('div');
  readoutWrap.className = 'speed-popover-readout-wrap';
  const valSpan = document.createElement('span');
  valSpan.className = 'speed-popover-value';
  valSpan.setAttribute('data-speed-value', '');
  valSpan.textContent = '1x';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'speed-popover-reset';
  resetBtn.setAttribute('data-speed-reset', '');
  resetBtn.textContent = L.reset;
  resetBtn.hidden = true;
  readoutWrap.append(valSpan, resetBtn);
  head.append(titleSpan, readoutWrap);

  const sliderRow = document.createElement('div');
  sliderRow.className = 'speed-slider-row';
  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'speed-step-btn';
  decBtn.setAttribute('data-speed-dec', '');
  decBtn.setAttribute('aria-label', L.decAria);
  decBtn.textContent = '−';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'speed-range';
  slider.setAttribute('data-speed-slider', '');
  slider.min = String(PLAYBACK_SPEED_MIN);
  slider.max = String(PLAYBACK_SPEED_MAX);
  slider.step = String(PLAYBACK_SPEED_STEP);
  slider.value = '1';
  slider.setAttribute('aria-label', L.sliderAria);
  slider.setAttribute('aria-valuetext', '1x');

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'speed-step-btn';
  incBtn.setAttribute('data-speed-inc', '');
  incBtn.setAttribute('aria-label', L.incAria);
  incBtn.textContent = '+';
  sliderRow.append(decBtn, slider, incBtn);

  const scaleRow = document.createElement('div');
  scaleRow.className = 'speed-scale-labels';
  scaleRow.setAttribute('aria-hidden', 'true');
  for (const [mark, cls] of [
    ['0.25x', 'is-min'],
    ['1x', 'is-normal'],
    ['2x', 'is-max'],
  ]) {
    const sp = document.createElement('span');
    sp.className = cls;
    sp.textContent = mark;
    scaleRow.appendChild(sp);
  }

  const grid = document.createElement('div');
  grid.className = 'speed-presets-grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', L.presetsAria);
  for (const preset of YOUTUBE_SPEED_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'speed-preset-btn';
    btn.setAttribute('data-speed-preset', String(preset));
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = preset === 1 ? L.normal : formatPlaybackSpeed(preset);
    if (preset === 1) btn.title = `1x (${L.normal})`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applySpeedFromPopover(preset, { live: false });
    });
    grid.appendChild(btn);
  }

  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    applySpeedFromPopover(1, { live: false });
  });
  decBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!activeSession) return;
    applySpeedFromPopover(stepPlaybackSpeed(activeSession.currentSpeed, -PLAYBACK_SPEED_STEP), { live: false });
  });
  incBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!activeSession) return;
    applySpeedFromPopover(stepPlaybackSpeed(activeSession.currentSpeed, PLAYBACK_SPEED_STEP), { live: false });
  });
  slider.addEventListener('input', (e) => {
    e.stopPropagation();
    applySpeedFromPopover(slider.value, { live: true });
  });
  slider.addEventListener('change', (e) => {
    e.stopPropagation();
    applySpeedFromPopover(slider.value, { live: false });
  });
  el.addEventListener('click', (e) => e.stopPropagation());

  el.append(head, sliderRow, scaleRow, grid);
  document.body.appendChild(el);
  popoverEl = el;

  if (!globalListenersBound) {
    globalListenersBound = true;
    // Capture phase ensures triggers that call stopPropagation() (e.g. theme picker, editor audio edit) still close us
    document.addEventListener(
      'click',
      (e) => {
        if (!popoverEl || popoverEl.hidden) return;
        if (popoverEl.contains(e.target)) return;
        if (activeSession?.anchorEl && activeSession.anchorEl.contains(e.target)) return;
        closePlaybackSpeedPopover();
      },
      true
    );
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popoverEl && !popoverEl.hidden) {
        closePlaybackSpeedPopover({ restoreFocus: true });
      }
    });
    window.addEventListener('resize', () => {
      if (popoverEl && !popoverEl.hidden) positionPopover();
    });
    window.addEventListener(
      'scroll',
      () => {
        if (!popoverEl || popoverEl.hidden || !activeSession) return;
        if (activeSession.repositionOnScroll) positionPopover();
      },
      { passive: true, capture: true }
    );
  }
  return popoverEl;
}

export function closePlaybackSpeedPopover({ restoreFocus = false } = {}) {
  if (!popoverEl || popoverEl.hidden) return;
  const prevAnchor = activeSession?.anchorEl || null;
  popoverEl.hidden = true;
  if (prevAnchor) prevAnchor.setAttribute('aria-expanded', 'false');
  activeSession = null;
  if (restoreFocus && prevAnchor?.isConnected) {
    prevAnchor.focus({ preventScroll: true });
  }
}

export function openPlaybackSpeedPopover({
  anchorEl,
  currentSpeed = 1,
  onChange,
  preferPlacement = 'top',
  repositionOnScroll = false,
}) {
  if (!anchorEl) return;
  // Toggle closed if clicking the currently active trigger
  if (activeSession?.anchorEl === anchorEl && popoverEl && !popoverEl.hidden) {
    closePlaybackSpeedPopover();
    return;
  }
  if (activeSession?.anchorEl && activeSession.anchorEl !== anchorEl) {
    activeSession.anchorEl.setAttribute('aria-expanded', 'false');
  }
  const el = ensurePopoverDom();
  activeSession = {
    anchorEl,
    currentSpeed: clampPlaybackSpeed(currentSpeed),
    onChange,
    preferPlacement,
    repositionOnScroll,
  };
  syncPopoverState(activeSession.currentSpeed);
  el.hidden = false;
  anchorEl.setAttribute('aria-controls', 'audioSpeedPopover');
  anchorEl.setAttribute('aria-expanded', 'true');
  positionPopover();
  el.querySelector('[data-speed-slider]')?.focus({ preventScroll: true });
}
