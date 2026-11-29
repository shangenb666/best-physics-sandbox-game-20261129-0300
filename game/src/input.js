// Tumbleworks input — mouse and keyboard, translated into game actions.
// The toolbar lives at the bottom of the field; a click there picks a tool.
// Anywhere else a click places the ghost part, ties a rope end, erases a part,
// or grabs a part to drag it. Keys: 1-7 tools, R rotate, SPACE drive,
// G gravity, P pause, C clear, Esc back to the title.

import { FIELD, TOOLS } from './config.js';
import { spawnPart, partAt, erasePart, tieRope, toggleGravity, clearParts } from './world.js';

const TOOLBAR_TOP = FIELD.height - 64;

export function createInput() {
  return {
    mouse: { x: 0, y: 0, down: false },
    selectedTool: 'wood',
    ghostAngle: 0,
    ropeFirst: null,
    dragging: null,
    dragOffset: { x: 0, y: 0 },
    driving: false,
    hint: '',
    hintUntil: 0,
  };
}

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

/** Convert a canvas pixel into field coordinates (the field is scaled to fit). */
export function toField(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const ox = (rect.width - FIELD.width * scale) / 2;
  const oy = (rect.height - FIELD.height * scale) / 2;
  return {
    x: (clientX - rect.left - ox) / scale,
    y: (clientY - rect.top - oy) / scale,
  };
}

/** Is the ghost's spot a legal place to spawn? Inside the field, above the toolbar. */
export function ghostValid(world, tool, x, y) {
  if (tool.kind === 'rope' || tool.kind === 'eraser') return true;
  if (x < 20 || x > FIELD.width - 20 || y < 20 || y > TOOLBAR_TOP - 10) return false;
  const half = tool.kind === 'circle' ? tool.r : Math.max(tool.w, tool.h) / 2;
  if (y + half > FIELD.floorY + 4 && x > 380 && x < 640) {
    // Spawning inside the ditch floor is allowed, but not inside its walls.
    if (y < FIELD.floorY - 10) return false;
  }
  return true;
}

/** The ghost preview for the current tool at the mouse. */
export function currentGhost(input, world) {
  const tool = toolById(input.selectedTool);
  if (tool.kind === 'rope' || tool.kind === 'eraser') return null;
  return {
    tool,
    x: input.mouse.x,
    y: input.mouse.y,
    angle: input.ghostAngle,
    valid: ghostValid(world, tool, input.mouse.x, input.mouse.y),
  };
}

function showHint(input, text, seconds, now) {
  input.hint = text;
  input.hintUntil = now + seconds;
}

/** A mouse press: toolbar pick, rope end, eraser, drag grab, or spawn. */
export function press(input, world, x, y, now, onSound) {
  input.mouse.x = x;
  input.mouse.y = y;
  input.mouse.down = true;
  if (y >= TOOLBAR_TOP) {
    const bw = 104;
    const gap = 10;
    const total = TOOLS.length * bw + (TOOLS.length - 1) * gap;
    let bx = (FIELD.width - total) / 2;
    for (const tool of TOOLS) {
      if (x >= bx && x <= bx + bw) {
        input.selectedTool = tool.id;
        input.ropeFirst = null;
        input.ghostAngle = 0;
        onSound('click');
        return;
      }
      bx += bw + gap;
    }
    return;
  }
  const tool = toolById(input.selectedTool);
  if (tool.kind === 'eraser') {
    const part = partAt(world, x, y);
    if (part) {
      erasePart(world, part);
      onSound('erase');
    }
    return;
  }
  if (tool.kind === 'rope') {
    const part = partAt(world, x, y);
    if (!part) return;
    if (!input.ropeFirst) {
      input.ropeFirst = { part, x, y };
      showHint(input, 'Rope: first end tied — click a second part', 3, now);
      onSound('click');
    } else if (input.ropeFirst.part !== part) {
      tieRope(world, input.ropeFirst.part, input.ropeFirst.x, input.ropeFirst.y, part, x, y);
      input.ropeFirst = null;
      showHint(input, 'Rope tied!', 1.5, now);
      onSound('rope');
    } else {
      input.ropeFirst = null;
    }
    return;
  }
  // Grabbing a part drags it; empty space spawns the ghost part.
  const part = partAt(world, x, y);
  if (part) {
    input.dragging = part;
    input.dragOffset = { x: part.body.x - x, y: part.body.y - y };
    onSound('grab');
    return;
  }
  if (!ghostValid(world, tool, x, y)) {
    showHint(input, 'No room there — try open ground', 1.5, now);
    return;
  }
  const placed = spawnPart(world, tool, x, y, input.ghostAngle);
  if (placed) onSound('place');
}

export function move(input, x, y) {
  input.mouse.x = x;
  input.mouse.y = y;
  if (input.dragging) {
    const body = input.dragging.body;
    body.x = x + input.dragOffset.x;
    body.y = y + input.dragOffset.y;
    body.vx = 0;
    body.vy = 0;
    body.angVel = 0;
    body.sleeping = false;
  }
}

export function release(input) {
  input.mouse.down = false;
  input.dragging = null;
}

/** A key press. Returns 'start' when the title screen should dismiss. */
export function keyDown(input, world, key, now, onSound) {
  if (key === ' ') {
    input.driving = true;
    return null;
  }
  const tool = TOOLS.find((t) => t.key === key);
  if (tool) {
    input.selectedTool = tool.id;
    input.ropeFirst = null;
    input.ghostAngle = 0;
    onSound('click');
    return null;
  }
  if (key === 'r' || key === 'R') {
    if (world.flagTaken) {
      clearParts(world);
      return 'restart';
    }
    input.ghostAngle += Math.PI / 12;
    return null;
  }
  if (key === 'g' || key === 'G') {
    toggleGravity(world);
    showHint(input, `Gravity: ${world.gravityName}`, 1.5, now);
    onSound('click');
    return null;
  }
  if (key === 'p' || key === 'P') {
    world.paused = !world.paused;
    return null;
  }
  if (key === 'c' || key === 'C') {
    clearParts(world);
    showHint(input, 'Yard cleared', 1.5, now);
    return null;
  }
  if (key === 'Escape') {
    input.ropeFirst = null;
    input.dragging = null;
    return 'title';
  }
  if (key === 'Enter') return 'start';
  return null;
}

export function keyUp(input, key) {
  if (key === ' ') input.driving = false;
}
