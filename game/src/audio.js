// Tumbleworks audio — every sound is synthesised with WebAudio, no files.
// A soft click for the toolbar, a wooden knock for placing a part, a low thud
// when a tower falls, a twang when a rope snaps, and a little fanfare for the
// flag. The context is created on the first user gesture; screenshot runs
// never create one, so they stay silent and deterministic.

export function createAudio() {
  return { ctx: null, enabled: true };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
  } catch {
    return null;
  }
  return audio.ctx;
}

function tone(audio, freq, dur, type, vol, slideTo) {
  const ctx = ensure(audio);
  if (!ctx || !audio.enabled) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

function noise(audio, dur, vol, cutoff) {
  const ctx = ensure(audio);
  if (!ctx || !audio.enabled) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
}

/** Play a named game sound. Unknown names are ignored. */
export function playSound(audio, name) {
  if (!audio.enabled) return;
  switch (name) {
    case 'click':
      tone(audio, 660, 0.06, 'sine', 0.12);
      break;
    case 'place':
      tone(audio, 190, 0.09, 'triangle', 0.25, 120);
      noise(audio, 0.05, 0.1, 900);
      break;
    case 'grab':
      tone(audio, 320, 0.05, 'sine', 0.1);
      break;
    case 'erase':
      tone(audio, 420, 0.12, 'sawtooth', 0.08, 140);
      break;
    case 'rope':
      tone(audio, 520, 0.1, 'triangle', 0.15, 780);
      break;
    case 'snap':
      noise(audio, 0.12, 0.3, 2400);
      tone(audio, 180, 0.1, 'square', 0.1, 90);
      break;
    case 'thud':
      noise(audio, 0.22, 0.35, 320);
      tone(audio, 75, 0.2, 'sine', 0.3, 45);
      break;
    case 'flag':
      tone(audio, 523, 0.12, 'triangle', 0.2);
      setTimeout(() => tone(audio, 659, 0.12, 'triangle', 0.2), 110);
      setTimeout(() => tone(audio, 784, 0.22, 'triangle', 0.22), 220);
      setTimeout(() => tone(audio, 1047, 0.3, 'triangle', 0.2), 340);
      break;
    default:
      break;
  }
}
