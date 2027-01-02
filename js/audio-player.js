import { showToast } from './app.js';
import {
  clampPlaybackSpeed,
  formatPlaybackSpeed,
  applyMediaPlaybackSpeed,
  openPlaybackSpeedPopover,
  closePlaybackSpeedPopover,
} from './playback-speed.js';

const DATA = window.__POB_READER__;
const I18N_READER = window.__POB__?.i18n?.reader || {};
const heroBtn = document.getElementById('audioHeroPlayBtn');
const heroLabel = document.getElementById('audioHeroLabel');
const heroDuration = document.getElementById('audioHeroDuration');
const dock = document.getElementById('audioDock');
const dockLabel = document.getElementById('audioDockLabel');
const waveEl = document.getElementById('audioWave');
const playPauseBtn = document.getElementById('audioPlayPauseBtn');
const backBtn = document.getElementById('audioBackBtn');
const fwdBtn = document.getElementById('audioFwdBtn');
const scrubber = document.getElementById('audioScrubber');
const curTimeEl = document.getElementById('audioCurTime');
const totTimeEl = document.getElementById('audioTotTime');
const speedBtn = document.getElementById('audioSpeedBtn');
const autoScrollBtn = document.getElementById('audioAutoScrollBtn');
const locateBtn = document.getElementById('audioLocateBtn');
const closeBtn = document.getElementById('audioCloseBtn');
const audioEl = document.getElementById('articleAudioEl');
const bodyEl = document.getElementById('articleBody');

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

if (DATA && heroBtn && dock && bodyEl) {
  const isReadOnly = Boolean(DATA.readOnly);
  let manifest = DATA.audioManifest || { mode: 'browser', segments: [], totalDuration: 0 };
  let storedSpeed = null;
  try {
    storedSpeed = localStorage.getItem('pob:audio-speed');
  } catch {}
  let speed = clampPlaybackSpeed(storedSpeed);
  let speechRateTimer = null;
  let speechGen = 0;
  let spokenSpeed = null;

  applyMediaPlaybackSpeed(audioEl, speed);

  const syncSpeedBtn = () => {
    speedBtn.textContent = `${formatPlaybackSpeed(speed)} ▾`;
    speedBtn.classList.toggle('is-active', speed !== 1);
  };
  syncSpeedBtn();

  let autoScroll = true;
  let userPausedScroll = false;
  let isPlaying = false;
  let activeSegIdx = -1;
  let browserMode = (isReadOnly && manifest.provider !== 'custom') || manifest.mode === 'browser';
  let browserIdx = 0;
  let savedTime = isReadOnly ? 0 : Number(DATA.progress?.audio_time || 0);
  let lastProgressSave = 0;

  if (savedTime > 5 && heroLabel) {
    heroLabel.textContent = `${window.__POB__?.i18n?.reader?.resumeListen || '續聽'} · ${fmtTime(savedTime)}`;
  }

  function highlightParagraph(idx, forceScroll = false) {
    if (idx === activeSegIdx && !forceScroll) return;
    bodyEl.querySelectorAll('.is-audio-active').forEach((el) => el.classList.remove('is-audio-active'));
    activeSegIdx = idx;
    const seg = manifest.segments?.[idx];
    if (!seg) return;
    const el = bodyEl.querySelector(`[data-para-id="${CSS.escape(seg.id)}"]`);
    if (el) {
      el.classList.add('is-audio-active');
      if (forceScroll || (autoScroll && !userPausedScroll)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function setStatusText() {
    if (!isPlaying) {
      dockLabel.textContent = I18N_READER.audioPaused || '已暫停 · 點擊正文任意段落可直接跳讀';
    } else if (autoScroll && userPausedScroll) {
      dockLabel.textContent = I18N_READER.audioFollowPaused || '已暫停自動跟隨 · 點「定位段落」恢復居中';
    } else if (autoScroll) {
      dockLabel.textContent = I18N_READER.audioFollowing || '正在朗讀 · 自動居中跟隨中';
    } else {
      dockLabel.textContent = I18N_READER.audioPlayingManual || '正在朗讀 · 點擊正文任意段落可直接跳讀';
    }
    waveEl.classList.toggle('is-playing', isPlaying);
    playPauseBtn.textContent = isPlaying ? '❚❚' : '▶';
  }

  function saveAudioProgress(sec) {
    if (isReadOnly) return;
    const now = Date.now();
    if (now - lastProgressSave < 4000) return;
    lastProgressSave = now;
    savedTime = sec;
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: DATA.kind,
        slug: DATA.slug,
        locale: DATA.locale,
        audioTime: Number(sec.toFixed(1)),
      }),
    }).catch(() => {});
  }

  // ---- Browser Web Speech API paragraph-sync playback ----
  function stopBrowserSpeech() {
    clearTimeout(speechRateTimer);
    speechRateTimer = null;
    speechGen++;
    spokenSpeed = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakParagraphAt(idx) {
    if (!('speechSynthesis' in window)) {
      showToast(I18N_READER.speechUnsupported || '此瀏覽器不支援內建語音朗讀功能。');
      isPlaying = false;
      setStatusText();
      return;
    }
    const segs = manifest.segments || [];
    if (idx < 0 || idx >= segs.length) {
      isPlaying = false;
      setStatusText();
      return;
    }
    stopBrowserSpeech();
    const myGen = ++speechGen;
    browserIdx = idx;
    spokenSpeed = speed;
    const seg = segs[idx];
    highlightParagraph(idx);
    curTimeEl.textContent = fmtTime(seg.start);
    const total = Math.max(1, manifest.totalDuration || segs[segs.length - 1].end || 1);
    scrubber.value = String(Math.min(100, (seg.start / total) * 100));
    saveAudioProgress(seg.start);

    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = DATA.locale === 'en' ? 'en-US' : 'zh-TW';
    utter.rate = speed;
    utter.onend = () => {
      if (myGen !== speechGen || !isPlaying || !browserMode) return;
      if (browserIdx + 1 < segs.length) {
        speakParagraphAt(browserIdx + 1);
      } else {
        isPlaying = false;
        spokenSpeed = null;
        setStatusText();
      }
    };
    utter.onerror = (ev) => {
      if (myGen !== speechGen || ev.error === 'interrupted' || ev.error === 'canceled') return;
      isPlaying = false;
      spokenSpeed = null;
      setStatusText();
    };
    isPlaying = true;
    setStatusText();
    window.speechSynthesis.speak(utter);
  }

  function segmentIndexForTime(sec) {
    const segs = manifest.segments || [];
    for (let i = 0; i < segs.length; i++) {
      if (sec >= segs[i].start && sec < segs[i].end) return i;
    }
    return Math.max(0, segs.length - 1);
  }

  async function openAndPlay(startTimeSec = null) {
    dock.hidden = false;
    document.body.classList.add('audio-dock-open');
    dockLabel.textContent = I18N_READER.audioPreparing || '正在準備語音伴讀…';

    if (!isReadOnly && manifest.mode === 'pending') {
      try {
        const res = await fetch(
          `/api/audio/${encodeURIComponent(DATA.kind)}/${encodeURIComponent(DATA.slug)}?locale=${encodeURIComponent(DATA.locale)}`,
          { method: 'POST' }
        );
        if (res.ok) {
          manifest = await res.json();
          totTimeEl.textContent = fmtTime(manifest.totalDuration);
          heroDuration.textContent = fmtTime(manifest.totalDuration);
        }
      } catch {}
    }

    browserMode = (isReadOnly && manifest.provider !== 'custom') || manifest.mode !== 'audio' || !manifest.audioUrl;
    const resumeAt = startTimeSec !== null ? startTimeSec : savedTime > 5 ? savedTime : 0;

    if (browserMode) {
      const startIdx = segmentIndexForTime(resumeAt);
      speakParagraphAt(startIdx);
    } else {
      if (audioEl.getAttribute('src') !== manifest.audioUrl) {
        audioEl.src = manifest.audioUrl;
      }
      applyMediaPlaybackSpeed(audioEl, speed);
      if (resumeAt > 0 && Number.isFinite(resumeAt)) {
        audioEl.currentTime = resumeAt;
      }
      await audioEl.play().catch(() => {});
      isPlaying = true;
      setStatusText();
    }
  }

  heroBtn.addEventListener('click', () => {
    if (!dock.hidden && isPlaying) {
      playPauseBtn.click();
    } else {
      openAndPlay();
    }
  });

  playPauseBtn.addEventListener('click', () => {
    if (browserMode) {
      if (isPlaying) {
        isPlaying = false;
        stopBrowserSpeech();
        setStatusText();
      } else {
        speakParagraphAt(browserIdx);
      }
    } else {
      if (audioEl.paused) {
        applyMediaPlaybackSpeed(audioEl, speed);
        audioEl.play().catch(() => {});
        isPlaying = true;
      } else {
        audioEl.pause();
        isPlaying = false;
      }
      setStatusText();
    }
  });

  backBtn.addEventListener('click', () => {
    if (browserMode) {
      speakParagraphAt(Math.max(0, browserIdx - 1));
    } else {
      audioEl.currentTime = Math.max(0, audioEl.currentTime - 15);
    }
  });

  fwdBtn.addEventListener('click', () => {
    if (browserMode) {
      speakParagraphAt(Math.min((manifest.segments?.length || 1) - 1, browserIdx + 1));
    } else {
      audioEl.currentTime = Math.min(audioEl.duration || manifest.totalDuration || 0, audioEl.currentTime + 15);
    }
  });

  scrubber.addEventListener('input', () => {
    const total = browserMode ? manifest.totalDuration || 1 : audioEl.duration || manifest.totalDuration || 1;
    const targetSec = (Number(scrubber.value) / 100) * total;
    if (browserMode) {
      speakParagraphAt(segmentIndexForTime(targetSec));
    } else {
      audioEl.currentTime = targetSec;
    }
  });

  const applySpeed = (nextSpeed, { live = false } = {}) => {
    speed = clampPlaybackSpeed(nextSpeed);
    syncSpeedBtn();
    try {
      localStorage.setItem('pob:audio-speed', String(speed));
    } catch {}
    clearTimeout(speechRateTimer);
    speechRateTimer = null;
    if (browserMode && isPlaying) {
      if (spokenSpeed === speed) return;
      if (live) {
        speechRateTimer = setTimeout(() => {
          speechRateTimer = null;
          if (browserMode && isPlaying && spokenSpeed !== speed) speakParagraphAt(browserIdx);
        }, 180);
      } else {
        speakParagraphAt(browserIdx);
      }
    } else if (!browserMode) {
      applyMediaPlaybackSpeed(audioEl, speed);
    }
  };

  speedBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPlaybackSpeedPopover({
      anchorEl: speedBtn,
      currentSpeed: speed,
      preferPlacement: 'top',
      repositionOnScroll: false,
      onChange: applySpeed,
    });
  });

  autoScrollBtn.addEventListener('click', () => {
    if (autoScroll && userPausedScroll) {
      userPausedScroll = false;
      highlightParagraph(activeSegIdx, true);
    } else {
      autoScroll = !autoScroll;
      userPausedScroll = false;
    }
    autoScrollBtn.classList.toggle('is-active', autoScroll && !userPausedScroll);
    setStatusText();
  });

  locateBtn.addEventListener('click', () => {
    userPausedScroll = false;
    autoScroll = true;
    autoScrollBtn.classList.add('is-active');
    highlightParagraph(activeSegIdx >= 0 ? activeSegIdx : 0, true);
    setStatusText();
  });

  closeBtn.addEventListener('click', () => {
    clearTimeout(speechRateTimer);
    closePlaybackSpeedPopover();
    isPlaying = false;
    stopBrowserSpeech();
    audioEl.pause();
    dock.hidden = true;
    document.body.classList.remove('audio-dock-open');
    bodyEl.querySelectorAll('.is-audio-active').forEach((el) => el.classList.remove('is-audio-active'));
  });

  // Pause auto-scroll if user scrolls manually via wheel/touch (ignore gestures inside dock or speed popover)
  const onManualScroll = (ev) => {
    if (ev?.target?.closest?.('#audioDock, #audioSpeedPopover')) return;
    if (isPlaying && autoScroll && !userPausedScroll) {
      userPausedScroll = true;
      autoScrollBtn.classList.remove('is-active');
      setStatusText();
    }
  };
  window.addEventListener('wheel', onManualScroll, { passive: true });
  window.addEventListener('touchmove', onManualScroll, { passive: true });

  // Click any paragraph in body to jump playback directly when dock is open
  bodyEl.addEventListener('click', (e) => {
    if (dock.hidden) return;
    if (window.getSelection()?.toString().trim()) return;
    if (e.target.closest('a, button, mark')) return;
    const paraEl = e.target.closest('[data-para-id]');
    if (!paraEl) return;
    const pid = paraEl.getAttribute('data-para-id');
    const idx = (manifest.segments || []).findIndex((s) => s.id === pid);
    if (idx === -1) return;
    if (browserMode) {
      speakParagraphAt(idx);
    } else {
      audioEl.currentTime = manifest.segments[idx].start;
      if (audioEl.paused) {
        audioEl.play().catch(() => {});
        isPlaying = true;
      }
      highlightParagraph(idx, true);
      setStatusText();
    }
  });

  // HTML5 Audio time sync
  audioEl.addEventListener('loadedmetadata', () => {
    applyMediaPlaybackSpeed(audioEl, speed);
  });
  audioEl.addEventListener('timeupdate', () => {
    const t = audioEl.currentTime || 0;
    const d = audioEl.duration || manifest.totalDuration || 1;
    curTimeEl.textContent = fmtTime(t);
    totTimeEl.textContent = fmtTime(d);
    scrubber.value = String(Math.min(100, (t / d) * 100));
    highlightParagraph(segmentIndexForTime(t));
    saveAudioProgress(t);
  });
  audioEl.addEventListener('ended', () => {
    isPlaying = false;
    setStatusText();
  });

  document.addEventListener('pob:static-unlocked', () => {
    if (DATA.audioManifest) {
      manifest = DATA.audioManifest;
      browserMode = (isReadOnly && manifest.provider !== 'custom') || manifest.mode === 'browser';
      totTimeEl.textContent = fmtTime(manifest.totalDuration);
    }
  });
}
