// Tumbleworks boot — the page's entry point. In normal play it runs the
// interactive loop: a fixed-step simulation under requestAnimationFrame, with
// the canvas scaled to the window. With ?shot=start|build|collapse|result in
// the URL it stages one deterministic screenshot scene, draws a single frame
// and stops, so the screenshot tool always sees the same picture.

import { FIELD, STEP, BEST_KEY } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_RESULT } from './render.js';
import { createInput, toField, press, move, release, keyDown, keyUp, currentGhost } from './input.js';
import { createAudio, playSound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = createWorld();
const input = createInput();
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) ?? 0) || 0;
} catch {
  best = 0;
}
let time = 0;
let lastFrame = performance.now();
let accumulator = 0;

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = Math.round(FIELD.width * scale);
  canvas.height = Math.round(FIELD.height * scale);
}

function ui() {
  return {
    time,
    screen,
    best,
    selectedTool: input.selectedTool,
    ghost: screen === SCREEN_PLAY ? currentGhost(input, world) : null,
    ropePending: !!input.ropeFirst,
    dragHint: time < input.hintUntil ? input.hint : '',
  };
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.fillStyle = '#11141b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  render(ctx, world, ui());
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function onSound(name) {
  playSound(audio, name);
}

function drainEvents() {
  const events = world.events;
  world.events = [];
  for (const event of events) {
    if (event.type === 'flag') {
      playSound(audio, 'flag');
      screen = SCREEN_RESULT;
      if (world.score > best) {
        best = world.score;
        try { window.localStorage.setItem(BEST_KEY, String(best)); } catch { /* best score is a nicety */ }
      }
      announce(`Flag taken! Score ${world.score}.`);
    } else if (event.type === 'collapse') {
      playSound(audio, 'thud');
    } else if (event.type === 'snap') {
      playSound(audio, 'snap');
    }
  }
}

function frame(now) {
  const elapsed = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  time += elapsed;
  if (!world.paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepWorld(world, STEP, input.driving);
      accumulator -= STEP;
    }
  }
  drainEvents();
  draw();
  requestAnimationFrame(frame);
}

function bindInput() {
  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(canvas, event.clientX, event.clientY);
    if (screen === SCREEN_TITLE) {
      screen = SCREEN_PLAY;
      announce('Building. Pick a part and click to place it.');
      return;
    }
    if (screen === SCREEN_RESULT) return;
    press(input, world, p.x, p.y, time, onSound);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(canvas, event.clientX, event.clientY);
    move(input, p.x, p.y);
  });
  window.addEventListener('pointerup', () => release(input));
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') event.preventDefault();
    if (screen === SCREEN_TITLE && (event.key === 'Enter' || event.key === ' ')) {
      screen = SCREEN_PLAY;
      return;
    }
    const action = keyDown(input, world, event.key, time, onSound);
    if (action === 'start') screen = SCREEN_PLAY;
    if (action === 'title') screen = SCREEN_TITLE;
    if (action === 'restart') screen = SCREEN_PLAY;
    if (event.key === 'r' || event.key === 'R') {
      if (screen === SCREEN_RESULT) screen = SCREEN_PLAY;
    }
  });
  window.addEventListener('keyup', (event) => keyUp(input, event.key));
  window.addEventListener('resize', () => {
    resize();
    draw();
  });
}

if (shotName) {
  // Screenshot mode: stage the scene, draw one frame, and stop. The scene
  // uses no clock and no randomness, so the picture is the same every run.
  resize();
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  best = staged.best;
  time = 0;
  draw();
  window.__shotReady = true;
  document.title = `Tumbleworks — ${shotName}`;
} else {
  resize();
  bindInput();
  draw();
  // Debug handle for play-testing: the live world and input state.
  window.__tumbleworks = { world, input };
  requestAnimationFrame(frame);
}
