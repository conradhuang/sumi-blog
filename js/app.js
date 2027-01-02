import {
  formatPlaybackSpeed,
  applyMediaPlaybackSpeed,
  openPlaybackSpeedPopover,
} from './playback-speed.js';

const BOOT = window.__POB__ || {};

const activeScrollLocks = new Set();
export function setScrollLock(key, locked) {
  if (locked) activeScrollLocks.add(key);
  else activeScrollLocks.delete(key);
  const hasLock = activeScrollLocks.size > 0;
  document.documentElement.classList.toggle('is-scroll-locked', hasLock);
  document.body.classList.toggle('is-scroll-locked', hasLock);
}

export function showToast(msg) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast-msg';
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
window.pobToast = showToast;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

// 1. Dark/Light theme toggle & 6-Style Reading Theme Picker
document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('pob:theme', next);
    } catch {}
  });
});

const styleWrap = document.querySelector('[data-style-wrap]');
const styleToggleBtn = styleWrap?.querySelector('[data-style-toggle]');
const stylePopover = styleWrap?.querySelector('.style-picker-popover');
const syncStyleButtons = () => {
  const curStyle = document.documentElement.getAttribute('data-style') || BOOT.defaultStyle || 'kyoto-codex';
  document.querySelectorAll('[data-set-style]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-set-style') === curStyle);
  });
};
const closeStylePopover = () => {
  if (!stylePopover || stylePopover.hidden) return;
  stylePopover.hidden = true;
  styleToggleBtn?.setAttribute('aria-expanded', 'false');
};
syncStyleButtons();
if (styleWrap && styleToggleBtn && stylePopover) {
  styleToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = stylePopover.hidden;
    stylePopover.hidden = !open;
    styleToggleBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => {
    if (!styleWrap.contains(e.target)) closeStylePopover();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeStylePopover();
  });
}
document.querySelectorAll('[data-set-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const styleId = btn.getAttribute('data-set-style');
    const preferredMode = btn.getAttribute('data-default-mode') === 'dark' ? 'dark' : 'light';
    if (!styleId) return;
    document.documentElement.setAttribute('data-style', styleId);
    document.documentElement.setAttribute('data-theme', preferredMode);
    let savedReaderFont = '';
    try {
      localStorage.setItem('pob:style', styleId);
      localStorage.setItem('pob:theme', preferredMode);
      savedReaderFont = localStorage.getItem('pob:reader-font') || '';
    } catch {}
    if (!savedReaderFont) {
      document.documentElement.setAttribute(
        'data-reader-font',
        styleId === 'kyoto-codex' || styleId === 'literary-folio' ? 'serif' : 'sans'
      );
    }
    syncStyleButtons();
    closeStylePopover();
  });
});

// 2. Mobile Navigation Drawer + Account dropdown, logout, rescan
const mobileNavDrawer = document.getElementById('mobileNavDrawer');
const mobileNavBackdrop = document.getElementById('mobileNavBackdrop');
const mobileNavToggle = document.getElementById('mobileNavToggle');

const closeMobileNav = ({ restoreFocus = false } = {}) => {
  if (!mobileNavDrawer || mobileNavDrawer.hidden) return;
  mobileNavDrawer.hidden = true;
  mobileNavDrawer.setAttribute('aria-hidden', 'true');
  if (mobileNavBackdrop) {
    mobileNavBackdrop.hidden = true;
    mobileNavBackdrop.setAttribute('aria-hidden', 'true');
  }
  mobileNavToggle?.setAttribute('aria-expanded', 'false');
  setScrollLock('mobile-nav', false);
  if (restoreFocus) mobileNavToggle?.focus({ preventScroll: true });
};

const openMobileNav = () => {
  if (!mobileNavDrawer) return;
  mobileNavDrawer.hidden = false;
  mobileNavDrawer.setAttribute('aria-hidden', 'false');
  if (mobileNavBackdrop) {
    mobileNavBackdrop.hidden = false;
    mobileNavBackdrop.setAttribute('aria-hidden', 'false');
  }
  mobileNavToggle?.setAttribute('aria-expanded', 'true');
  setScrollLock('mobile-nav', true);
  mobileNavDrawer.querySelector('.mobile-nav-close')?.focus({ preventScroll: true });
};

if (mobileNavDrawer) {
  document.querySelectorAll('[data-mobile-nav-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mobileNavDrawer.hidden) openMobileNav();
      else closeMobileNav({ restoreFocus: true });
    });
  });
  document.querySelectorAll('[data-mobile-nav-close]').forEach((el) => {
    el.addEventListener('click', () => {
      closeMobileNav({ restoreFocus: el !== mobileNavBackdrop });
    });
  });
  mobileNavDrawer.querySelectorAll('.mobile-nav-link, .mobile-nav-brand').forEach((link) => {
    link.addEventListener('click', () => closeMobileNav());
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !mobileNavDrawer.hidden) {
      closeMobileNav({ restoreFocus: true });
    }
  });
  const desktopNavMq = window.matchMedia('(min-width: 1024px)');
  const onDesktopNavChange = (ev) => {
    if (ev.matches) closeMobileNav();
  };
  if (desktopNavMq.addEventListener) desktopNavMq.addEventListener('change', onDesktopNavChange);
}

const accountMenu = document.querySelector('[data-account-menu]');
if (accountMenu) {
  const trigger = accountMenu.querySelector('[data-account-trigger]');
  const dropdown = accountMenu.querySelector('.account-dropdown');
  const closeAccountDropdown = () => {
    if (dropdown && !dropdown.hidden) {
      dropdown.hidden = true;
      trigger?.setAttribute('aria-expanded', 'false');
    }
  };
  trigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dropdown.hidden;
    dropdown.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', closeAccountDropdown);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAccountDropdown();
  });
}

document.querySelectorAll('[data-logout-btn]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = `${BOOT.prefix || ''}/login`;
  });
});

document.querySelectorAll('[data-rescan-library]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    showToast('正在重新掃描書庫…');
    const res = await fetch('/api/admin/rescan', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(`已掃描 ${data.count ?? 0} 篇文件`);
      setTimeout(() => window.location.reload(), 600);
    } else {
      showToast(data.error || '掃描失敗');
    }
  });
});

let floatingPublishHideTimer = null;

function renderFloatingPublishCard({ phase = 'starting', percent = 0, message = '', openUrl = '' }) {
  clearTimeout(floatingPublishHideTimer);
  let card = document.getElementById('publishProgressFloat');
  if (!card) {
    card = document.createElement('aside');
    card.id = 'publishProgressFloat';
    card.className = 'publish-progress-card';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML = `
      <div class="publish-progress-card-head">
        <strong class="publish-progress-card-title">🚀 GitHub Pages 同步進度</strong>
        <button type="button" class="publish-progress-close" aria-label="關閉">✕</button>
      </div>
      <div class="publish-progress-head">
        <span class="publish-progress-msg"></span>
        <span class="publish-progress-pct">0%</span>
      </div>
      <div class="publish-progress-track"><span class="publish-progress-fill" style="width:0%"></span></div>
      <div class="publish-progress-foot" hidden></div>
    `;
    card.querySelector('.publish-progress-close')?.addEventListener('click', () => card.remove());
    document.body.appendChild(card);
  }
  const safePct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  card.dataset.phase = phase;
  const msgEl = card.querySelector('.publish-progress-msg');
  const pctEl = card.querySelector('.publish-progress-pct');
  const fillEl = card.querySelector('.publish-progress-fill');
  const footEl = card.querySelector('.publish-progress-foot');
  if (msgEl) msgEl.textContent = message || '同步中…';
  if (pctEl) pctEl.textContent = `${safePct}%`;
  if (fillEl) fillEl.style.width = `${safePct}%`;
  if (footEl) {
    footEl.innerHTML = '';
    if ((phase === 'done' || phase === 'noop') && openUrl && /^https?:\/\//i.test(openUrl)) {
      const a = document.createElement('a');
      a.href = openUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'publish-progress-link';
      a.textContent = `開啟公開站 (${openUrl.replace(/^https?:\/\//i, '')}) ↗`;
      footEl.appendChild(a);
      footEl.hidden = false;
    } else {
      footEl.hidden = true;
    }
  }
  if (phase === 'done' || phase === 'noop') {
    floatingPublishHideTimer = setTimeout(() => card.remove(), 9000);
  }
}

export async function runPublishWithProgress({ onProgress, useFloatingWidget = false, openUrl = '' } = {}) {
  const emit = (state) => {
    if (typeof onProgress === 'function') onProgress(state);
    if (useFloatingWidget) {
      renderFloatingPublishCard({
        ...state,
        openUrl: openUrl || state.siteUrl || '',
      });
    }
  };

  emit({ phase: 'starting', percent: 5, message: '正在連線並啟動 GitHub Pages 增量同步…' });

  let polling = true;
  let pollInFlight = false;
  let pollAbort = null;
  const stopPolling = () => {
    polling = false;
    clearInterval(pollTimer);
    try {
      pollAbort?.abort();
    } catch {}
    pollAbort = null;
  };
  const pollOnce = async () => {
    if (!polling || pollInFlight) return;
    pollInFlight = true;
    pollAbort = new AbortController();
    try {
      const r = await fetch('/api/publish/progress', { cache: 'no-store', signal: pollAbort.signal });
      if (!r.ok || !polling) return;
      const payload = await r.json().catch(() => null);
      if (!polling) return;
      const p = payload?.progress;
      if (p && p.running) {
        emit({
          phase: p.phase || 'uploading',
          percent: Math.max(8, Number(p.percent) || 10),
          message: p.message || '正在同步到 GitHub Pages…',
          siteUrl: p.siteUrl || '',
          uploadedCount: p.uploadedCount || 0,
          uploadTotal: p.uploadTotal || 0,
        });
      }
    } catch {} finally {
      pollInFlight = false;
    }
  };
  const pollTimer = setInterval(pollOnce, 300);

  try {
    const res = await fetch('/api/publish/github-pages', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    stopPolling();
    if (res.ok && data.ok) {
      const phase = data.status === 'noop' ? 'noop' : 'done';
      const suffix = phase === 'done' ? '（GitHub Pages 約 15–30 秒生效）' : '';
      const message = `${data.summary || '公開 Blog 已同步到 GitHub Pages'}${suffix}`;
      emit({
        phase,
        percent: 100,
        message,
        siteUrl: data.siteUrl || '',
      });
      return { ok: true, data, message, phase };
    }
    const errMsg = data.error || '發布 GitHub Pages 失敗';
    emit({ phase: 'error', percent: 100, message: errMsg });
    return { ok: false, data, error: errMsg };
  } catch {
    stopPolling();
    const errMsg = '網路異常，無法連線至發布服務';
    emit({ phase: 'error', percent: 100, message: errMsg });
    return { ok: false, data: {}, error: errMsg };
  }
}

document.querySelectorAll('[data-publish-pages]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const out = await runPublishWithProgress({ useFloatingWidget: true });
      if (!out.ok && out.data?.code === 'NOT_CONFIGURED') {
        showToast('請先在設定頁填入 GitHub Pages 公開倉庫與 Token');
        setTimeout(() => {
          window.location.href = `${BOOT.prefix || ''}/settings#publish`;
        }, 900);
      }
    } finally {
      btn.disabled = false;
    }
  });
});

// 3. Generic one-click copy chips
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-copy-text]');
  if (!btn) return;
  const ok = await copyText(btn.getAttribute('data-copy-text') || '');
  if (ok) {
    const prev = btn.textContent;
    btn.textContent = BOOT.i18n?.copied || '已複製';
    setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  }
});

// 4. Home timeline expand
const expandBtn = document.querySelector('[data-expand-timeline]');
if (expandBtn) {
  expandBtn.addEventListener('click', () => {
    document.querySelectorAll('[data-timeline-extra]').forEach((el) => {
      el.hidden = false;
    });
    expandBtn.remove();
  });
}

// 5. Picks filter tabs
const picksTabs = document.querySelector('[data-picks-tabs]');
if (picksTabs) {
  const buttons = picksTabs.querySelectorAll('[data-picks-tab]');
  const panels = document.querySelectorAll('[data-picks-panel]');
  const activate = (tab) => {
    buttons.forEach((b) => {
      const active = b.getAttribute('data-picks-tab') === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    panels.forEach((p) => {
      p.hidden = tab !== 'all' && p.getAttribute('data-picks-panel') !== tab;
    });
  };
  buttons.forEach((b) => b.addEventListener('click', () => activate(b.getAttribute('data-picks-tab'))));
  const initTab = picksTabs.getAttribute('data-initial-tab') || 'all';
  activate(initTab);
}

// 6. Interactive 4-step Agent Relay widgets
export function hydrateRelayWidgets(root = document) {
  root.querySelectorAll('.task-relay[data-relay-steps]').forEach((widget) => {
    if (widget.dataset.relayBound === '1') return;
    widget.dataset.relayBound = '1';
    let steps = [];
    try {
      steps = JSON.parse(widget.getAttribute('data-relay-steps') || '[]');
    } catch {
      return;
    }
    if (!steps.length) return;
    let active = 0;
    let timer = null;
    const pills = widget.querySelectorAll('[data-relay-step]');
    const badge = widget.querySelector('.relay-stage-badge');
    const heading = widget.querySelector('.relay-stage-heading');
    const note = widget.querySelector('.relay-stage-note');
    const toggleBtn = widget.querySelector('[data-relay-toggle]');

    const renderStep = (idx) => {
      active = (idx + steps.length) % steps.length;
      const st = steps[active];
      pills.forEach((p, i) => p.classList.toggle('is-active', i === active));
      if (badge) badge.textContent = `${st.num} · ${st.source}`;
      if (heading) heading.textContent = st.title;
      if (note) note.textContent = st.note;
    };
    const stopPlay = () => {
      clearInterval(timer);
      timer = null;
      if (toggleBtn) toggleBtn.textContent = '播放';
    };
    pills.forEach((p) =>
      p.addEventListener('click', () => {
        stopPlay();
        renderStep(Number(p.getAttribute('data-relay-step')));
      })
    );
    widget.querySelector('[data-relay-prev]')?.addEventListener('click', () => {
      stopPlay();
      renderStep(active - 1);
    });
    widget.querySelector('[data-relay-next]')?.addEventListener('click', () => {
      stopPlay();
      renderStep(active + 1);
    });
    toggleBtn?.addEventListener('click', () => {
      if (timer) {
        stopPlay();
      } else {
        toggleBtn.textContent = '暫停';
        timer = setInterval(() => renderStep(active + 1), 2600);
      }
    });
  });
}
hydrateRelayWidgets(document);

// 7. ⌘K Search Dialog (Keyword + AI Semantic Hybrid)
const searchModal = document.getElementById('searchModal');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
if (searchModal && searchInput && searchResults) {
  let activeIdx = 0;
  let items = [];
  let debounce = null;

  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const renderResults = (data) => {
    items = data.results || [];
    activeIdx = 0;
    const dict = BOOT.i18n?.search || {};
    const kinds = BOOT.i18n?.kindLabel || {};
    if (!items.length) {
      searchResults.innerHTML = `<div class="empty-state"><strong>${esc(dict.emptyTitle || '無結果')}</strong><p class="muted-line">${esc(dict.emptyHint || '')}</p></div>`;
      return;
    }
    const header = !data.query ? `<div class="search-group-label">${esc(dict.recommended || '推薦閱讀')}</div>` : '';
    searchResults.innerHTML =
      header +
      items
        .map((r, i) => {
          const matchBadge =
            r.matchType === 'semantic'
              ? `<span class="search-match-pill">✦ ${esc(dict.aiBadge || 'AI 語意')}</span>`
              : r.matchType === 'hybrid'
                ? `<span class="search-match-pill">✦ ${esc(dict.hybridBadge || '混合命中')}</span>`
                : '';
          return `<a class="search-item${i === 0 ? ' is-selected' : ''}" href="${esc(r.url)}" data-search-idx="${i}">
            <div class="search-item-head">
              <span class="issue-pill pill-${esc(r.kind)}">${esc(kinds[r.kind] || r.kind)}</span>
              <span class="search-item-title">${esc(r.title)}</span>
              ${matchBadge}
            </div>
            <div class="search-item-snippet">${esc(r.summary || '')}</div>
          </a>`;
        })
        .join('');
  };

  let staticIndexCache = null;
  const loadStaticSearchIndex = async () => {
    if (staticIndexCache) return staticIndexCache;
    const res = await fetch('/search-index.json');
    if (!res.ok) return { locales: { zh: [], en: [] } };
    staticIndexCache = await res.json();
    return staticIndexCache;
  };

  const runSearch = async (q) => {
    try {
      if (BOOT.staticMode) {
        const idxData = await loadStaticSearchIndex();
        const loc = BOOT.locale === 'en' ? 'en' : 'zh';
        const pool = (idxData?.locales && idxData.locales[loc]) || [];
        const cleanQ = String(q || '').trim().toLowerCase();
        if (!cleanQ) {
          renderResults({ query: '', results: pool.slice(0, 8) });
          return;
        }
        const terms = cleanQ.split(/\s+/).filter(Boolean);
        const scored = [];
        for (const doc of pool) {
          const titleL = String(doc.title || '').toLowerCase();
          const tagsL = (doc.tags || []).join(' ').toLowerCase();
          const headingsL = String(doc.headings || '').toLowerCase();
          const summaryL = String(doc.summary || '').toLowerCase();
          const excerptL = String(doc.excerpt || '').toLowerCase();
          const combined = `${titleL} ${tagsL} ${headingsL} ${summaryL} ${excerptL}`;
          if (!terms.every((t) => combined.includes(t))) continue;
          let score = 0;
          for (const t of terms) {
            if (titleL.includes(t)) score += 10;
            if (tagsL.includes(t)) score += 6;
            if (headingsL.includes(t)) score += 4;
            if (summaryL.includes(t)) score += 3;
            if (excerptL.includes(t)) score += 1;
          }
          scored.push({ doc, score });
        }
        scored.sort((a, b) => b.score - a.score || String(b.doc.date).localeCompare(String(a.doc.date)));
        renderResults({ query: q, results: scored.slice(0, 12).map((s) => s.doc) });
        return;
      }
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&locale=${encodeURIComponent(BOOT.locale || 'zh')}`);
      if (res.ok) renderResults(await res.json());
    } catch {}
  };

  const openSearch = () => {
    closeMobileNav();
    searchModal.hidden = false;
    searchModal.setAttribute('aria-hidden', 'false');
    setScrollLock('search-modal', true);
    searchInput.focus();
    searchInput.select();
    runSearch(searchInput.value.trim());
  };
  const closeSearch = () => {
    if (searchModal.hidden) return;
    searchModal.hidden = true;
    searchModal.setAttribute('aria-hidden', 'true');
    setScrollLock('search-modal', false);
  };

  document.querySelectorAll('[data-open-search]').forEach((b) => b.addEventListener('click', openSearch));
  document.querySelectorAll('[data-close-search]').forEach((b) => b.addEventListener('click', closeSearch));
  searchModal.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => runSearch(searchInput.value.trim()), 180);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
      return;
    }
    if (searchModal.hidden) return;
    if (e.key === 'Escape') {
      closeSearch();
    } else if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % items.length;
      searchResults.querySelectorAll('.search-item').forEach((el, i) => el.classList.toggle('is-selected', i === activeIdx));
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + items.length) % items.length;
      searchResults.querySelectorAll('.search-item').forEach((el, i) => el.classList.toggle('is-selected', i === activeIdx));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      window.location.href = items[activeIdx].url;
    }
  });
}

// 8. Auth forms (setup / login / forgot / reset)
document.querySelectorAll('form[data-auth-form]').forEach((form) => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('authErrorBox');
    const okBox = document.getElementById('authOkBox');
    if (errBox) errBox.hidden = true;
    if (okBox) okBox.hidden = true;

    const payload = Object.fromEntries(new FormData(form).entries());
    if (payload.confirmPassword !== undefined && payload.newPassword !== payload.confirmPassword) {
      if (errBox) {
        errBox.textContent = '兩次輸入的密碼不一致。';
        errBox.hidden = false;
      }
      return;
    }

    const res = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (errBox) {
        errBox.textContent = data.error || '操作失敗，請重試。';
        errBox.hidden = false;
      }
      return;
    }
    if (form.action.endsWith('/forgot-password')) {
      if (okBox) {
        okBox.textContent =
          data.delivered === 'log'
            ? '重設連結已產生！目前未設定寄信服務，請至伺服器日誌查看重設連結。'
            : '若該信箱存在，我們已寄出 15 分鐘內有效的重設連結，請檢查收件匣。';
        okBox.hidden = false;
      }
      return;
    }
    if (form.action.endsWith('/reset-password')) {
      if (okBox) {
        okBox.textContent = '密碼已重設成功，正在導向登入頁…';
        okBox.hidden = false;
      }
      setTimeout(() => {
        window.location.href = `${BOOT.prefix || ''}/login`;
      }, 900);
      return;
    }
    window.location.href = `${BOOT.prefix || ''}/`;
  });
});

// 8b. Unlisted share link passcode unlock form
document.querySelectorAll('form[data-share-unlock-form]').forEach((form) => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('shareGateError');
    if (errBox) errBox.hidden = true;
    const payload = Object.fromEntries(new FormData(form).entries());
    const res = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (errBox) {
        errBox.textContent = data.error || '解鎖失敗，請確認密碼後再試。';
        errBox.hidden = false;
      }
      return;
    }
    window.location.reload();
  });
});

// 9. Settings page forms
function bindJsonForm(formId, url, successMsg, transform) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let payload = Object.fromEntries(new FormData(form).entries());
    if (transform) {
      try {
        payload = transform(payload);
      } catch (err) {
        showToast(err.message);
        return;
      }
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(successMsg);
      if (formId === 'brandSettingsForm' || formId === 'tokenForm') {
        setTimeout(() => window.location.reload(), 600);
      }
    } else {
      showToast(data.error || '儲存失敗');
    }
  });
}

bindJsonForm('brandSettingsForm', '/api/settings', '品牌設定已儲存');
bindJsonForm('aiSettingsForm', '/api/settings', 'AI / 語音偏好已儲存');
bindJsonForm('tokenForm', '/api/settings', '私人存取 Token 已更新');
bindJsonForm('profileForm', '/api/auth/profile', '帳號資訊已更新');
bindJsonForm('passwordForm', '/api/auth/change-password', '密碼已更新');
bindJsonForm('picksForm', '/api/picks', '個人推薦清單已儲存', (p) => JSON.parse(p.picksJson));

document.getElementById('publicAccessForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const checked = Boolean(document.getElementById('publicPicksCheckbox')?.checked);
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publicPicks: checked }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    showToast('公開權限偏好已儲存');
  } else {
    showToast(data.error || '儲存失敗');
  }
});

document.getElementById('genFeedTokenBtn')?.addEventListener('click', () => {
  const input = document.getElementById('feedTokenInput');
  if (!input) return;
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  input.value = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
});

document.getElementById('rescanAndSyncBtn')?.addEventListener('click', async () => {
  showToast('正在重掃 Markdown 並同步語意向量…');
  const res = await fetch('/api/admin/rescan?syncEmbeddings=1', { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    showToast(`完成！索引 ${data.count} 篇，向量新增 ${data.embeddings?.synced ?? 0} 筆`);
    setTimeout(() => window.location.reload(), 800);
  } else {
    showToast(data.error || '同步失敗');
  }
});

// 10. Interactive Inline Audio Embed Cards (.audio-embed-card)
function fmtAudioCardTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--';
  const s = Math.floor(sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function hydrateAudioEmbedCards(root = document) {
  if (!root) return;
  const cards = root.matches?.('[data-audio-card]')
    ? [root]
    : Array.from(root.querySelectorAll('[data-audio-card]'));

  for (const card of cards) {
    if (card.dataset.audioWired === '1') continue;
    card.dataset.audioWired = '1';

    const audio = card.querySelector('audio.audio-embed-native');
    const playBtn = card.querySelector('[data-audio-toggle]');
    const seekEl = card.querySelector('[data-audio-seek]');
    const timeEl = card.querySelector('[data-audio-time]');
    const speedBtn = card.querySelector('[data-audio-speed]');
    if (!audio || !playBtn || !seekEl) continue;

    let cardSpeed = 1;
    applyMediaPlaybackSpeed(audio, cardSpeed);
    const syncSpeedLabel = () => {
      if (!speedBtn) return;
      speedBtn.textContent = `${formatPlaybackSpeed(cardSpeed)} ▾`;
      speedBtn.classList.toggle('is-active', cardSpeed !== 1);
      speedBtn.setAttribute('aria-haspopup', 'dialog');
      speedBtn.setAttribute('aria-controls', 'audioSpeedPopover');
      if (!speedBtn.hasAttribute('aria-expanded')) speedBtn.setAttribute('aria-expanded', 'false');
    };
    syncSpeedLabel();

    const syncUi = () => {
      const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : NaN;
      if (timeEl) {
        timeEl.textContent = `${fmtAudioCardTime(cur)} / ${fmtAudioCardTime(dur)}`;
      }
      if (Number.isFinite(dur) && dur > 0) {
        seekEl.value = String(Math.min(100, Math.max(0, (cur / dur) * 100)));
      }
      const playing = !audio.paused && !audio.ended;
      playBtn.textContent = playing ? '❚❚' : '▶';
      card.classList.toggle('is-playing', playing);
    };

    playBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (audio.paused || audio.ended) {
        // Pause all other inline audio cards on the page so recordings don't overlap
        document.querySelectorAll('audio.audio-embed-native').forEach((other) => {
          if (other !== audio && !other.paused) other.pause();
        });
        applyMediaPlaybackSpeed(audio, cardSpeed);
        try {
          await audio.play();
        } catch {
          showToast(BOOT.locale === 'en' ? 'Unable to play this audio file.' : '無法播放此音檔，請確認檔案格式或網路。');
        }
      } else {
        audio.pause();
      }
      syncUi();
    });

    seekEl.addEventListener('click', (e) => e.stopPropagation());
    seekEl.addEventListener('input', (e) => {
      e.stopPropagation();
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      if (dur > 0) {
        audio.currentTime = (Number(seekEl.value) / 100) * dur;
        syncUi();
      }
    });

    speedBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPlaybackSpeedPopover({
        anchorEl: speedBtn,
        currentSpeed: cardSpeed,
        preferPlacement: 'bottom',
        repositionOnScroll: true,
        onChange: (nextSpeed) => {
          cardSpeed = applyMediaPlaybackSpeed(audio, nextSpeed);
          syncSpeedLabel();
        },
      });
    });

    audio.addEventListener('loadedmetadata', () => {
      applyMediaPlaybackSpeed(audio, cardSpeed);
    });
    ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'ended'].forEach((ev) => {
      audio.addEventListener(ev, syncUi);
    });
    audio.addEventListener('error', () => {
      if (timeEl) timeEl.textContent = BOOT.locale === 'en' ? 'Audio unavailable' : '音檔無法載入';
      card.classList.remove('is-playing');
      playBtn.textContent = '▶';
    });
    syncUi();
  }
}

hydrateAudioEmbedCards(document);

// 11. First-run backup onboarding banner dismiss + /settings#backup 3-step wizard
document.querySelector('[data-dismiss-backup-banner]')?.addEventListener('click', async () => {
  const banner = document.getElementById('backupOnboardingBanner');
  if (banner) banner.remove();
  try {
    await fetch('/api/backup/dismiss-onboarding', { method: 'POST' });
  } catch {}
});

const backupWizard = document.getElementById('backup');
if (backupWizard) {
  const okBox = document.getElementById('backupActionOk');
  const errBox = document.getElementById('backupActionErr');
  const setBackupMsg = (type, msg) => {
    if (okBox) {
      okBox.hidden = type !== 'ok' || !msg;
      if (type === 'ok') okBox.textContent = msg || '';
    }
    if (errBox) {
      errBox.hidden = type !== 'error' || !msg;
      if (type === 'error') errBox.textContent = msg || '';
    }
    if (msg) showToast(msg);
  };

  document.getElementById('backupGithubForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const repo = document.getElementById('backupGhRepo')?.value.trim() || '';
    const branch = document.getElementById('backupGhBranch')?.value.trim() || 'main';
    const token = document.getElementById('backupGhToken')?.value.trim() || '';
    const enabled = Boolean(document.getElementById('backupGhEnabled')?.checked);
    const res = await fetch('/api/backup/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ github: { repo, branch, token, enabled } }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBackupMsg('ok', 'GitHub 備份設定已加密儲存。');
      setTimeout(() => window.location.reload(), 650);
    } else {
      setBackupMsg('error', data.error || '儲存 GitHub 設定失敗');
    }
  });

  document.getElementById('backupTestGhBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const prev = btn.textContent;
    btn.textContent = '測試中…';
    try {
      const repo = document.getElementById('backupGhRepo')?.value.trim() || '';
      const branch = document.getElementById('backupGhBranch')?.value.trim() || 'main';
      const token = document.getElementById('backupGhToken')?.value.trim() || '';
      const res = await fetch('/api/backup/test/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo, branch, token: token || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setBackupMsg('ok', data.message || 'GitHub 連線成功！');
      else setBackupMsg('error', data.error || 'GitHub 連線測試失敗');
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  });

  document.getElementById('backupClearGhTokenBtn')?.addEventListener('click', async () => {
    if (!confirm('確定要清除儲存在本機的 GitHub Token 嗎？')) return;
    const res = await fetch('/api/backup/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ github: { clearToken: true, enabled: false } }),
    });
    if (res.ok) {
      setBackupMsg('ok', '已清除 GitHub Token');
      setTimeout(() => window.location.reload(), 500);
    }
  });

  const saveGdriveFormPayload = async () => {
    const clientId = document.getElementById('backupGdClientId')?.value.trim() || '';
    const clientSecret = document.getElementById('backupGdClientSecret')?.value.trim() || '';
    const folderName = document.getElementById('backupGdFolderName')?.value.trim() || 'Sumi Backup';
    const folderId = document.getElementById('backupGdFolderId')?.value.trim() || '';
    const enabled = Boolean(document.getElementById('backupGdEnabled')?.checked);
    const res = await fetch('/api/backup/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gdrive: { clientId, clientSecret, folderName, folderId, enabled } }),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  };

  document.getElementById('backupGdriveForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { ok, data } = await saveGdriveFormPayload();
    if (ok) {
      setBackupMsg('ok', 'Google Drive OAuth 設定已加密儲存。');
      setTimeout(() => window.location.reload(), 650);
    } else {
      setBackupMsg('error', data.error || '儲存 Google Drive 設定失敗');
    }
  });

  document.getElementById('backupConnectGdriveBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      // Save any freshly entered Client ID / Secret before starting OAuth flow
      const saved = await saveGdriveFormPayload();
      if (!saved.ok) {
        setBackupMsg('error', saved.data.error || '請先填寫正確的 OAuth 設定');
        return;
      }
      const res = await fetch('/api/backup/gdrive/auth-url');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.authUrl) {
        window.location.href = data.authUrl;
      } else {
        setBackupMsg('error', data.error || '無法產生 Google OAuth 連結');
      }
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('backupTestGdBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const prev = btn.textContent;
    btn.textContent = '測試中…';
    try {
      const res = await fetch('/api/backup/test/gdrive', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setBackupMsg('ok', data.message || 'Google Drive 連線成功！');
      else setBackupMsg('error', data.error || 'Google Drive 連線測試失敗');
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  });

  document.getElementById('backupDisconnectGdBtn')?.addEventListener('click', async () => {
    if (!confirm('確定要解除 Google Drive 連結並清除 Refresh Token 嗎？')) return;
    const res = await fetch('/api/backup/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gdrive: { disconnect: true } }),
    });
    if (res.ok) {
      setBackupMsg('ok', '已解除 Google Drive 連結');
      setTimeout(() => window.location.reload(), 500);
    }
  });

  document.getElementById('backupScheduleForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const autoEvent = Boolean(document.getElementById('backupAutoEvent')?.checked);
    const dailyEnabled = Boolean(document.getElementById('backupDailyEnabled')?.checked);
    const dailyTime = document.getElementById('backupDailyTime')?.value || '03:00';
    const res = await fetch('/api/backup/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedule: { autoEvent, dailyEnabled, dailyTime } }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setBackupMsg('ok', '自動備份排程已儲存');
    else setBackupMsg('error', data.error || '儲存排程失敗');
  });

  const triggerManualBackup = async (target, btn) => {
    if (btn) {
      btn.disabled = true;
      btn.dataset.prevLabel = btn.textContent;
      btn.textContent = '備份執行中…';
    }
    try {
      const res = await fetch('/api/backup/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBackupMsg('error', data.error || '備份執行失敗');
        return;
      }
      const results = data.results || [];
      const hasErr = results.some((r) => r.status === 'error');
      const summary = results
        .map((r) => `${r.target === 'github' ? 'GitHub' : 'Google Drive'}: ${r.error || r.summary || r.status}`)
        .join(' ｜ ');
      setBackupMsg(hasErr ? 'error' : 'ok', summary || '備份完成');
      setTimeout(() => window.location.reload(), 900);
    } catch {
      setBackupMsg('error', '網路異常，無法完成備份');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = btn.dataset.prevLabel || '立即備份';
      }
    }
  };

  document.getElementById('backupRunAllTopBtn')?.addEventListener('click', (e) => {
    triggerManualBackup('all', e.currentTarget);
  });
  backupWizard.querySelectorAll('[data-backup-run]').forEach((btn) => {
    btn.addEventListener('click', () => triggerManualBackup(btn.getAttribute('data-backup-run') || 'all', btn));
  });
}

// 12. GitHub Pages One-Click Static Blog Publisher (/settings#publish)
const publishSection = document.getElementById('publish');
if (publishSection) {
  const okBox = document.getElementById('pagesActionOk');
  const errBox = document.getElementById('pagesActionErr');
  const setPublishMsg = (type, msg) => {
    if (okBox) {
      okBox.hidden = type !== 'ok' || !msg;
      if (type === 'ok') okBox.textContent = msg || '';
    }
    if (errBox) {
      errBox.hidden = type !== 'error' || !msg;
      if (type === 'error') errBox.textContent = msg || '';
    }
    if (msg) showToast(msg);
  };

  document.getElementById('pagesConfigForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const repo = document.getElementById('pagesGhRepo')?.value.trim() || '';
      const branch = document.getElementById('pagesGhBranch')?.value.trim() || 'main';
      const customDomain = document.getElementById('pagesCustomDomain')?.value.trim() || '';
      const token = document.getElementById('pagesGhToken')?.value.trim() || '';
      const autoOnPublish = Boolean(document.getElementById('pagesAutoOnPublish')?.checked);
      const res = await fetch('/api/publish/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo, branch, customDomain, token, autoOnPublish }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPublishMsg('ok', 'GitHub Pages 發布設定已加密儲存。');
        setTimeout(() => window.location.reload(), 650);
      } else {
        setPublishMsg('error', data.error || '儲存發布設定失敗');
      }
    } catch {
      setPublishMsg('error', '網路異常，無法儲存發布設定');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('pagesTestBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const prev = btn.textContent;
    btn.textContent = '測試中…';
    try {
      const repo = document.getElementById('pagesGhRepo')?.value.trim() || '';
      const branch = document.getElementById('pagesGhBranch')?.value.trim() || 'main';
      const customDomain = document.getElementById('pagesCustomDomain')?.value.trim() || '';
      const token = document.getElementById('pagesGhToken')?.value.trim() || '';
      const res = await fetch('/api/publish/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo, branch, customDomain, token: token || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setPublishMsg('ok', data.message || 'GitHub Pages 倉庫連線成功！');
      else setPublishMsg('error', data.error || 'GitHub Pages 連線測試失敗');
    } catch {
      setPublishMsg('error', '網路異常，無法連線至測試端點');
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  });

  document.getElementById('pagesClearTokenBtn')?.addEventListener('click', async (e) => {
    if (!confirm('確定要清除儲存在本機的 GitHub Pages Token 嗎？')) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await fetch('/api/publish/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearToken: true, autoOnPublish: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPublishMsg('ok', '已清除 GitHub Pages Token');
        setTimeout(() => window.location.reload(), 500);
      } else {
        setPublishMsg('error', data.error || '清除 Token 失敗');
      }
    } catch {
      setPublishMsg('error', '網路異常，無法清除 Token');
    } finally {
      btn.disabled = false;
    }
  });

  const progressBox = document.getElementById('pagesProgressBox');
  const progressMsg = document.getElementById('pagesProgressMsg');
  const progressPct = document.getElementById('pagesProgressPct');
  const progressFill = document.getElementById('pagesProgressFill');

  try {
    const savedPubMsg = sessionStorage.getItem('pob:publish-result');
    if (savedPubMsg) {
      sessionStorage.removeItem('pob:publish-result');
      setPublishMsg('ok', savedPubMsg);
    }
  } catch {}

  const updateSettingsProgress = (st) => {
    if (!progressBox) return;
    progressBox.hidden = false;
    progressBox.dataset.phase = st.phase || 'starting';
    const pct = Math.max(0, Math.min(100, Math.round(Number(st.percent) || 0)));
    if (progressMsg) progressMsg.textContent = st.message || '同步中…';
    if (progressPct) progressPct.textContent = `${pct}%`;
    if (progressFill) progressFill.style.width = `${pct}%`;
  };

  const triggerPublishNow = async (btn) => {
    if (btn) {
      btn.disabled = true;
      btn.dataset.prevLabel = btn.textContent;
      btn.textContent = '同步中…';
    }
    setPublishMsg('', '');
    try {
      const out = await runPublishWithProgress({ onProgress: updateSettingsProgress });
      if (out.ok) {
        try {
          sessionStorage.setItem('pob:publish-result', out.message);
        } catch {}
        setPublishMsg('ok', out.message);
        setTimeout(() => window.location.reload(), 900);
      } else {
        setPublishMsg('error', out.error || '發布 GitHub Pages 失敗');
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = btn.dataset.prevLabel || '🚀 一鍵發布公開 Blog';
      }
    }
  };

  document.getElementById('pagesPublishTopBtn')?.addEventListener('click', (e) => triggerPublishNow(e.currentTarget));
  publishSection.querySelectorAll('[data-pages-publish-now]').forEach((btn) => {
    btn.addEventListener('click', () => triggerPublishNow(btn));
  });
}

// 12b. One-Click Full Migration Import (/settings#migration)
const migrationSection = document.getElementById('migration');
if (migrationSection) {
  const form = document.getElementById('migrationImportForm');
  const fileInput = document.getElementById('migrationFileInput');
  const confirmBox = document.getElementById('migrationConfirmCheckbox');
  const importBtn = document.getElementById('migrationImportBtn');
  const progressBar = document.getElementById('migrationUploadProgress');
  const okBox = document.getElementById('migrationActionOk');
  const errBox = document.getElementById('migrationActionErr');
  const maxUploadBytes = Number(form?.getAttribute('data-max-bytes')) || 1024 * 1024 * 1024;
  const setMigMsg = (type, msg) => {
    if (okBox) {
      okBox.hidden = type !== 'ok' || !msg;
      if (type === 'ok') okBox.textContent = msg || '';
    }
    if (errBox) {
      errBox.hidden = type !== 'error' || !msg;
      if (type === 'error') errBox.textContent = msg || '';
    }
    if (msg) showToast(msg);
  };

  // Show persisted post-reload import summary so warnings remain readable after reload
  try {
    const savedMsg = sessionStorage.getItem('pob:migration-result');
    if (savedMsg) {
      sessionStorage.removeItem('pob:migration-result');
      setMigMsg('ok', savedMsg);
    }
  } catch {}

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const file = fileInput?.files?.[0];
    if (!file) {
      setMigMsg('error', '請先選擇要匯入的 .tar.gz 遷移壓縮檔。');
      return;
    }
    if (file.size === 0) {
      setMigMsg('error', '選取的檔案為空，請確認遷移檔完整。');
      return;
    }
    if (file.size > maxUploadBytes) {
      setMigMsg('error', `選取的檔案超過單檔上限（${Math.round(maxUploadBytes / (1024 * 1024))} MB）。`);
      return;
    }
    if (!confirmBox?.checked) {
      setMigMsg('error', '請先勾選確認覆蓋現有資料。');
      return;
    }
    if (!confirm(`確定要用「${file.name}」覆蓋並還原這台 Sumi 的全部文章、媒體與筆記嗎？`)) {
      return;
    }

    const prevLabel = importBtn?.textContent || '📥 一鍵匯入並還原全部資料';
    if (importBtn) {
      importBtn.disabled = true;
      importBtn.textContent = '準備上傳…';
    }
    if (fileInput) fileInput.disabled = true;
    if (confirmBox) confirmBox.disabled = true;
    if (progressBar) {
      progressBar.hidden = false;
      progressBar.value = 0;
    }
    setMigMsg('', '');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/migration/import', true);
    xhr.timeout = 0;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Sumi-Migration-Import', '1');
    xhr.setRequestHeader('X-Sumi-Confirm-Replace', '1');

    xhr.upload.addEventListener('progress', (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        if (progressBar) progressBar.value = pct;
        if (importBtn) importBtn.textContent = pct >= 99 ? '正在驗證並還原全站資料…' : `上傳中 ${pct}%…`;
      } else if (importBtn) {
        importBtn.textContent = '正在上傳並還原…';
      }
    });

    const restoreControls = () => {
      if (importBtn) {
        importBtn.disabled = false;
        importBtn.textContent = prevLabel;
      }
      if (fileInput) fileInput.disabled = false;
      if (confirmBox) confirmBox.disabled = false;
      if (progressBar) progressBar.hidden = true;
    };

    xhr.addEventListener('load', () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
        if (progressBar) progressBar.value = 100;
        const r = data.restored || {};
        const notes = [];
        if (r.shareLinksSkippedPasscode) {
          notes.push(`已基於安全略過 ${r.shareLinksSkippedPasscode} 條含密碼的 /s/ 短連結`);
        }
        if (Array.isArray(r.tokenReentryHints) && r.tokenReentryHints.length) {
          notes.push(`請按需補填 Token 以重新啟用：${r.tokenReentryHints.join('、')}`);
        }
        const suffix = notes.length ? `（${notes.join('；')}）` : '';
        const summaryMsg = `匯入完成！已還原 ${r.docs ?? 0} 篇文章、${r.uploadFiles ?? 0} 個媒體檔、${r.annotations ?? 0} 則批註、${r.editorDrafts ?? 0} 份草稿${suffix}`;
        try {
          sessionStorage.setItem('pob:migration-result', summaryMsg);
        } catch {}
        setMigMsg('ok', `${summaryMsg}，正在重新整理頁面…`);
        setTimeout(() => window.location.reload(), 900);
      } else {
        restoreControls();
        setMigMsg('error', data.error || `匯入失敗（HTTP ${xhr.status}）`);
      }
    });

    xhr.addEventListener('error', () => {
      restoreControls();
      setMigMsg('error', '網路連線異常，無法完成全站匯入。');
    });

    xhr.addEventListener('timeout', () => {
      restoreControls();
      setMigMsg('error', '上傳逾時，請檢查連線後再試。');
    });

    xhr.addEventListener('abort', () => {
      restoreControls();
      setMigMsg('error', '已取消匯入。');
    });

    xhr.send(file);
  });
}

// 13. Static GitHub Pages client-side ?tag= filtering for /blog and /tags
if (BOOT.staticMode) {
  const staticList = document.querySelector('[data-static-tag-list]');
  const activeTagRaw = new URLSearchParams(window.location.search).get('tag') || '';
  const activeTag = activeTagRaw.trim();
  if (staticList && activeTag) {
    const activeKey = activeTag.toLowerCase();
    const listKind = staticList.getAttribute('data-static-tag-list') || 'tags';
    const baseHref = staticList.getAttribute('data-static-base-href') || `${BOOT.prefix || ''}/${listKind}`;
    const cards = Array.from(staticList.querySelectorAll('.blog-card'));
    let displayTag = activeTag;

    document.querySelectorAll('.tag-cloud-item').forEach((item) => {
      const nameEl = item.querySelector('.tag-cloud-name');
      const label = (nameEl?.textContent || '').trim();
      const matched = label.toLowerCase() === activeKey;
      item.classList.toggle('is-active', matched);
      if (matched) {
        displayTag = label;
        item.setAttribute('aria-current', 'true');
        item.setAttribute('href', baseHref);
      } else {
        item.removeAttribute('aria-current');
      }
    });
    document.querySelectorAll('.tag-cloud-all-pill').forEach((pill) => pill.classList.remove('is-active'));

    const visibleCards = [];
    for (const card of cards) {
      let tags = [];
      try {
        tags = JSON.parse(card.getAttribute('data-doc-tags') || '[]');
      } catch {}
      const match = Array.isArray(tags) && tags.includes(activeKey);
      card.hidden = !match;
      if (match) {
        visibleCards.push(card);
        card.querySelectorAll('.tag-chip').forEach((chip) => {
          const chipKey = (chip.textContent || '').replace(/^#/, '').trim().toLowerCase();
          chip.classList.toggle('is-active', chipKey === activeKey);
        });
      }
    }

    if (listKind === 'blog') {
      visibleCards.forEach((card, idx) => {
        const pill = card.querySelector('.issue-pill.pill-blog');
        if (pill) pill.textContent = `No. ${String(visibleCards.length - idx).padStart(2, '0')}`;
      });
    }

    const colDict = BOOT.i18n?.collections || {};
    const filterBar = document.createElement('div');
    filterBar.className = 'tag-filter-bar';
    filterBar.setAttribute('role', 'status');
    const span = document.createElement('span');
    const countText = BOOT.locale === 'en' ? ` (${visibleCards.length})` : `（${visibleCards.length}）`;
    span.append(document.createTextNode(`${colDict.tagFilterPrefix || '標籤篩選：'} `));
    const strong = document.createElement('strong');
    strong.textContent = `#${displayTag}`;
    span.append(strong, document.createTextNode(countText));
    const clearLink = document.createElement('a');
    clearLink.className = 'btn-secondary btn-sm';
    clearLink.href = baseHref;
    clearLink.textContent = `✕ ${colDict.tagFilterClear || '清除篩選'}`;
    filterBar.append(span, clearLink);
    staticList.parentNode?.insertBefore(filterBar, staticList);

    if (visibleCards.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = colDict.tagEmpty || '找不到包含這個標籤的文章。';
      empty.append(p);
      staticList.append(empty);
    }
  }
}
