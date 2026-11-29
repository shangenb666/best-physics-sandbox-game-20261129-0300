// Tumbleworks world — the yard, the parts in it, and the rules of the game.
// The yard: a floor with a ditch to bridge, a ramp up to a raised platform, and
// a flag on the platform. The player spawns parts, links them with ropes, and
// drives a wheeled cart to the flag. The world owns no drawing and no input:
// it only holds bodies and answers what happened this step.

import { FIELD, DITCH, RAMP, PLATFORM, FLAG, GRAVITY, SCORE, STEP, WHEEL } from './config.js';
import { makeBody, makeRope, stepPhysics } from './physics.js';

let nextPartId = 1;

/** A tiny seeded RNG so the screenshot scenes play the same way every run. */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld() {
  const world = {
    bodies: [],
    statics: [],
    ropes: [],
    parts: [],
    gravity: GRAVITY.earth,
    gravityName: 'Earth',
    time: 0,
    partsUsed: 0,
    flagTaken: false,
    flagTime: 0,
    score: 0,
    towerPeak: 0,
    towerBest: 0,
    towerNow: 0,
    collapseNote: 0,
    collapseCount: 0,
    lastSnap: false,
    paused: false,
    started: false,
    events: [],
  };

  // Floor, left of the ditch.
  addStatic(world, { kind: 'box', x: DITCH.x0 / 2, y: FIELD.floorY + 40, w: DITCH.x0, h: 80, material: 'ground' });
  // Floor, right of the ditch, up to the ramp.
  addStatic(world, { kind: 'box', x: (DITCH.x1 + RAMP.x0) / 2, y: FIELD.floorY + 40, w: RAMP.x0 - DITCH.x1, h: 80, material: 'ground' });
  // Floor under the ramp and platform, and the ditch bottom.
  addStatic(world, { kind: 'box', x: (RAMP.x0 + FIELD.width) / 2, y: FIELD.floorY + 40, w: FIELD.width - RAMP.x0, h: 80, material: 'ground' });
  addStatic(world, { kind: 'box', x: (DITCH.x0 + DITCH.x1) / 2, y: DITCH.bottomY + 40, w: DITCH.x1 - DITCH.x0, h: 80, material: 'ground' });
  // The ramp: one rotated static plank from the floor to the platform.
  const rampLen = Math.hypot(RAMP.x1 - RAMP.x0, RAMP.y0 - RAMP.y1);
  const rampAngle = Math.atan2(RAMP.y1 - RAMP.y0, RAMP.x1 - RAMP.x0);
  addStatic(world, {
    kind: 'box',
    x: (RAMP.x0 + RAMP.x1) / 2,
    y: (RAMP.y0 + RAMP.y1) / 2,
    w: rampLen + 30,
    h: RAMP.thick,
    angle: rampAngle,
    material: 'ramp',
  });
  // The platform the flag stands on.
  addStatic(world, {
    kind: 'box',
    x: (PLATFORM.x0 + PLATFORM.x1) / 2,
    y: (PLATFORM.topY + PLATFORM.bottomY) / 2,
    w: PLATFORM.x1 - PLATFORM.x0,
    h: PLATFORM.bottomY - PLATFORM.topY,
    material: 'platform',
  });
  return world;
}

function addStatic(world, opts) {
  const body = makeBody({ ...opts, isStatic: true, friction: 0.85, restitution: 0.05 });
  world.statics.push(body);
  world.bodies.push(body);
  return body;
}

/** Spawn a part from a toolbar tool at (x, y) with an angle in radians. */
export function spawnPart(world, tool, x, y, angle) {
  const part = { id: nextPartId++, tool: tool.id };
  let body;
  if (tool.kind === 'box') {
    body = makeBody({
      kind: 'box', x, y, w: tool.w, h: tool.h, angle,
      density: tool.density, friction: 0.6, restitution: 0.08,
      material: tool.id === 'steel' ? 'steel' : tool.id === 'plank' ? 'plank' : 'wood',
    });
  } else if (tool.kind === 'circle') {
    body = makeBody({
      kind: 'circle', x, y, r: tool.r, angle,
      density: tool.density, friction: tool.wheel ? 0.9 : 0.45, restitution: tool.wheel ? 0.15 : 0.45,
      material: tool.wheel ? 'wheel' : 'ball', wheel: !!tool.wheel,
    });
    if (tool.wheel) {
      body.motorTorque = WHEEL.torque;
    }
  } else {
    return null;
  }
  part.body = body;
  world.parts.push(part);
  world.bodies.push(body);
  world.partsUsed += 1;
  world.started = true;
  world.events.push({ type: 'spawn', part: tool.id });
  return part;
}

/** Remove a part (and any rope tied to it) from the world. */
export function erasePart(world, part) {
  world.parts = world.parts.filter((p) => p !== part);
  world.bodies = world.bodies.filter((b) => b !== part.body);
  world.ropes = world.ropes.filter((r) => r.a !== part.body && r.b !== part.body);
  world.events.push({ type: 'erase', part: part.tool });
}

/** The part whose body contains the point (x, y), or null. */
export function partAt(world, x, y) {
  for (let i = world.parts.length - 1; i >= 0; i -= 1) {
    const body = world.parts[i].body;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r + 4) return world.parts[i];
    } else {
      const c = Math.cos(-body.angle);
      const s = Math.sin(-body.angle);
      const dx = x - body.x;
      const dy = y - body.y;
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= body.w / 2 + 4 && Math.abs(ly) <= body.h / 2 + 4) return world.parts[i];
    }
  }
  return null;
}

/** Tie two parts together with a rope between the two clicked points. */
export function tieRope(world, partA, ax, ay, partB, bx, by) {
  if (partA === partB) return null;
  const toLocal = (body, px, py) => {
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    return { x: (px - body.x) * c - (py - body.y) * s, y: (px - body.x) * s + (py - body.y) * c };
  };
  const la = toLocal(partA.body, ax, ay);
  const lb = toLocal(partB.body, bx, by);
  const rope = makeRope(partA.body, partB.body, la.x, la.y, lb.x, lb.y);
  world.ropes.push(rope);
  world.partsUsed += 1;
  world.events.push({ type: 'rope' });
  return rope;
}

/** Drop every part and rope; the yard itself stays. */
export function clearParts(world) {
  for (const part of world.parts) {
    world.bodies = world.bodies.filter((b) => b !== part.body);
  }
  world.parts = [];
  world.ropes = [];
  world.partsUsed = 0;
  world.time = 0;
  world.flagTaken = false;
  world.score = 0;
  world.towerPeak = 0;
  world.towerBest = 0;
  world.towerNow = 0;
  world.started = false;
  world.events.push({ type: 'clear' });
}

/** Switch between Earth and Moon gravity. */
export function toggleGravity(world) {
  if (world.gravity === GRAVITY.earth) {
    world.gravity = GRAVITY.moon;
    world.gravityName = 'Moon';
  } else {
    world.gravity = GRAVITY.earth;
    world.gravityName = 'Earth';
  }
  for (const body of world.bodies) {
    if (!body.isStatic) { body.vx = 0; body.vy = 0; body.angVel = 0; }
  }
  world.events.push({ type: 'gravity', name: world.gravityName });
}

/** Distance from the nearest part to the flag, in pixels. */
export function flagDistance(world) {
  let best = Infinity;
  for (const part of world.parts) {
    const d = Math.hypot(part.body.x - FLAG.x, part.body.y - (FLAG.y - FLAG.poleH / 2));
    if (d < best) best = d;
  }
  return best;
}

function computeScore(world) {
  const towerBonus = Math.min(SCORE.towerCap, Math.round(world.towerPeak * SCORE.towerPerPx));
  return Math.max(
    SCORE.floor,
    Math.round(SCORE.base - world.time * SCORE.perSecond - world.partsUsed * SCORE.perPart + towerBonus),
  );
}

/** The box a given box rests on, if one is right below it and overlapping. */
function boxBelow(world, part) {
  const body = part.body;
  const bottom = body.y + body.h / 2;
  let best = null;
  let bestGap = Infinity;
  for (const other of world.parts) {
    if (other === part || other.body.kind !== 'box') continue;
    if (Math.abs(other.body.angle) >= 0.25) continue;
    const top = other.body.y - other.body.h / 2;
    const gap = bottom - top;
    if (gap < -12 || gap > 12) continue;
    const overlap = Math.min(body.x + body.w / 2, other.body.x + other.body.w / 2)
      - Math.max(body.x - body.w / 2, other.body.x - other.body.w / 2);
    if (overlap < Math.min(body.w, other.body.w) * 0.5) continue;
    if (gap < bestGap) { best = other; bestGap = gap; }
  }
  return best;
}

/**
 * Tallest stack of near-upright boxes: for each box, add up the boxes it
 * rests on, down to the floor. A lone block counts its own height; a ball,
 * a wheel or a fallen (tilted) block counts for nothing.
 */
export function towerHeight(world) {
  let best = 0;
  for (const part of world.parts) {
    const body = part.body;
    if (body.kind !== 'box' || Math.abs(body.angle) >= 0.25) continue;
    let height = body.h;
    let current = part;
    for (let guard = 0; guard < 40; guard += 1) {
      const below = boxBelow(world, current);
      if (!below) break;
      height += below.body.h;
      current = below;
    }
    if (height > best) best = height;
  }
  return best;
}

/**
 * One fixed step of the game: run the physics, then check the flag, the tower
 * height and whether a tall tower just came down.
 */
export function stepWorld(world, dt, driving) {
  if (world.paused) return;
  for (const part of world.parts) {
    const body = part.body;
    if (body.wheel) {
      body.motorOn = driving;
      body.motorTarget = driving ? WHEEL.targetSpeed : 0;
    }
  }
  stepPhysics(world.bodies, world.ropes, dt, world.gravity);
  if (world.started && !world.flagTaken) world.time += dt;

  // Tower height: the tallest stack of near-upright boxes, counted by
  // walking down from each box to the box it rests on. Counting any part's
  // height instead would cry "collapse" whenever a ball or a cart block that
  // happened to be high up came back down — a dropped ball is not a tower.
  world.towerNow = towerHeight(world);
  if (world.towerNow > world.towerPeak) world.towerPeak = world.towerNow;
  // towerBest never drops: the HUD's "Best" is the tallest tower of the
  // yard, even after one has come down (towerPeak resets on a collapse so
  // the next tower's fall can be noticed too).
  if (world.towerNow > world.towerBest) world.towerBest = world.towerNow;

  // A tall tower that suddenly loses most of its height has come down.
  if (world.towerPeak > 170 && world.towerNow < world.towerPeak - 90) {
    world.collapseNote = 2.5;
    world.collapseCount += 1;
    world.towerPeak = world.towerNow;
    world.events.push({ type: 'collapse', height: Math.round(world.towerNow) });
  }
  if (world.collapseNote > 0) world.collapseNote -= dt;

  // Snapped ropes make a sound on the next frame.
  const snapped = world.ropes.some((r) => r.broken);
  world.ropes = world.ropes.filter((r) => !r.broken);
  if (snapped) {
    world.lastSnap = true;
    world.events.push({ type: 'snap' });
  }

  // The flag: any part close enough to the flag takes it.
  if (!world.flagTaken && world.parts.length > 0 && flagDistance(world) <= FLAG.catchR) {
    world.flagTaken = true;
    world.flagTime = world.time;
    world.score = computeScore(world);
    world.events.push({ type: 'flag', time: world.flagTime, score: world.score });
  }
}

/** Fresh world, as the game opens it: nothing spawned, timer at zero. */
export function resetWorld() {
  nextPartId = 1;
  return createWorld();
}

export { STEP };
