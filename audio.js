/* ==========================================================
   audio.js — Web Audio API 零依赖程序化音效引擎
   ========================================================== */

const SoundFX = (() => {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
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
    isEnabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      if (enabled) this.click();
      return enabled;
    },
    click() {
      playTone({ freq: 620, endFreq: 860, duration: 0.06, type: "triangle", gain: 0.12 });
    },
    spikeBeep(urgent = false) {
      playTone({ freq: urgent ? 1320 : 980, duration: 0.07, type: "square", gain: 0.06 });
    },
    fakeTap() {
      // 经典的“滴-哒”假拆轻触声
      playTone({ freq: 880, endFreq: 1320, duration: 0.08, type: "sine", gain: 0.14 });
      playTone({ freq: 660, duration: 0.05, type: "triangle", gain: 0.08, delay: 0.09 });
    },
    defuseProgress() {
      // 拆包推进能量上升音
      playTone({ freq: 440, endFreq: 880, duration: 0.22, type: "sine", gain: 0.15 });
      playTone({ freq: 660, endFreq: 1180, duration: 0.22, type: "triangle", gain: 0.12, delay: 0.12 });
    },
    gunshot() {
      // 清脆步枪点射
      playNoise({ duration: 0.14, gain: 0.3, filterFreq: 1500 });
      playTone({ freq: 240, endFreq: 55, duration: 0.12, type: "sawtooth", gain: 0.22 });
    },
    killChime() {
      // 瓦味击杀反馈音（清脆和弦）
      playTone({ freq: 587.3, duration: 0.14, type: "triangle", gain: 0.18, delay: 0.05 });
      playTone({ freq: 880, duration: 0.22, type: "sine", gain: 0.18, delay: 0.14 });
    },
    flashbang() {
      // 闪光弹“砰 + 高频耳鸣”
      playNoise({ duration: 0.22, gain: 0.28, filterFreq: 2400 });
      playTone({ freq: 2600, endFreq: 2100, duration: 0.48, type: "sine", gain: 0.1, delay: 0.04 });
    },
    hitDamage() {
      playNoise({ duration: 0.18, gain: 0.28, filterFreq: 600 });
      playTone({ freq: 150, endFreq: 48, duration: 0.2, type: "sawtooth", gain: 0.22 });
    },
    awkward() {
      // 演给空气看的搞笑低音
      playTone({ freq: 300, endFreq: 190, duration: 0.18, type: "triangle", gain: 0.14 });
    },
    winFanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        playTone({ freq: n, duration: 0.22, type: "triangle", gain: 0.16, delay: i * 0.09 });
      });
    },
    loseBoom() {
      playNoise({ duration: 0.5, gain: 0.32, filterFreq: 320 });
      playTone({ freq: 140, endFreq: 35, duration: 0.55, type: "sawtooth", gain: 0.24 });
    }
  };
})();
