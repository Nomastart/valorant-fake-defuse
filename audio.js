/* ==========================================================
   audio.js — Web Audio API 程序化音效 + 背景音乐智能闪避引擎
   ========================================================== */

const SoundFX = (() => {
  const PREF_KEY = "valo_fake_defuse_audio_pref_v1";

  let ctx = null;
  let sfxEnabled = true;

  // 背景音乐状态
  let bgmAudio = null;
  let bgmEnabled = true;
  let bgmTargetVolume = 0.22; // 默认 22%，衬托氛围绝不盖过音效
  let bgmDuckMultiplier = 1.0;
  let bgmCurrentVolume = 0.22;
  let bgmDuckTimer = null;
  let bgmRampTimer = null;
  let bgmStarted = false;

  // 读取本地音频偏好
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const pref = JSON.parse(raw);
      if (typeof pref.sfxEnabled === "boolean") sfxEnabled = pref.sfxEnabled;
      if (typeof pref.bgmEnabled === "boolean") bgmEnabled = pref.bgmEnabled;
      if (typeof pref.bgmVolume === "number") {
        bgmTargetVolume = Math.max(0, Math.min(0.6, pref.bgmVolume));
        bgmCurrentVolume = bgmTargetVolume;
      }
    }
  } catch (_) {}

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        sfxEnabled,
        bgmEnabled,
        bgmVolume: bgmTargetVolume
      }));
    } catch (_) {}
  }

  function ensureContext() {
    if (!sfxEnabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function ensureBgm() {
    if (!bgmAudio) {
      bgmAudio = new Audio("bgm.mp3");
      bgmAudio.loop = true;
      bgmAudio.preload = "auto";
      bgmAudio.volume = bgmEnabled ? bgmTargetVolume : 0;
    }
    return bgmAudio;
  }

  function applyBgmVolumeSmooth() {
    if (!bgmAudio) return;
    if (bgmRampTimer) clearInterval(bgmRampTimer);
    bgmRampTimer = setInterval(() => {
      if (!bgmAudio) {
        clearInterval(bgmRampTimer);
        bgmRampTimer = null;
        return;
      }
      const desired = bgmEnabled ? bgmTargetVolume * bgmDuckMultiplier : 0;
      const diff = desired - bgmCurrentVolume;
      if (Math.abs(diff) < 0.004) {
        bgmCurrentVolume = desired;
        bgmAudio.volume = Math.max(0, Math.min(1, bgmCurrentVolume));
        clearInterval(bgmRampTimer);
        bgmRampTimer = null;
      } else {
        // 压低时快速响应（0.45），恢复时柔和渐变（0.16）
        const rate = diff < 0 ? 0.45 : 0.16;
        bgmCurrentVolume += diff * rate;
        bgmAudio.volume = Math.max(0, Math.min(1, bgmCurrentVolume));
      }
    }, 24);
  }

  // 智能闪避（Sidechain Ducking）：关键音效响起时瞬间压低 BGM，播完平滑恢复
  function duckBgm(holdMs = 380, ratio = 0.32) {
    if (!bgmEnabled || !bgmAudio || bgmAudio.paused) return;
    bgmDuckMultiplier = Math.min(bgmDuckMultiplier, ratio);
    applyBgmVolumeSmooth();
    if (bgmDuckTimer) clearTimeout(bgmDuckTimer);
    bgmDuckTimer = setTimeout(() => {
      bgmDuckMultiplier = 1.0;
      applyBgmVolumeSmooth();
    }, holdMs);
  }

  function tryStartBgm() {
    const audio = ensureBgm();
    if (!bgmEnabled) return;
    if (!bgmStarted || audio.paused) {
      audio.volume = bgmTargetVolume * bgmDuckMultiplier;
      bgmCurrentVolume = audio.volume;
      const p = audio.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          bgmStarted = true;
        }).catch(() => {});
      } else {
        bgmStarted = true;
      }
    }
  }

  function playTone({ freq = 440, endFreq = null, duration = 0.12, type = "sine", gain = 0.15, delay = 0 }) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise({ duration = 0.15, gain = 0.2, filterFreq = 1200, delay = 0 }) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, now);

    const g = c.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  return {
    // 音效开关
    isEnabled() {
      return sfxEnabled;
    },
    toggle() {
      sfxEnabled = !sfxEnabled;
      savePrefs();
      if (sfxEnabled) this.click();
      return sfxEnabled;
    },

    // 背景音乐控制
    isBgmEnabled() {
      return bgmEnabled;
    },
    getBgmVolume() {
      return bgmTargetVolume;
    },
    unlockBgm() {
      tryStartBgm();
    },
    toggleBgm() {
      bgmEnabled = !bgmEnabled;
      savePrefs();
      const audio = ensureBgm();
      if (bgmEnabled) {
        tryStartBgm();
        bgmDuckMultiplier = 1.0;
        applyBgmVolumeSmooth();
      } else {
        audio.pause();
        bgmCurrentVolume = 0;
        audio.volume = 0;
      }
      return bgmEnabled;
    },
    setBgmVolume(vol) {
      bgmTargetVolume = Math.max(0, Math.min(0.6, Number(vol) || 0));
      if (bgmTargetVolume > 0 && !bgmEnabled) {
        bgmEnabled = true;
        tryStartBgm();
      }
      savePrefs();
      applyBgmVolumeSmooth();
      return bgmTargetVolume;
    },

    // 游戏音效（均保留清晰音量并自动触发 BGM 闪避）
    click() {
      playTone({ freq: 620, endFreq: 860, duration: 0.06, type: "triangle", gain: 0.14 });
    },
    spikeBeep(urgent = false) {
      duckBgm(180, 0.55);
      playTone({ freq: urgent ? 1320 : 980, duration: 0.07, type: "square", gain: 0.08 });
    },
    fakeTap() {
      duckBgm(320, 0.35);
      playTone({ freq: 880, endFreq: 1320, duration: 0.08, type: "sine", gain: 0.18 });
      playTone({ freq: 660, duration: 0.05, type: "triangle", gain: 0.11, delay: 0.09 });
    },
    defuseProgress() {
      duckBgm(450, 0.3);
      playTone({ freq: 440, endFreq: 880, duration: 0.22, type: "sine", gain: 0.19 });
      playTone({ freq: 660, endFreq: 1180, duration: 0.22, type: "triangle", gain: 0.15, delay: 0.12 });
    },
    gunshot() {
      duckBgm(420, 0.25);
      playNoise({ duration: 0.14, gain: 0.34, filterFreq: 1500 });
      playTone({ freq: 240, endFreq: 55, duration: 0.12, type: "sawtooth", gain: 0.26 });
    },
    killChime() {
      duckBgm(520, 0.25);
      playTone({ freq: 587.3, duration: 0.14, type: "triangle", gain: 0.22, delay: 0.05 });
      playTone({ freq: 880, duration: 0.22, type: "sine", gain: 0.22, delay: 0.14 });
    },
    flashbang() {
      duckBgm(650, 0.2);
      playNoise({ duration: 0.22, gain: 0.32, filterFreq: 2400 });
      playTone({ freq: 2600, endFreq: 2100, duration: 0.48, type: "sine", gain: 0.12, delay: 0.04 });
    },
    hitDamage() {
      duckBgm(450, 0.25);
      playNoise({ duration: 0.18, gain: 0.32, filterFreq: 600 });
      playTone({ freq: 150, endFreq: 48, duration: 0.2, type: "sawtooth", gain: 0.26 });
    },
    awkward() {
      duckBgm(320, 0.45);
      playTone({ freq: 300, endFreq: 190, duration: 0.18, type: "triangle", gain: 0.17 });
    },
    winFanfare() {
      duckBgm(800, 0.22);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        playTone({ freq: n, duration: 0.22, type: "triangle", gain: 0.2, delay: i * 0.09 });
      });
    },
    loseBoom() {
      duckBgm(850, 0.2);
      playNoise({ duration: 0.5, gain: 0.36, filterFreq: 320 });
      playTone({ freq: 140, endFreq: 35, duration: 0.55, type: "sawtooth", gain: 0.28 });
    }
  };
})();
