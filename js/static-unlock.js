/**
 * Browser-side AES-256-GCM + PBKDF2-SHA256 static article decryptor for GitHub Pages.
 * Uses only native WebCrypto API (`window.crypto.subtle`) — zero external dependencies.
 */

import { showToast, hydrateAudioEmbedCards, hydrateRelayWidgets } from './app.js';

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decryptEnvelope(envelope, password) {
  if (!window.crypto?.subtle) {
    throw new Error('HTTPS_REQUIRED');
  }
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: b64ToBytes(envelope.salt),
      iterations: Number(envelope.iter) || 600_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decryptedBuf = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(envelope.iv) },
    aesKey,
    b64ToBytes(envelope.ct)
  );
  const plainText = new TextDecoder().decode(decryptedBuf);
  return JSON.parse(plainText);
}

const payloadEl = document.getElementById('sumiEncryptedPayload');
const gateEl = document.getElementById('staticLockGate');
const readerRoot = document.getElementById('staticUnlockedReader');
const formEl = document.getElementById('staticUnlockForm');
const pwdInput = document.getElementById('staticUnlockPassword');
const rememberBox = document.getElementById('staticUnlockRemember');
const submitBtn = document.getElementById('staticUnlockSubmit');
const errBox = document.getElementById('staticUnlockError');

if (payloadEl && gateEl && readerRoot && formEl && pwdInput) {
  let envelope = null;
  try {
    envelope = JSON.parse(payloadEl.textContent || '{}');
  } catch {}

  const DATA = window.__POB_READER__ || {};
  const BOOT = window.__POB__ || {};
  const pfx = BOOT.prefix || '';
  const storageKey = `pob:static-unlock:${DATA.kind || 'blog'}:${DATA.slug || ''}:${DATA.locale || 'zh'}`;

  const renderDecryptedArticle = (plain) => {
    const bodyEl = document.getElementById('articleBody');
    if (bodyEl) {
      bodyEl.innerHTML = plain.html || '';
      hydrateAudioEmbedCards(bodyEl);
      hydrateRelayWidgets(bodyEl);
      // Bind collapsible prompt toggles inside newly decrypted DOM
      bodyEl.querySelectorAll('[data-prompt-toggle]').forEach((btn) => {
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
    }

    const subtitleEl = document.getElementById('articleSubtitleSlot');
    if (subtitleEl && plain.subtitle) {
      subtitleEl.textContent = plain.subtitle;
      subtitleEl.hidden = false;
    }

    const tagsSlot = document.getElementById('articleTagsSlot');
    if (tagsSlot && Array.isArray(plain.tags) && plain.tags.length) {
      tagsSlot.innerHTML = '';
      for (const tg of plain.tags) {
        const clean = String(tg || '').trim();
        if (!clean) continue;
        const span = document.createElement('span');
        span.className = 'tag-chip';
        span.textContent = `#${clean}`;
        tagsSlot.appendChild(span);
      }
      if (tagsSlot.childNodes.length) tagsSlot.hidden = false;
    }

    // Build desktop & mobile TOC safely with DOM nodes
    const tocItems = Array.isArray(plain.toc) ? plain.toc : [];
    const fillToc = (navEl) => {
      if (!navEl) return;
      navEl.innerHTML = '';
      for (const item of tocItems) {
        const a = document.createElement('a');
        a.href = `#${item.id}`;
        a.className = `toc-link toc-depth-${Number(item.depth) || 2}`;
        a.dataset.tocId = item.id;
        a.textContent = item.text || '';
        navEl.appendChild(a);
      }
    };
    if (tocItems.length) {
      const tocWrap = document.getElementById('staticDesktopTocWrap');
      if (tocWrap) tocWrap.hidden = false;
      fillToc(document.getElementById('desktopToc'));
      fillToc(document.getElementById('mobileTocNav'));
      const mobBtn = document.getElementById('openMobileTocBtn');
      const mobCount = document.getElementById('mobileTocCount');
      const zenBtn = document.getElementById('zenTocTriggerBtn');
      if (mobCount) mobCount.textContent = String(tocItems.length);
      if (mobBtn) mobBtn.hidden = false;
      if (zenBtn) zenBtn.hidden = false;
    }

    // Update reader runtime metadata for Copy Markdown & Browser Speech audio
    DATA.rawMarkdown = plain.rawMarkdown || '';
    DATA.summary = plain.summary || '';
    if (plain.audioManifest) {
      DATA.audioManifest = plain.audioManifest;
      const heroDur = document.getElementById('audioHeroDuration');
      const totSec = Math.round(plain.audioManifest.totalDuration || 60);
      if (heroDur) heroDur.textContent = `${Math.floor(totSec / 60)}:${String(totSec % 60).padStart(2, '0')}`;
    }

    gateEl.hidden = true;
    readerRoot.hidden = false;
    document.dispatchEvent(new CustomEvent('pob:static-unlocked', { detail: { plain } }));
  };

  const tryUnlock = async (password, { silent = false } = {}) => {
    if (!envelope) return false;
    if (errBox) errBox.hidden = true;
    const prevText = submitBtn?.textContent || '解鎖閱讀';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = BOOT.locale === 'en' ? 'Decrypting…' : '正在本地解密…';
    }
    try {
      const plain = await decryptEnvelope(envelope, password);
      renderDecryptedArticle(plain);
      if (rememberBox?.checked) {
        try {
          sessionStorage.setItem(storageKey, password);
        } catch {}
      }
      if (!silent) showToast(BOOT.locale === 'en' ? 'Article unlocked' : '文章已成功解密');
      return true;
    } catch (err) {
      if (silent) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {}
      } else if (errBox) {
        errBox.textContent =
          err?.message === 'HTTPS_REQUIRED'
            ? BOOT.locale === 'en'
              ? 'Please open this page over HTTPS so WebCrypto decryption is available.'
              : '請使用 HTTPS 網址開啟（例如 https://blog.secondbrain.one）以啟用瀏覽器解密功能。'
            : BOOT.locale === 'en'
              ? 'Incorrect password. Unable to decrypt this article.'
              : '密碼錯誤，無法解密這篇文章。';
        errBox.hidden = false;
      }
      if (!silent) {
        pwdInput.focus();
        pwdInput.select();
      }
      return false;
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevText;
      }
    }
  };

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwd = (pwdInput.value || '').trim();
    if (!pwd) return;
    await tryUnlock(pwd);
  });

  // Auto-unlock smoothly within the same browser tab if user opted to remember
  try {
    const cachedPwd = sessionStorage.getItem(storageKey);
    if (cachedPwd) {
      tryUnlock(cachedPwd, { silent: true });
    }
  } catch {}
}
