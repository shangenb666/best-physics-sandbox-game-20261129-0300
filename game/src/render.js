// Tumbleworks rendering — everything the player sees, drawn on one canvas.
// The scene is a sunny building yard: grass floor, a ditch, a wooden ramp, a
// stone platform with a red flag. Parts are drawn with weight: wood grain,
// steel rivets, a ball that squashes nothing but rolls true, wheels whose
// spokes turn with the body. The toolbar, HUD, title and result panels are
// drawn in the same pass so the screenshots show the whole game at a glance.

import { FIELD, DITCH, RAMP, PLATFORM, FLAG, TOOLS, PALETTE, FONT } from './config.js';
import { boxCorners } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULT = 'result';

/** Clouds drift slowly; the drift is a pure function of time, so shots repeat. */
function drawSky(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(1120, 96, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 96, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 340 + time * 12) % 1500) - 110;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 46, cy + 8, 40, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.floorY);
  ctx.quadraticCurveTo(220, 560, 480, FIELD.floorY);
  ctx.quadraticCurveTo(760, 590, 1000, FIELD.floorY);
  ctx.quadraticCurveTo(1160, 600, 1280, FIELD.floorY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, FIELD.floorY);
  ctx.quadraticCurveTo(320, 610, 640, FIELD.floorY);
  ctx.quadraticCurveTo(980, 620, 1280, FIELD.floorY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx) {
  // Dirt body under the grass line, with the ditch cut out of it.
  ctx.fillStyle = PALETTE.groundDirt;
  ctx.fillRect(0, FIELD.floorY, DITCH.x0, FIELD.height - FIELD.floorY);
  ctx.fillRect(DITCH.x1, FIELD.floorY, FIELD.width - DITCH.x1, FIELD.height - FIELD.floorY);
  ctx.fillStyle = PALETTE.groundDark;
  for (let x = 20; x < FIELD.width; x += 90) {
    if (x > DITCH.x0 - 20 && x < DITCH.x1) continue;
    ctx.beginPath();
    ctx.ellipse(x, FIELD.floorY + 38, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The ditch: dark walls and a floor of its own.
  ctx.fillStyle = PALETTE.ditchDark;
  ctx.fillRect(DITCH.x0, FIELD.floorY, DITCH.x1 - DITCH.x0, FIELD.height - FIELD.floorY);
  ctx.fillStyle = '#54401f';
  ctx.fillRect(DITCH.x0, FIELD.floorY, 10, FIELD.height - FIELD.floorY);
  ctx.fillRect(DITCH.x1 - 10, FIELD.floorY, 10, FIELD.height - FIELD.floorY);
  ctx.fillStyle = PALETTE.groundTop;
  ctx.fillRect(0, FIELD.floorY - 6, DITCH.x0, 12);
  ctx.fillRect(DITCH.x1, FIELD.floorY - 6, FIELD.width - DITCH.x1, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(0, FIELD.floorY - 6, DITCH.x0, 3);
  ctx.fillRect(DITCH.x1, FIELD.floorY - 6, FIELD.width - DITCH.x1, 3);
}

function drawRamp(ctx) {
  const len = Math.hypot(RAMP.x1 - RAMP.x0, RAMP.y0 - RAMP.y1);
  const angle = Math.atan2(RAMP.y1 - RAMP.y0, RAMP.x1 - RAMP.x0);
  ctx.save();
  ctx.translate((RAMP.x0 + RAMP.x1) / 2, (RAMP.y0 + RAMP.y1) / 2);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.rampWood;
  ctx.fillRect(-len / 2, -RAMP.thick / 2, len, RAMP.thick);
  ctx.fillStyle = PALETTE.rampEdge;
  ctx.fillRect(-len / 2, RAMP.thick / 2 - 4, len, 4);
  ctx.strokeStyle = 'rgba(90, 60, 20, 0.55)';
  ctx.lineWidth = 2;
  for (let d = -len / 2 + 24; d < len / 2; d += 34) {
    ctx.beginPath();
    ctx.moveTo(d, -RAMP.thick / 2 + 2);
    ctx.lineTo(d, RAMP.thick / 2 - 2);
    ctx.stroke();
  }
  ctx.restore();
  // Support posts under the high end of the ramp.
  ctx.fillStyle = PALETTE.rampEdge;
  ctx.fillRect(RAMP.x1 - 26, RAMP.y1 + 8, 12, FIELD.floorY - RAMP.y1 - 8);
  ctx.fillRect(RAMP.x1 - 58, RAMP.y1 + 22, 12, FIELD.floorY - RAMP.y1 - 22);
}

function drawPlatformAndFlag(ctx, time, flagTaken) {
  ctx.fillStyle = PALETTE.platformStone;
  ctx.fillRect(PLATFORM.x0, PLATFORM.topY, PLATFORM.x1 - PLATFORM.x0, PLATFORM.bottomY - PLATFORM.topY);
  ctx.fillStyle = PALETTE.platformDark;
  ctx.fillRect(PLATFORM.x0, PLATFORM.topY, PLATFORM.x1 - PLATFORM.x0, 8);
  ctx.strokeStyle = 'rgba(60, 66, 74, 0.5)';
  ctx.lineWidth = 2;
  for (let x = PLATFORM.x0 + 30; x < PLATFORM.x1; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, PLATFORM.topY + 10);
    ctx.lineTo(x, PLATFORM.bottomY);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(PLATFORM.x0, PLATFORM.topY);
  ctx.lineTo(PLATFORM.x1, PLATFORM.topY);
  ctx.stroke();

  // Flag pole and waving cloth; the cloth turns gold once the flag is taken.
  ctx.fillStyle = PALETTE.flagPole;
  ctx.fillRect(FLAG.x - 3, FLAG.y - FLAG.poleH, 6, FLAG.poleH);
  ctx.beginPath();
  ctx.arc(FLAG.x, FLAG.y - FLAG.poleH, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c94c';
  ctx.fill();
  const wave = Math.sin(time * 5) * 5;
  ctx.fillStyle = flagTaken ? '#f2c94c' : PALETTE.flagCloth;
  ctx.beginPath();
  ctx.moveTo(FLAG.x + 3, FLAG.y - FLAG.poleH);
  ctx.quadraticCurveTo(FLAG.x + 34, FLAG.y - FLAG.poleH + 4 + wave, FLAG.x + 62, FLAG.y - FLAG.poleH + 10);
  ctx.quadraticCurveTo(FLAG.x + 34, FLAG.y - FLAG.poleH + 20 + wave, FLAG.x + 3, FLAG.y - FLAG.poleH + 26);
  ctx.closePath();
  ctx.fill();
}

function drawWoodGrain(ctx, w, h) {
  ctx.strokeStyle = 'rgba(120, 75, 20, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 8, -h / 4);
  ctx.lineTo(w / 2 - 8, -h / 4);
  ctx.moveTo(-w / 2 + 8, h / 4);
  ctx.lineTo(w / 2 - 8, h / 4);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120, 75, 20, 0.5)';
  ctx.beginPath();
  ctx.arc(-w / 4, 0, 3, 0, Math.PI * 2);
  ctx.arc(w / 4, -h / 5, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawPart(ctx, part) {
  const body = part.body;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.kind === 'circle') {
    if (body.material === 'wheel') {
      ctx.fillStyle = PALETTE.wheelTire;
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, body.r - 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.wheelHub;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (body.r - 6), Math.sin(a) * (body.r - 6));
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.wheelHub;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(-8, -9, 4, 0, 0, body.r);
      grad.addColorStop(0, '#ff8a7a');
      grad.addColorStop(1, PALETTE.ball);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, -8, body.r * 0.45, Math.PI * 0.9, Math.PI * 1.6);
      ctx.stroke();
    }
  } else {
    const w = body.w;
    const h = body.h;
    if (body.material === 'steel') {
      const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      grad.addColorStop(0, '#d7dee7');
      grad.addColorStop(1, PALETTE.steelDark);
      ctx.fillStyle = grad;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = '#5d6772';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
      ctx.fillStyle = '#5d6772';
      for (const [rx, ry] of [[-w / 2 + 9, -h / 2 + 9], [w / 2 - 9, -h / 2 + 9], [-w / 2 + 9, h / 2 - 9], [w / 2 - 9, h / 2 - 9]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = body.material === 'plank' ? PALETTE.plank : PALETTE.wood;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = PALETTE.woodDark;
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
      drawWoodGrain(ctx, w, h);
    }
  }
  ctx.restore();
}

function drawRope(ctx, rope) {
  const anchor = (body, lx, ly) => {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
  };
  const a = anchor(rope.a, rope.ax, rope.ay);
  const b = anchor(rope.b, rope.bx, rope.by);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.06 + 4;
  ctx.strokeStyle = PALETTE.rope;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.stroke();
  ctx.fillStyle = '#8a7a52';
  ctx.beginPath();
  ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
  ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawGhost(ctx, ghost) {
  if (!ghost) return;
  const { tool, x, y, angle, valid } = ghost;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = valid ? PALETTE.good : PALETTE.bad;
  if (tool.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, tool.r, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.kind === 'box') {
    ctx.fillRect(-tool.w / 2, -tool.h / 2, tool.w, tool.h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = valid ? PALETTE.good : PALETTE.bad;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (tool.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, tool.r + 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tool.kind === 'box') {
    ctx.strokeRect(-tool.w / 2 - 3, -tool.h / 2 - 3, tool.w + 6, tool.h + 6);
  }
  ctx.restore();
}

function drawToolbar(ctx, selectedTool, ropePending) {
  const barH = 64;
  const y = FIELD.height - barH;
  ctx.fillStyle = PALETTE.toolbar;
  ctx.fillRect(0, y, FIELD.width, barH);
  ctx.fillStyle = PALETTE.toolbarHi;
  ctx.fillRect(0, y, FIELD.width, 2);
  const bw = 104;
  const gap = 10;
  const total = TOOLS.length * bw + (TOOLS.length - 1) * gap;
  let x = (FIELD.width - total) / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  TOOLS.forEach((tool) => {
    const selected = selectedTool === tool.id;
    ctx.fillStyle = selected ? '#4a5568' : '#31363f';
    ctx.strokeStyle = selected ? '#f2c94c' : '#4a5160';
    ctx.lineWidth = selected ? 3 : 1.5;
    roundRect(ctx, x, y + 8, bw, barH - 16, 8);
    ctx.fill();
    ctx.stroke();
    drawToolIcon(ctx, tool, x + bw / 2, y + 24);
    ctx.fillStyle = selected ? '#ffffff' : PALETTE.muted;
    ctx.font = '11px ' + FONT;
    ctx.fillText(`${tool.label}  ${tool.key}`, x + bw / 2, y + 48);
    x += bw + gap;
  });
  if (ropePending) {
    ctx.fillStyle = '#f2c94c';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('Rope: first end tied — click a second part', 16, y - 12);
  }
  ctx.textAlign = 'left';
}

function drawToolIcon(ctx, tool, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (tool.id === 'wood') {
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(-16, -12, 32, 24);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -12, 32, 24);
  } else if (tool.id === 'steel') {
    ctx.fillStyle = PALETTE.steel;
    ctx.fillRect(-16, -12, 32, 24);
    ctx.strokeStyle = PALETTE.steelDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -12, 32, 24);
  } else if (tool.id === 'plank') {
    ctx.fillStyle = PALETTE.plank;
    ctx.fillRect(-24, -5, 48, 10);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(-24, -5, 48, 10);
  } else if (tool.id === 'ball') {
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.id === 'wheel') {
    ctx.fillStyle = PALETTE.wheelTire;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.id === 'rope') {
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.quadraticCurveTo(0, -12, 20, 8);
    ctx.stroke();
  } else if (tool.id === 'eraser') {
    ctx.fillStyle = '#f2f4f7';
    ctx.save();
    ctx.rotate(-0.5);
    ctx.fillRect(-14, -8, 28, 16);
    ctx.restore();
    ctx.fillStyle = '#e5534b';
    ctx.fillRect(-14, 4, 28, 6);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHud(ctx, world, best) {
  ctx.fillStyle = 'rgba(20, 24, 32, 0.72)';
  roundRect(ctx, 12, 12, 330, 92, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 19px ' + FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Parts  ${world.parts.length}`, 26, 38);
  ctx.fillText(`Time  ${world.time.toFixed(1)}s`, 26, 64);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px ' + FONT;
  ctx.fillText(`Tower  ${Math.round(world.towerNow)} px   Best ${Math.round(world.towerBest)} px`, 26, 88);

  ctx.fillStyle = 'rgba(20, 24, 32, 0.72)';
  roundRect(ctx, FIELD.width - 268, 12, 256, 92, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 17px ' + FONT;
  ctx.fillText(`Gravity: ${world.gravityName}`, FIELD.width - 252, 38);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px ' + FONT;
  const dist = world.parts.length === 0 ? null : Math.round(world.flagTaken ? 0 : Math.max(0, FLAG.x - Math.max(...world.parts.map((p) => p.body.x))));
  ctx.fillText(world.flagTaken ? 'Flag taken!' : `Flag: ${dist === null ? '—' : `${dist} px to go`}`, FIELD.width - 252, 64);
  ctx.fillText(`Best score: ${best}`, FIELD.width - 252, 88);

  if (world.collapseNote > 0) {
    ctx.globalAlpha = Math.min(1, world.collapseNote);
    ctx.fillStyle = '#ff7a6b';
    ctx.font = 'bold 26px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('The tower came down!', FIELD.width / 2, 150);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8);
    ctx.font = '18px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to carry on', FIELD.width / 2, FIELD.height / 2 + 28);
    ctx.textAlign = 'left';
  }
}

function drawTitle(ctx, best) {
  ctx.fillStyle = 'rgba(12, 16, 24, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px ' + FONT;
  ctx.fillText('TUMBLEWORKS', FIELD.width / 2, 218);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 30px ' + FONT;
  ctx.fillText('Build it. Bridge it. Drive it to the flag.', FIELD.width / 2, 268);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px ' + FONT;
  ctx.fillText('Pick a part below, click to place it, drag parts to move them.', FIELD.width / 2, 330);
  ctx.fillText('Rope ties two parts together  •  Hold SPACE to drive the wheels', FIELD.width / 2, 362);
  ctx.fillText('R rotates  •  G switches gravity  •  P pauses  •  C clears the yard', FIELD.width / 2, 394);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText('Click anywhere to start', FIELD.width / 2, 452);
  if (best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText(`Best score: ${best}`, FIELD.width / 2, 492);
  }
  ctx.textAlign = 'left';
}

function drawResult(ctx, world, best) {
  ctx.fillStyle = 'rgba(12, 16, 24, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, FIELD.width / 2 - 260, 150, 520, 330, 16);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94c';
  ctx.font = 'bold 52px ' + FONT;
  ctx.fillText('FLAG TAKEN!', FIELD.width / 2, 228);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px ' + FONT;
  ctx.fillText(`Time   ${world.flagTime.toFixed(1)}s`, FIELD.width / 2, 292);
  ctx.fillText(`Parts used   ${world.partsUsed}`, FIELD.width / 2, 330);
  ctx.fillText(`Tallest tower   ${Math.round(world.towerBest)} px`, FIELD.width / 2, 368);
  ctx.fillStyle = '#7ed491';
  ctx.font = 'bold 34px ' + FONT;
  ctx.fillText(`Score   ${world.score}`, FIELD.width / 2, 424);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '18px ' + FONT;
  ctx.fillText(`Best score: ${Math.max(best, world.score)}   •   Press R to build again`, FIELD.width / 2, 458);
  ctx.textAlign = 'left';
}

/** Draw one frame: the yard, the parts, the toolbar, the HUD and any panel. */
export function render(ctx, world, ui) {
  const time = ui.time;
  drawSky(ctx, time);
  drawGround(ctx);
  drawRamp(ctx);
  drawPlatformAndFlag(ctx, time, world.flagTaken);
  for (const rope of world.ropes) drawRope(ctx, rope);
  for (const part of world.parts) drawPart(ctx, part);
  if (ui.screen === SCREEN_PLAY) drawGhost(ctx, ui.ghost);
  drawToolbar(ctx, ui.selectedTool, ui.ropePending);
  drawHud(ctx, world, ui.best);
  if (ui.screen === SCREEN_TITLE) drawTitle(ctx, ui.best);
  if (ui.screen === SCREEN_RESULT) drawResult(ctx, world, ui.best);
  if (ui.dragHint) {
    ctx.fillStyle = 'rgba(242, 201, 76, 0.95)';
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(ui.dragHint, 16, FIELD.height - 78);
  }
}

export { boxCorners };
