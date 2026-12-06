// Tiny synthesized sound effects (no audio files).
let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() { if (ac()) { unlocked = true; syncMusic(); } }
export function setMuted(m) { muted = m; syncMusic(); }
export function isMuted() { return muted; }
let voice = true; // announcer lines ("Round 1", "Luta!")
export function setVoice(v) { voice = v; }
export function isVoice() { return voice; }

// ---------- Music ----------
// The menu theme (assets/music/menu.mp3, made in Suno) plays on the menu screens and fades out
// when a match starts. It streams from an <audio> element routed through Web Audio, so its
// volume also works on iOS. Browsers only allow sound after a click or key press (unlockAudio).
const MUSIC_VOL = 0.4;
const FADE_IN = 1.2, FADE_OUT = 0.6; // seconds
let unlocked = false, musicWant = false, musicEl = null, musicGain = null, musicStop = null;

export function setMusic(on) { musicWant = on; syncMusic(); }

function syncMusic() {
  const play = musicWant && !muted && unlocked && !document.hidden;
  const c = ctx;
  if (!c) return;
  if (play) {
    if (!musicEl) {
      musicEl = new Audio('assets/music/menu.mp3');
      musicEl.loop = true;
      musicGain = c.createGain();
      musicGain.gain.value = 0;
      c.createMediaElementSource(musicEl).connect(musicGain).connect(c.destination);
    }
    clearTimeout(musicStop);
    const g = musicGain.gain, t = c.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(MUSIC_VOL, t + FADE_IN);
    if (musicEl.paused) musicEl.play().catch(() => {});
  } else if (musicEl && !musicEl.paused) {
    const g = musicGain.gain, t = c.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + FADE_OUT);
    clearTimeout(musicStop);
    // Back on the menu after a match: the theme starts over.
    musicStop = setTimeout(() => { musicEl.pause(); if (!musicWant) musicEl.currentTime = 0; }, FADE_OUT * 1000 + 50);
  }
}
document.addEventListener('visibilitychange', syncMusic);

function noise(c, dur) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource();
  s.buffer = buf;
  return s;
}

function tone(c, type, f0, f1, dur, vol, when = 0) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  const t = c.currentTime + when;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur);
}

function burst(c, dur, vol, freq) {
  const n = noise(c, dur), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.value = vol;
  n.connect(f).connect(g).connect(c.destination);
  n.start();
}

// Recorded effects (assets/sfx/<set>-<n>.wav, see assets/sfx/CREDITOS.md): each set has a few
// takes played at random, and a volume. Until they load (or if they can't), the synthesized
// sound below plays instead.
const SAMPLE_SETS = {
  'soco-fraco': [3, 0.85], 'soco-forte': [2, 1], 'chute-fraco': [3, 0.85], 'chute-forte': [2, 1],
  vento: [4, 0.32], defesa: [1, 0.7], queda: [1, 0.75], pulo: [1, 0.3], agarrao: [1, 0.75],
};
const samples = new Map(); // set -> AudioBuffer[]
export function loadSamples() {
  const c = decodeCtx();
  if (!c) return;
  for (const [set, [n]] of Object.entries(SAMPLE_SETS)) {
    for (let i = 1; i <= n; i++) {
      fetch(`assets/sfx/${set}-${i}.wav`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((data) => new Promise((ok, fail) => c.decodeAudioData(data, ok, fail)))
        .then((buf) => { if (!samples.has(set)) samples.set(set, []); samples.get(set).push(buf); })
        .catch(() => {});
    }
  }
}
function playSample(c, set, rate = 1) {
  const list = samples.get(set);
  if (!list?.length) return false;
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = list[Math.floor(Math.random() * list.length)];
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08); // a little variety
  g.gain.value = SAMPLE_SETS[set][1];
  src.connect(g).connect(c.destination);
  src.start();
  return true;
}
// Game sound -> recorded set (hits pick punch or kick).
const SAMPLE_OF = { block: 'defesa', whoosh: 'vento', thud: 'queda', jump: 'pulo', grab: 'agarrao' };

// k: how many hits into a combo; each hit sounds a little higher. kick: a kick landed (not a punch).
export function sfx(name, k = 0, kick = false) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const up = 1 + 0.08 * Math.min(10, Math.max(0, k - 1));
  const set = name === 'hit' ? (kick ? 'chute-fraco' : 'soco-fraco') : name === 'heavy' ? (kick ? 'chute-forte' : 'soco-forte') : SAMPLE_OF[name];
  if (set && playSample(c, set, name === 'hit' || name === 'heavy' ? 1 + 0.025 * Math.min(8, Math.max(0, k - 1)) : 1)) return;
  switch (name) {
    case 'click': tone(c, 'square', 900, 500, 0.06, 0.12); burst(c, 0.05, 0.2, 5000); break;
    case 'grab': burst(c, 0.1, 0.12, 900); tone(c, 'square', 900, 500, 0.06, 0.12); break;
    case 'hit': burst(c, 0.12, 0.5, 2500 * up); tone(c, 'sine', 160 * up, 60 * up, 0.12, 0.5); break;
    case 'heavy': burst(c, 0.2, 0.7, 1800 * up); tone(c, 'sine', 120 * up, 40 * up, 0.22, 0.8); break;
    case 'launch': tone(c, 'triangle', 220, 1100, 0.35, 0.25); burst(c, 0.25, 0.25, 1500); break;
    case 'bounce': tone(c, 'sine', 140, 40, 0.3, 0.8); burst(c, 0.25, 0.5, 900); break;
    case 'block': tone(c, 'square', 900, 500, 0.06, 0.12); burst(c, 0.05, 0.2, 5000); break;
    case 'whoosh': burst(c, 0.1, 0.12, 900); break;
    case 'throw': tone(c, 'triangle', 300, 700, 0.15, 0.2); break;
    case 'splash': burst(c, 0.3, 0.35, 1200); for (let i = 0; i < 5; i++) tone(c, 'square', 600 + Math.random() * 900, 300, 0.05, 0.05, i * 0.04); break;
    case 'glug': for (let i = 0; i < 4; i++) tone(c, 'sine', 220, 110, 0.12, 0.35, i * 0.16); break;
    case 'power': tone(c, 'sawtooth', 200, 900, 0.5, 0.18); tone(c, 'square', 300, 1200, 0.5, 0.08); break;
    case 'ko': tone(c, 'sawtooth', 300, 40, 0.9, 0.35); burst(c, 0.5, 0.6, 800); break;
    case 'thud': tone(c, 'sine', 90, 35, 0.25, 0.6); break;
    case 'bell': tone(c, 'sine', 880, 870, 0.8, 0.25); tone(c, 'sine', 1320, 1300, 0.6, 0.1); break;
    case 'shot': burst(c, 0.14, 0.9, 3500); tone(c, 'square', 220, 45, 0.12, 0.35); break;
    case 'clank': tone(c, 'square', 1800, 1200, 0.08, 0.2); tone(c, 'triangle', 2600, 2000, 0.25, 0.12, 0.03); burst(c, 0.12, 0.3, 6000); break;
    case 'spin': tone(c, 'sawtooth', 400, 1400, 0.25, 0.06); break;
    case 'ring': for (let i = 0; i < 4; i++) tone(c, 'square', i % 2 ? 1320 : 1480, i % 2 ? 1320 : 1480, 0.08, 0.12, i * 0.1); break;
    case 'heal': tone(c, 'sine', 660, 990, 0.18, 0.18); tone(c, 'sine', 990, 1320, 0.14, 0.1, 0.06); break;
    case 'jump': tone(c, 'sine', 300, 600, 0.12, 0.12); break;
    // Distant thunder (the White House storm): a low rumble with a crack at the start.
    case 'thunder': burst(c, 0.25, 0.25, 2200); burst(c, 2.4, 0.35, 220); tone(c, 'sine', 60, 32, 1.8, 0.25, 0.05); break;
    default: break;
  }
}

// ---------- Announcer ----------
// Recorded lines (assets/voice/<key>.mp3, listed in assets/voice/voices.json) are always played
// when present; the other lines are said by the device's speech engine with the chosen voice.
// Every line goes through one queue, so two lines never talk over each other. The recorded files
// are decoded once: each gets a gain that brings its speech to the same loudness (TARGET_DB) and
// its real speech length (the silence at the end doesn't hold up the next line).
const STYLES = [
  { name: 'Locutor', pitch: 0.7, rate: 1.0 },
  { name: 'Grave', pitch: 0.35, rate: 0.9 },
  { name: 'Animado', pitch: 1.15, rate: 1.2 },
];
const TARGET_DB = -16;        // speech loudness every recorded line is brought to
const GAP = 120;              // ms of quiet between two lines
let voicePick = 0;            // index into voiceOptions()
let recorded = new Set();     // keys that have a recorded file
const clips = new Map();      // key -> HTMLAudioElement (fallback while/if decoding fails)
const voiceBufs = new Map();  // key -> { buf, gain, len (s of speech) }
let queue = [];               // lines waiting their turn
let busyUntil = 0;            // performance.now() when the line now playing ends
let pumpTimer = 0;
let playing = null;            // the recorded line now playing (to cut it short)

function decodeCtx() {
  if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
  return ctx;
}

// Loudness of the speech (50 ms windows above -40 dB), its end, and the file's peak.
function measure(buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, W = Math.round(sr * 0.05);
  let peak = 0, ss = 0, n = 0, last = 0;
  for (let i = 0; i + W <= d.length; i += W) {
    let s = 0;
    for (let j = i; j < i + W; j++) { s += d[j] * d[j]; const v = Math.abs(d[j]); if (v > peak) peak = v; }
    if (Math.sqrt(s / W) > 0.01) { ss += s; n += W; last = i + W; }
  }
  const speechDb = n ? 10 * Math.log10(ss / n) : TARGET_DB;
  const gain = Math.min(10 ** ((TARGET_DB - speechDb) / 20), 0.95 / Math.max(peak, 1e-4), 4);
  return { gain, len: Math.min(buf.duration, last / sr + 0.08) };
}

export function loadRecordedVoices() {
  fetch('assets/voice/voices.json').then((r) => (r.ok ? r.json() : [])).then((list) => {
    recorded = new Set(Array.isArray(list) ? list : []);
    const c = decodeCtx();
    for (const k of recorded) {
      const a = new Audio(`assets/voice/${k}.mp3`); a.preload = 'auto'; clips.set(k, a);
      if (!c) continue;
      fetch(`assets/voice/${k}.mp3`).then((r) => r.arrayBuffer())
        .then((data) => new Promise((ok, fail) => c.decodeAudioData(data, ok, fail)))
        .then((buf) => voiceBufs.set(k, { buf, ...measure(buf) }))
        .catch(() => {});
    }
  }).catch(() => {});
}

// Every choice the device offers: each Portuguese voice (or the default one) in each style.
export function voiceOptions() {
  const all = window.speechSynthesis?.getVoices?.() || [];
  let pt = all.filter((v) => /^pt/i.test(v.lang));
  pt.sort((a, b) => (/BR/i.test(b.lang) ? 1 : 0) - (/BR/i.test(a.lang) ? 1 : 0));
  if (!pt.length) pt = [null];
  const out = [];
  for (const v of pt.slice(0, 4)) for (const st of STYLES) out.push({ voice: v, ...st });
  return out;
}
export function setVoicePick(i) { voicePick = i; }
export function getVoicePick() { return voicePick; }
if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => {};

export const hasVoice = (key) => recorded.has(key);

// How long a line takes (s): the recorded file's speech, or a guess for the speech engine.
function lineLength(text, key) {
  if (key && recorded.has(key)) {
    const v = voiceBufs.get(key);
    if (v) return v.len;
    const a = clips.get(key);
    return Number.isFinite(a?.duration) && a.duration > 0 ? a.duration : 2.5;
  }
  return 0.5 + 0.075 * text.length;
}

// Queues a line. opts.wait: the longest it may wait for its turn (ms), else it is dropped.
// opts.endBy: a performance.now() time it must have finished by (else it is dropped), so a
// line between rounds never runs into "Round 2". opts.alt: { text, key } said instead when
// the line itself doesn't fit (a short line instead of a long one). opts.now: cut the line now
// playing and go first ("Luta!" exactly when the fight starts).
export function announce(text, key = null, opts = {}) {
  if (muted || !voice) return;
  if (!(key && recorded.has(key)) && !text) return;
  if (opts.now) { try { playing?.stop(); } catch { /* ended */ } playing = null; busyUntil = 0; }
  queue[opts.now ? 'unshift' : 'push']({ text, key, alt: opts.alt, at: performance.now(), wait: opts.wait ?? 2500, endBy: opts.endBy ?? Infinity });
  pump();
}
// Drops the lines still waiting (leaving a match).
export function clearVoices() { queue = []; }

function pump() {
  clearTimeout(pumpTimer);
  const now = performance.now();
  if (now < busyUntil) { if (queue.length) pumpTimer = setTimeout(pump, busyUntil - now + 5); return; }
  while (queue.length) {
    let it = queue.shift();
    if (now - it.at > it.wait) continue;
    while (it) {
      const len = lineLength(it.text, it.key) * 1000;
      const usable = (it.key && recorded.has(it.key)) || it.text;
      if (usable && now + len <= it.endBy) {
        busyUntil = now + len + GAP;
        speak(it);
        if (queue.length) pumpTimer = setTimeout(pump, busyUntil - now + 5);
        return;
      }
      it = it.alt && { ...it.alt, endBy: it.endBy };
    }
  }
}

function speak({ text, key }) {
  if (key && recorded.has(key)) {
    const v = voiceBufs.get(key), c = ctx;
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    if (v && c) {
      if (c.state === 'suspended') c.resume();
      const src = c.createBufferSource(), g = c.createGain();
      src.buffer = v.buf; g.gain.value = v.gain;
      src.connect(g).connect(c.destination);
      src.start();
      playing = src;
      return;
    }
    const a = clips.get(key) || new Audio(`assets/voice/${key}.mp3`);
    clips.set(key, a);
    try { a.currentTime = 0; a.volume = 1; a.play().catch(() => {}); } catch { /* not playable */ }
    return;
  }
  if (!window.speechSynthesis) return;
  try {
    const opts = voiceOptions();
    const st = opts[Math.min(voicePick, opts.length - 1)] || { ...STYLES[0], voice: null };
    const u = new SpeechSynthesisUtterance(text);
    u.lang = st.voice?.lang || 'pt-BR';
    if (st.voice) u.voice = st.voice;
    u.rate = st.rate; u.pitch = st.pitch; u.volume = 0.95;
    // The engine says when it is done: free the queue then (or at the guess, whichever first).
    u.onend = () => { busyUntil = Math.min(busyUntil, performance.now() + GAP); pump(); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch { /* speech not available */ }
}
