// The screenshot scenes behind ?shot=start|build|collapse|result. Each one
// builds a fresh world from the same scripted parts, then plays the real rules
// forward for a fixed number of steps, so the frame is what a short game
// really looks like and the same seed always gives the same frame. No clock
// and no Math.random are read here: the scenes are fully deterministic.

import { FIELD, TOOLS, STEP } from './config.js';
import { resetWorld, spawnPart, tieRope, stepWorld, mulberry32 } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_RESULT } from './render.js';

const START_SECONDS = 3;
const BUILD_SECONDS = 2;
const COLLAPSE_LIMIT_SECONDS = 12;
const RESULT_LIMIT_SECONDS = 25;

function tool(id) {
  return TOOLS.find((t) => t.id === id);
}

/** A two-wheeled cart: a plank over two motor wheels, with a block on top. */
function spawnCart(world, cx, floorTop) {
  const wheelY = floorTop - 29;
  spawnPart(world, tool('wheel'), cx - 55, wheelY, 0);
  spawnPart(world, tool('wheel'), cx + 55, wheelY, 0);
  spawnPart(world, tool('plank'), cx, wheelY - 34, 0);
  spawnPart(world, tool('wood'), cx, wheelY - 78, 0);
}

/** A straight stack of wood blocks, each nudged a little further sideways. */
function spawnTower(world, x, baseY, count, lean, rng) {
  for (let i = 0; i < count; i += 1) {
    const jitter = rng ? (rng() - 0.5) * 6 : 0;
    spawnPart(world, tool('wood'), x + lean * i + jitter, baseY - 31 - i * 62, 0);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any name that is not build, collapse or result is the title scene.
 */
export function stageShot(name, world) {
  const rng = mulberry32(20261129);
  if (name === 'build') {
    spawnTower(world, 250, FIELD.floorY, 4, 2, rng);
    spawnPart(world, tool('plank'), 505, FIELD.floorY - 8, 0);
    spawnPart(world, tool('plank'), 505, FIELD.floorY - 24, 0.03);
    spawnPart(world, tool('ball'), 420, 180, 0);
    spawnCart(world, 660, FIELD.floorY);
    for (let i = 0; i < BUILD_SECONDS / STEP; i += 1) {
      stepWorld(world, STEP, true);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'collapse') {
    spawnTower(world, 250, FIELD.floorY, 6, 9, rng);
    const ball = spawnPart(world, tool('steel'), 430, 300, 0);
    const top = world.parts[world.parts.length - 2];
    if (ball && top) tieRope(world, top, top.body.x, top.body.y, ball, ball.body.x, ball.body.y);
    for (let i = 0; i < COLLAPSE_LIMIT_SECONDS / STEP; i += 1) {
      stepWorld(world, STEP, false);
      if (world.collapseCount > 0) break;
    }
    // Let the fall develop a few more frames so the wreck is mid-air.
    for (let i = 0; i < 0.35 / STEP; i += 1) stepWorld(world, STEP, false);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'result') {
    spawnTower(world, 250, FIELD.floorY, 3, 2, rng);
    spawnCart(world, 660, FIELD.floorY);
    for (let i = 0; i < RESULT_LIMIT_SECONDS / STEP; i += 1) {
      stepWorld(world, STEP, true);
      if (world.flagTaken) break;
    }
    return { screen: SCREEN_RESULT, best: 0 };
  }

  // Title scene: a settled yard with a tower, a parked cart and a ball.
  spawnTower(world, 250, FIELD.floorY, 4, 2, rng);
  spawnPart(world, tool('plank'), 505, FIELD.floorY - 8, 0);
  spawnPart(world, tool('ball'), 350, FIELD.floorY - 27, 0);
  spawnCart(world, 660, FIELD.floorY);
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    stepWorld(world, STEP, false);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

export { resetWorld };
