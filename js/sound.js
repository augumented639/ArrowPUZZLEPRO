/**
 * Arrow Escape — Lightweight Procedural Web Audio Engine
 * Zero external audio files required; respects mute settings and browser
 * autoplay policies cleanly.
 */
(function (global) {
  'use strict';

  var ctx = null;
  var sfxEnabled = true;
  var musicEnabled = false;
  var musicTimer = null;
  var musicStep = 0;
  var musicGain = null;

  // Soft pentatonic progression (C major / A minor calm minimalist texture)
  var CHORDS = [
    [261.63, 329.63, 392.0, 523.25],
    [220.0, 261.63, 329.63, 440.0],
    [174.61, 220.0, 261.63, 349.23],
    [196.0, 246.94, 293.66, 392.0],
  ];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch (_) {
      return null;
    }
    return ctx;
  }

  function unlock() {
    var c = ensureContext();
    if (c && musicEnabled && !musicTimer) {
      startMusic();
    }
  }

  function playTone(opts) {
    if (!sfxEnabled) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);
    }

    var peak = opts.volume || 0.12;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  function click() {
    playTone({ type: 'triangle', freq: 520, freqEnd: 410, duration: 0.055, volume: 0.07 });
  }

  function slide(comboIndex) {
    var step = Math.min(comboIndex || 0, 10);
    var base = 360 * Math.pow(1.06, step);
    var jitter = 0.98 + Math.random() * 0.04;
    playTone({ type: 'sine', freq: base * jitter, freqEnd: base * 1.48 * jitter, duration: 0.13, volume: 0.11 });
    playTone({ type: 'triangle', freq: base * 1.5, freqEnd: base * 2.0, duration: 0.08, volume: 0.045, delay: 0.02 });
  }

  function blocked() {
    playTone({ type: 'sawtooth', freq: 165, freqEnd: 108, duration: 0.14, volume: 0.06 });
    playTone({ type: 'triangle', freq: 120, freqEnd: 92, duration: 0.16, volume: 0.07, delay: 0.02 });
  }

  function undo() {
    playTone({ type: 'sine', freq: 440, freqEnd: 310, duration: 0.09, volume: 0.08 });
  }

  function hint() {
    playTone({ type: 'sine', freq: 587.33, duration: 0.12, volume: 0.08 });
    playTone({ type: 'sine', freq: 880.0, duration: 0.18, volume: 0.07, delay: 0.07 });
  }

  function win() {
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'triangle',
        freq: notes[i],
        duration: i === notes.length - 1 ? 0.42 : 0.2,
        volume: 0.1,
        delay: i * 0.075,
      });
    }
  }

  function lose() {
    var notes = [329.63, 277.18, 220.0];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'triangle',
        freq: notes[i],
        freqEnd: notes[i] * 0.92,
        duration: 0.26,
        volume: 0.09,
        delay: i * 0.12,
      });
    }
  }

  function scheduleMusicNote() {
    if (!musicEnabled || !ctx || ctx.state !== 'running') return;
    if (!musicGain) {
      musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(0.032, ctx.currentTime);
      musicGain.connect(ctx.destination);
    }

    var chord = CHORDS[Math.floor(musicStep / 4) % CHORDS.length];
    var noteFreq = chord[musicStep % chord.length];
    var now = ctx.currentTime;

    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(noteFreq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(1.0, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    osc.connect(env);
    env.connect(musicGain);
    osc.start(now);
    osc.stop(now + 1.4);

    musicStep++;
  }

  function startMusic() {
    if (!musicEnabled) return;
    var c = ensureContext();
    if (!c) return;
    if (musicTimer) return;
    scheduleMusicNote();
    musicTimer = global.setInterval(scheduleMusicNote, 680);
  }

  function stopMusic() {
    if (musicTimer) {
      global.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function setSfx(enabled) {
    sfxEnabled = Boolean(enabled);
  }

  function setMusic(enabled) {
    musicEnabled = Boolean(enabled);
    if (musicEnabled) {
      startMusic();
    } else {
      stopMusic();
    }
  }

  function pauseMusic() {
    stopMusic();
  }

  function resumeMusic() {
    if (musicEnabled) startMusic();
  }

  var ns = global.ArrowEscape || (global.ArrowEscape = {});
  ns.Sound = {
    unlock: unlock,
    click: click,
    slide: slide,
    blocked: blocked,
    undo: undo,
    hint: hint,
    win: win,
    lose: lose,
    setSfx: setSfx,
    setMusic: setMusic,
    pauseMusic: pauseMusic,
    resumeMusic: resumeMusic,
    isSfxEnabled: function () { return sfxEnabled; },
    isMusicEnabled: function () { return musicEnabled; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
