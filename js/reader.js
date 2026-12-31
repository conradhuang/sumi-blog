import { copyText, setScrollLock, showToast } from './app.js';

const DATA = window.__POB_READER__;
const I18N_READER = window.__POB__?.i18n?.reader || {};
if (DATA) {
  // 1. Typography popover (sans/serif + sm/md/lg)
  const typoWrap = document.querySelector('[data-typo-wrap]');
  if (typoWrap) {
    const toggle = typoWrap.querySelector('[data-typo-toggle]');
    const pop = typoWrap.querySelector('.typography-popover');
    const syncActive = () => {
      const f = document.documentElement.getAttribute('data-reader-font') || 'sans';
      const s = document.documentElement.getAttribute('data-reader-size') || 'md';
      const w = document.documentElement.getAttribute('data-reader-width') || 'medium';
      pop.querySelectorAll('[data-set-font]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-set-font') === f));
      pop.querySelectorAll('[data-set-size]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-set-size') === s));
      pop.querySelectorAll('[data-set-width]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-set-width') === w));
    };
    const closePop = () => {
      if (pop.hidden) return;
      pop.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    };
    syncActive();
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = pop.hidden;
      pop.hidden = !willOpen;
      toggle.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', (e) => {
      if (!typoWrap.contains(e.target)) closePop();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePop();
    });
    pop.querySelectorAll('[data-set-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-set-font');
        document.documentElement.setAttribute('data-reader-font', val);
        try { localStorage.setItem('pob:reader-font', val); } catch {}
        syncActive();
      });
    });
    pop.querySelectorAll('[data-set-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-set-size');
        document.documentElement.setAttribute('data-reader-size', val);
        try { localStorage.setItem('pob:reader-size', val); } catch {}
        syncActive();
      });
    });
    pop.querySelectorAll('[data-set-width]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-set-width');
        document.documentElement.setAttribute('data-reader-width', val);
        try { localStorage.setItem('pob:reader-width', val); } catch {}
        syncActive();
      });
    });
  }

  // 1b. Distraction-free Focus Mode toggle
  const focusBtn = document.getElementById('focusModeBtn');
  focusBtn?.addEventListener('click', () => {
    const on = document.body.classList.toggle('focus-mode');
    focusBtn.classList.toggle('is-active', on);
    focusBtn.setAttribute('aria-pressed', String(on));
  });

  // 2. Copy full Markdown
  const copyMdBtn = document.getElementById('copyMarkdownBtn');
  copyMdBtn?.addEventListener('click', async () => {
    const ok = await copyText(DATA.rawMarkdown || '');
    if (ok) showToast(I18N_READER.copyMdDone || '已複製整篇 Markdown 原文');
  });

  // 3. Collapsible prompt blocks
  document.querySelectorAll('[data-prompt-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const block = btn.closest('.prompt-block');
      if (!block) return;
      const collapsed = block.getAttribute('data-collapsed') === 'true';
      block.setAttribute('data-collapsed', collapsed ? 'false' : 'true');
      btn.textContent = collapsed
        ? btn.getAttribute('data-collapse-label') || '收起提示詞'
        : btn.getAttribute('data-expand-label') || '展開完整提示詞';
    });
  });

  // 4. Image lightbox
  const lb = document.getElementById('imageLightbox');
  const lbImg = document.getElementById('lightboxImg');
  const lbCap = document.getElementById('lightboxCaption');
  const closeLb = () => {
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lb.setAttribute('aria-hidden', 'true');
    setScrollLock('lightbox', false);
  };
  document.getElementById('lightboxClose')?.addEventListener('click', closeLb);
  lb?.addEventListener('click', (e) => {
    if (e.target === lb) closeLb();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lb && !lb.hidden) closeLb();
  });
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-lightbox-src]');
    if (!trigger || !lb || !lbImg) return;
    const src = trigger.getAttribute('data-lightbox-src');
    if (!src) return;
    lbImg.src = src;
    const alt = trigger.getAttribute('data-lightbox-alt') || '';
    lbImg.alt = alt;
    if (lbCap) lbCap.textContent = alt;
    lb.hidden = false;
    lb.setAttribute('aria-hidden', 'false');
    setScrollLock('lightbox', true);
  });

  // 5. Mobile TOC drawer + Desktop/Mobile TOC scroll-spy
  const tocDrawer = document.getElementById('mobileTocDrawer');
  const tocBackdrop = document.getElementById('mobileTocBackdrop');
  const tocOpenBtn = document.getElementById('openMobileTocBtn');

  const closeMobileToc = ({ restoreFocus = false } = {}) => {
    if (!tocDrawer || tocDrawer.hidden) return;
    tocDrawer.hidden = true;
    tocDrawer.setAttribute('aria-hidden', 'true');
    if (tocBackdrop) {
      tocBackdrop.hidden = true;
      tocBackdrop.setAttribute('aria-hidden', 'true');
    }
    tocOpenBtn?.setAttribute('aria-expanded', 'false');
    setScrollLock('mobile-toc', false);
    if (restoreFocus) tocOpenBtn?.focus({ preventScroll: true });
  };

  const openMobileToc = () => {
    if (!tocDrawer) return;
    tocDrawer.hidden = false;
    tocDrawer.setAttribute('aria-hidden', 'false');
    if (tocBackdrop) {
      tocBackdrop.hidden = false;
      tocBackdrop.setAttribute('aria-hidden', 'false');
    }
    tocOpenBtn?.setAttribute('aria-expanded', 'true');
    setScrollLock('mobile-toc', true);
    tocDrawer.querySelector('[data-toc-close]')?.focus({ preventScroll: true });
  };

  if (tocDrawer) {
    document.querySelectorAll('[data-toc-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (tocDrawer.hidden) openMobileToc();
        else closeMobileToc({ restoreFocus: true });
      });
    });
    document.querySelectorAll('[data-toc-close]').forEach((el) => {
      el.addEventListener('click', () => {
        closeMobileToc({ restoreFocus: el !== tocBackdrop });
      });
    });
    tocDrawer.addEventListener('click', (e) => {
      if (e.target.closest('.toc-link')) closeMobileToc();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !tocDrawer.hidden) closeMobileToc({ restoreFocus: true });
    });
    const desktopRailMq = window.matchMedia('(min-width: 1120px)');
    const onDesktopRailChange = (ev) => {
      if (ev.matches && document.documentElement.getAttribute('data-style') !== 'botanical-sanctuary') {
        closeMobileToc();
      }
    };
    if (desktopRailMq.addEventListener) desktopRailMq.addEventListener('change', onDesktopRailChange);
  }

  let allTocLinks = [];
  let headings = [];

  const updateToc = () => {
    if (!headings.length) return;
    const y = window.scrollY + 110;
    let current = headings[0];
    for (const h of headings) {
      if (h.el.offsetTop <= y) current = h;
    }
    allTocLinks.forEach((l) => {
      if (l.getAttribute('data-toc-id') === current.id) {
        l.setAttribute('aria-current', 'location');
      } else {
        l.removeAttribute('aria-current');
      }
    });
  };

  const refreshTocTargets = () => {
    allTocLinks = Array.from(document.querySelectorAll('#desktopToc .toc-link, #mobileTocNav .toc-link'));
    const uniqueIds = Array.from(new Set(allTocLinks.map((a) => a.getAttribute('data-toc-id')).filter(Boolean)));
    headings = uniqueIds
      .map((id) => ({ id, el: document.getElementById(id) }))
      .filter((h) => h.el);
    updateToc();
  };
  document.addEventListener('pob:static-unlocked', refreshTocTargets);

  // 6. Reading progress tracking + mark complete (owner-only persistence; visual bar for all)
  const fill = document.getElementById('readingProgressFill');
  const completeBtn = document.getElementById('toggleCompleteBtn');
  const isReadOnly = Boolean(DATA.readOnly);
  let completed = !isReadOnly && Boolean(DATA.progress?.completed);
  let lastSentPct = isReadOnly ? 0 : Math.round(DATA.progress?.scroll_pct || 0);
  let saveTimer = null;

  const persistProgress = async (extra = {}) => {
    const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / docHeight) * 100)));
    if (fill) fill.style.width = `${pct}%`;
    if (isReadOnly) return;
    if (pct >= 96 && !completed) {
      completed = true;
      updateCompleteBtn();
    }
    lastSentPct = Math.max(lastSentPct, pct);
    try {
      await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: DATA.kind,
          slug: DATA.slug,
          locale: DATA.locale,
          scrollPct: lastSentPct,
          completed: completed ? 1 : 0,
          ...extra,
        }),
      });
    } catch {}
  };

  const updateCompleteBtn = () => {
    if (!completeBtn) return;
    completeBtn.classList.toggle('is-done', completed);
    completeBtn.textContent = completed
      ? `✓ ${window.__POB__?.i18n?.reader?.completed || '已讀完'}`
      : `○ ${window.__POB__?.i18n?.reader?.markComplete || '標記已讀完'}`;
  };

  completeBtn?.addEventListener('click', () => {
    completed = !completed;
    updateCompleteBtn();
    persistProgress({ completed: completed ? 1 : 0 });
    showToast(completed ? I18N_READER.markedDone || '已標記為讀完' : I18N_READER.unmarkedDone || '已取消讀完標記');
  });

  window.addEventListener(
    'scroll',
    () => {
      updateToc();
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / docHeight) * 100)));
      if (fill) fill.style.width = `${pct}%`;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => persistProgress(), 1200);
    },
    { passive: true }
  );
  refreshTocTargets();
}
