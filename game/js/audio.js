/* 简易 Web Audio 环境与音效。默认关闭，需用户打开后才建上下文。 */
(function (root) {
  "use strict";

  var PREF = "baxian-luodao-sfx";
  var enabled = false;
  var ctx = null;
  var master = null;
  var ambGain = null;
  var sfxGain = null;
  var ambNodes = [];
  var started = false;

  try {
    enabled = localStorage.getItem(PREF) === "1";
  } catch (e) {}

  function ac() {
    if (ctx) return ctx;
    var C = root.AudioContext || root.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    ambGain = ctx.createGain();
    ambGain.gain.value = 0.22;
    ambGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(master);
    return ctx;
  }

  function resume() {
    var c = ac();
    if (c && c.state === "suspended") c.resume();
  }

  function noiseBuffer(seconds) {
    var c = ac();
    var n = Math.floor(c.sampleRate * seconds);
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function stopAmb() {
    ambNodes.forEach(function (n) {
      try { n.stop(); } catch (e) {}
      try { n.disconnect(); } catch (e) {}
    });
    ambNodes = [];
  }

  function filterNoise(type, freq, q, gainVal) {
    var c = ac();
    var src = c.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    var f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q) f.Q.value = q;
    var g = c.createGain();
    g.gain.value = gainVal;
    src.connect(f);
    f.connect(g);
    g.connect(ambGain);
    src.start();
    ambNodes.push(src);
    return { src: src, filter: f, gain: g };
  }

  function setAmbient(opts) {
    opts = opts || {};
    if (!enabled || !started) return;
    if (!ac()) return;
    stopAmb();
    if (opts.sea) filterNoise("lowpass", 500, 0.7, 0.45);
    if (opts.sea) filterNoise("bandpass", 280, 0.6, 0.25);
    if (opts.forest) filterNoise("bandpass", 900, 0.8, 0.12);
    if (opts.wind || opts.storm) filterNoise("highpass", 800, 0.5, opts.storm ? 0.28 : 0.1);
    if (opts.storm) filterNoise("lowpass", 400, 0.8, 0.35);
    if (opts.fire) {
      var fire = filterNoise("bandpass", 700, 0.9, 0.18);
      if (fire && fire.filter && ctx) {
        fire.filter.frequency.setValueAtTime(700, ctx.currentTime);
      }
    }
  }

  function envGain(t, a, d, v) {
    var c = ac();
    var g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.001, t + a + d);
    g.connect(sfxGain);
    return g;
  }

  function play(name) {
    if (!enabled || !started) return;
    var c = ac();
    if (!c) return;
    resume();
    var t = c.currentTime;
    if (name === "click") {
      var o = c.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(880, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
      o.connect(envGain(t, 0.005, 0.07, 0.15));
      o.start(t); o.stop(t + 0.1);
    } else if (name === "chop") {
      var src = c.createBufferSource();
      src.buffer = noiseBuffer(0.25);
      var f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 400;
      src.connect(f);
      f.connect(envGain(t, 0.005, 0.16, 0.7));
      src.start(t); src.stop(t + 0.2);
    } else if (name === "pickup") {
      var o2 = c.createOscillator();
      o2.type = "sine";
      o2.frequency.setValueAtTime(660, t);
      o2.frequency.exponentialRampToValueAtTime(990, t + 0.12);
      o2.connect(envGain(t, 0.01, 0.14, 0.2));
      o2.start(t); o2.stop(t + 0.16);
    } else if (name === "build") {
      var o3 = c.createOscillator();
      o3.type = "triangle";
      o3.frequency.setValueAtTime(220, t);
      o3.frequency.exponentialRampToValueAtTime(440, t + 0.25);
      o3.connect(envGain(t, 0.02, 0.3, 0.22));
      o3.start(t); o3.stop(t + 0.35);
    } else if (name === "sleep") {
      var o4 = c.createOscillator();
      o4.type = "sine";
      o4.frequency.setValueAtTime(330, t);
      o4.frequency.exponentialRampToValueAtTime(196, t + 0.5);
      o4.connect(envGain(t, 0.05, 0.55, 0.18));
      o4.start(t); o4.stop(t + 0.6);
    } else if (name === "warn") {
      var o5 = c.createOscillator();
      o5.type = "square";
      o5.frequency.setValueAtTime(240, t);
      o5.connect(envGain(t, 0.01, 0.2, 0.08));
      o5.start(t); o5.stop(t + 0.22);
    } else if (name === "death") {
      var o6 = c.createOscillator();
      o6.type = "sawtooth";
      o6.frequency.setValueAtTime(196, t);
      o6.frequency.exponentialRampToValueAtTime(80, t + 0.8);
      o6.connect(envGain(t, 0.02, 0.9, 0.18));
      o6.start(t); o6.stop(t + 1);
    } else if (name === "victory") {
      [523, 659, 784].forEach(function (f, i) {
        var o7 = c.createOscillator();
        o7.type = "triangle";
        o7.frequency.value = f;
        o7.connect(envGain(t + i * 0.12, 0.01, 0.35, 0.16));
        o7.start(t + i * 0.12);
        o7.stop(t + i * 0.12 + 0.4);
      });
    }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(PREF, enabled ? "1" : "0"); } catch (e) {}
    if (enabled) {
      started = true;
      resume();
    } else {
      stopAmb();
    }
    return enabled;
  }

  function isEnabled() { return enabled; }

  function unlock() {
    if (!enabled) return;
    started = true;
    resume();
  }

  root.BaxianAudio = {
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    setAmbient: setAmbient,
    play: play,
    unlock: unlock,
  };
})(typeof self !== "undefined" ? self : this);
