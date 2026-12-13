// 沉浸式国风音频系统（Web Audio 全现场合成，零外部音频体积）：
// - 动态环境音：海浪、小溪流水潺潺、营地篝火噼啪
// - 国风五声音阶古筝/玉磬氛围乐（宫商角徵羽，按区域与昼夜变化，可独立开关）
// - 强打击感音效：挥砍三连击破空声、命中顿挫声、烤肉滋滋声、仙灯觉醒天籁
let ctx = null, master = null, seaGain = null, streamGain = null, fireGain = null;
let muted = false, musicMuted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.72; master.connect(ctx.destination);

  // 共享 4 秒粉红噪声缓冲
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.05; b2 = 0.95 * b2 + w * 0.1;
    d[i] = (b0 + b1 + b2) * 0.5;
  }

  // 1. 海浪
  const sea = ctx.createBufferSource(); sea.buffer = buf; sea.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 680;
  seaGain = ctx.createGain(); seaGain.gain.value = 0.24;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.11;
  lfo.connect(lfoG); lfoG.connect(seaGain.gain); lfo.start();
  sea.connect(lp); lp.connect(seaGain); seaGain.connect(master); sea.start();

  // 2. 小溪流水潺潺（带通滤波 + 柔和起伏）
  const st = ctx.createBufferSource(); st.buffer = buf; st.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1450; bp.Q.value = 1.2;
  streamGain = ctx.createGain(); streamGain.gain.value = 0.0001;
  st.connect(bp); bp.connect(streamGain); streamGain.connect(master); st.start();

  // 3. 营地篝火噼啪暖声
  const fi = ctx.createBufferSource(); fi.buffer = buf; fi.loop = true;
  const flp = ctx.createBiquadFilter(); flp.type = "bandpass"; flp.frequency.value = 420; flp.Q.value = 0.7;
  fireGain = ctx.createGain(); fireGain.gain.value = 0.0001;
  fi.connect(flp); flp.connect(fireGain); fireGain.connect(master); fi.start();
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.72; }
export function isMuted() { return muted; }
export function setMusicMuted(m) { musicMuted = m; }
export function isMusicMuted() { return musicMuted; }
export function setSeaLevel(k) { if (seaGain && ctx) seaGain.gain.setTargetAtTime(0.05 + k * 0.26, ctx.currentTime, 0.5); }
export function setStreamLevel(k) { if (streamGain && ctx) streamGain.gain.setTargetAtTime(Math.max(0.0001, k * 0.22), ctx.currentTime, 0.4); }
export function setFireLevel(k) { if (fireGain && ctx) fireGain.gain.setTargetAtTime(Math.max(0.0001, k * 0.25), ctx.currentTime, 0.4); }

function noiseBurst(dur, freq, gain, type = "bandpass", q = 0.8) {
  if (!ctx || muted) return;
  const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = ctx.createBufferSource(); s.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}

function tone(freq, dur, gain, type = "sine", slide = 0, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}

// 古筝拨弦音色（基音 + 泛音快速衰减）
function pluckGuzheng(freq, vol = 0.045, delay = 0) {
  if (!ctx || muted || musicMuted) return;
  const t0 = ctx.currentTime + delay;
  const o1 = ctx.createOscillator(); o1.type = "triangle"; o1.frequency.setValueAtTime(freq, t0);
  const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(freq * 2, t0);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(freq * 5, t0);
  lp.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.4), t0 + 1.4);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
  const g2 = ctx.createGain(); g2.gain.value = 0.35;
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(master);
  o1.start(t0); o2.start(t0); o1.stop(t0 + 2.3); o2.stop(t0 + 2.3);
}

// 国风五声音阶背景乐循环（宫商角徵羽）
const PENTA_DAY = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
const PENTA_PEACH = [329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
const PENTA_CAVE = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00];
let musicTimer = 1.8, lastNoteIdx = 3;

export function tickMusic(dt, zone, night) {
  if (!ctx || muted || musicMuted) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  const scale = zone === "山洞" ? PENTA_CAVE : (zone === "桃林" || zone === "竹海") ? PENTA_PEACH : PENTA_DAY;
  const step = Math.floor(Math.random() * 3) - 1;
  lastNoteIdx = Math.max(0, Math.min(scale.length - 1, lastNoteIdx + (step === 0 ? 1 : step)));
  const f = scale[lastNoteIdx] * (night ? 0.5 : 1);
  const vol = zone === "山洞" ? 0.032 : night ? 0.028 : 0.038;
  pluckGuzheng(f, vol, 0);
  // 偶尔拨出一个轻柔的五度/八度和声泛音
  if (Math.random() < 0.45) {
    const f2 = scale[(lastNoteIdx + 2) % scale.length] * (night ? 0.5 : 1);
    pluckGuzheng(f2, vol * 0.65, 0.28 + Math.random() * 0.25);
  }
  musicTimer = night ? 2.6 + Math.random() * 2.8 : 1.4 + Math.random() * 2.0;
}

export const sfx = {
  step(onSand, wet) { noiseBurst(0.085, wet ? 950 : onSand ? 1750 : 620, wet ? 0.17 : 0.10); },
  pick() { noiseBurst(0.11, 2500, 0.14); tone(540, 0.12, 0.05, "triangle", 1.35); },
  chop() { noiseBurst(0.16, 280, 0.52, "lowpass"); tone(135, 0.13, 0.20, "triangle", 0.55); },
  got() { tone(660, 0.14, 0.075, "sine"); tone(990, 0.22, 0.07, "sine", 1, 0.075); },
  deny() { tone(210, 0.18, 0.06, "square", 0.78); },
  fire() { noiseBurst(0.6, 480, 0.3, "lowpass"); tone(300, 0.5, 0.055, "sine", 2); },
  sizzle() { noiseBurst(0.45, 3600, 0.16, "highpass"); tone(580, 0.18, 0.05, "sine", 1.25, 0.12); },
  land() { noiseBurst(0.35, 380, 0.5, "lowpass"); tone(880, 0.6, 0.06, "sine", 0.5); },
  click() { tone(720, 0.045, 0.038, "triangle"); },
  chirp() { if (!ctx || muted) return; const f = 2200 + Math.random() * 1400; tone(f, 0.07, 0.025, "sine", 1.3); tone(f * 1.12, 0.07, 0.02, "sine", 1.2, 0.1); },
  sword() { noiseBurst(0.22, 3200, 0.22, "bandpass"); tone(920, 0.26, 0.095, "sawtooth", 1.8); tone(1380, 0.32, 0.065, "sine", 0.65, 0.04); },
  slash(combo = 1) {
    const pitch = combo === 3 ? 1.35 : combo === 2 ? 1.15 : 1.0;
    noiseBurst(combo === 3 ? 0.26 : 0.16, 2600 * pitch, combo === 3 ? 0.28 : 0.20, "bandpass", 1.1);
    tone(680 * pitch, combo === 3 ? 0.26 : 0.16, combo === 3 ? 0.11 : 0.07, "sawtooth", 1.75);
    if (combo === 3) tone(1180, 0.35, 0.07, "sine", 0.7, 0.04);
  },
  hit(heavy = false) {
    noiseBurst(heavy ? 0.18 : 0.11, heavy ? 220 : 380, heavy ? 0.45 : 0.32, "lowpass");
    tone(heavy ? 110 : 150, heavy ? 0.18 : 0.12, heavy ? 0.24 : 0.16, "triangle", 0.45);
    tone(heavy ? 880 : 640, 0.09, 0.07, "sine", 1.4, 0.01);
  },
  flute() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 0.07, "sine", 1.02, i * 0.09)); },
  drum() { tone(155, 0.28, 0.20, "triangle", 0.52); tone(240, 0.2, 0.10, "sine", 0.7, 0.1); tone(520, 0.35, 0.05, "sine", 1.2, 0.14); },
  magic() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.38, 0.065, "triangle", 1.12, i * 0.06)); },
  awaken() { [261.6, 329.6, 392.0, 523.3, 659.3, 784.0, 1046.5].forEach((f, i) => { tone(f, 0.55, 0.065, "triangle", 1.02, i * 0.075); }); },
};
