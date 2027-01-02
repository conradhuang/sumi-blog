import { copyText, setScrollLock, showToast } from './app.js';
import { encodeQrMatrix } from './qr.js';

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  for (const ch of String(text || '')) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function drawShareCard(canvas, data, targetUrl) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const siteTitle = window.__POB__?.siteTitle || 'Sumi';
  const siteDomain =
    !data.readOnly && data.isPublic && data.pagesPublicUrl && data.pagesDomainLabel
      ? data.pagesDomainLabel
      : window.__POB__?.siteDomain || window.location.host || '';
  const qrUrl = targetUrl || window.location.href;

  ctx.fillStyle = '#f5efe3';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#fffdf9';
  ctx.strokeStyle = '#dfd5c3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(54, 54, W - 108, H - 108, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2c45a';
  ctx.beginPath();
  ctx.roundRect(114, 118, 96, 10, 5);
  ctx.fill();

  ctx.fillStyle = '#6e685f';
  ctx.font = '600 28px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  ctx.fillText(`${siteTitle}  ·  ${data.kindLabel || '實戰指南'}`, 114, 184);

  ctx.fillStyle = '#262421';
  ctx.font = '700 62px "Noto Serif TC", Georgia, serif';
  const titleLines = wrapCanvasText(ctx, data.title, W - 228, 4);
  let y = 290;
  for (const l of titleLines) {
    ctx.fillText(l, 114, y);
    y += 84;
  }

  y += 28;
  ctx.fillStyle = '#57534c';
  ctx.font = '400 32px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  const sumLines = wrapCanvasText(ctx, data.summary || '', W - 228, 5);
  for (const l of sumLines) {
    ctx.fillText(l, 114, y);
    y += 52;
  }

  ctx.strokeStyle = '#e7e1d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(114, H - 360);
  ctx.lineTo(W - 114, H - 360);
  ctx.stroke();

  ctx.fillStyle = '#262421';
  ctx.font = '600 30px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  ctx.fillText(data.author || siteTitle, 114, H - 275);

  ctx.fillStyle = '#6e685f';
  ctx.font = '400 24px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`${data.date || ''} · 約 ${data.readingMinutes || 1} 分鐘閱讀`, 114, H - 228);

  ctx.fillStyle = '#8c631c';
  ctx.font = '600 24px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  ctx.fillText(window.__POB__?.i18n?.share?.scanHint || '掃碼閱讀完整文章', 114, H - 154);

  ctx.fillStyle = '#968c7c';
  ctx.font = '400 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(siteDomain, 114, H - 116);

  const qrMatrix = encodeQrMatrix(qrUrl);
  const qrBox = 224;
  const qrX = W - 114 - qrBox;
  const qrY = H - 328;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e7e1d6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(qrX - 14, qrY - 14, qrBox + 28, qrBox + 28, 16);
  ctx.fill();
  ctx.stroke();

  const cell = qrBox / qrMatrix.length;
  ctx.fillStyle = '#262421';
  for (let r = 0; r < qrMatrix.length; r++) {
    for (let c = 0; c < qrMatrix.length; c++) {
      if (qrMatrix[r][c]) {
        ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

const DATA = window.__POB_READER__;
const shareModal = document.getElementById('shareModal');
const canvas = document.getElementById('shareCardCanvas');
const privateWarnEl = document.getElementById('sharePrivateWarn');

function resolveShareTargetUrl(data) {
  if (!data) return window.location.href;
  if (data.readOnly) return data.shareUrl || window.location.href;
  if (data.activeShare?.url && !data.isPublic) return data.activeShare.url;
  if (data.isPublic) return data.pagesPublicUrl || data.publicUrl || window.location.href;
  if (data.activeShare?.url) return data.activeShare.url;
  return data.shareUrl || window.location.href;
}

if (DATA && shareModal && canvas) {
  const refreshShareCard = () => {
    const targetUrl = resolveShareTargetUrl(DATA);
    if (privateWarnEl) {
      privateWarnEl.hidden = Boolean(DATA.readOnly || DATA.isPublic || DATA.activeShare?.url);
    }
    drawShareCard(canvas, DATA, targetUrl);
  };

  const openShare = () => {
    shareModal.hidden = false;
    shareModal.setAttribute('aria-hidden', 'false');
    setScrollLock('share-modal', true);
    refreshShareCard();
  };
  const closeShare = () => {
    if (shareModal.hidden) return;
    shareModal.hidden = true;
    shareModal.setAttribute('aria-hidden', 'true');
    setScrollLock('share-modal', false);
  };

  document.getElementById('openShareBtn')?.addEventListener('click', openShare);
  document.getElementById('bottomShareBtn')?.addEventListener('click', openShare);
  document.querySelectorAll('[data-open-share-modal]').forEach((b) => b.addEventListener('click', openShare));
  document.addEventListener('pob:share-updated', refreshShareCard);
  document.querySelectorAll('[data-close-share]').forEach((b) => b.addEventListener('click', closeShare));
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShare();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !shareModal.hidden) closeShare();
  });

  const downloadPng = () => {
    const a = document.createElement('a');
    a.download = `${DATA.slug || 'share-card'}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  document.getElementById('shareDownloadBtn')?.addEventListener('click', () => {
    downloadPng();
    showToast('已下載高畫質 PNG 分享卡片');
  });

  document.getElementById('shareCopyImgBtn')?.addEventListener('click', async () => {
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('已複製高畫質卡片到剪貼簿');
      } catch {
        downloadPng();
        showToast('此瀏覽器不支援圖片剪貼簿，已自動下載 PNG');
      }
    }, 'image/png');
  });

  document.getElementById('shareCopyLinkBtn')?.addEventListener('click', async () => {
    const targetUrl = resolveShareTargetUrl(DATA);
    await copyText(targetUrl);
    showToast(DATA.activeShare?.url && !DATA.isPublic ? '已複製專屬短網址' : '已複製文章連結');
  });
}
