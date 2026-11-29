// Tumbleworks physics — a small 2D rigid-body engine written for this game.
// Bodies are circles or boxes. Contacts are solved with sequential impulses
// (normal impulse with restitution, Coulomb friction) plus positional correction,
// and the whole contact pass runs 8 times a step so tall stacks relax instead of
// sagging and toppling on their own. A flat face gets two contact points, one
// per corner, so the push spreads across the face and a stack a few pixels
// off-centre gets a restoring twist instead of wobbling over. Ropes are
// distance constraints that pull only when stretched and snap when pulled too
// far. Nothing here reads the clock or any random source: given the same bodies
// and the same steps, a run repeats.

import { SOLVER, ROPE } from './config.js';

let nextId = 1;

/** A dynamic or static rigid body. Static bodies have invMass 0 and never move. */
export function makeBody(opts) {
  const area = opts.kind === 'circle'
    ? Math.PI * opts.r * opts.r
    : opts.w * opts.h;
  const mass = opts.isStatic ? 0 : (opts.density ?? 0.001) * area;
  const inertia = opts.isStatic ? 0 : opts.kind === 'circle'
    ? 0.5 * mass * opts.r * opts.r
    : mass * (opts.w * opts.w + opts.h * opts.h) / 12;
  return {
    id: nextId++,
    kind: opts.kind,
    x: opts.x,
    y: opts.y,
    angle: opts.angle ?? 0,
    vx: 0,
    vy: 0,
    angVel: 0,
    w: opts.w ?? 0,
    h: opts.h ?? 0,
    r: opts.r ?? 0,
    invMass: mass === 0 ? 0 : 1 / mass,
    invInertia: inertia === 0 ? 0 : 1 / inertia,
    friction: opts.friction ?? 0.55,
    restitution: opts.restitution ?? SOLVER.restitution,
    isStatic: !!opts.isStatic,
    material: opts.material ?? 'wood',
    wheel: !!opts.wheel,
    motorOn: false,
    motorTarget: 0,
    motorTorque: 0,
  };
}

export function bodyMass(body) {
  return body.invMass === 0 ? Infinity : 1 / body.invMass;
}

/** The four corners of a box body, in world space, in order. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({
    x: body.x + px * c - py * s,
    y: body.y + px * s + py * c,
  }));
}

/** Rotate a world point into a box's local frame. */
function toLocal(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** The velocity of a point on a body, including its spin. */
function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

function applyImpulse(body, px, py, ix, iy) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * iy - ry * ix);
}

/** Denominator of the impulse equation for two bodies at a contact point. */
function impulseDenom(a, b, px, py, nx, ny) {
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const raCross = rax * ny - ray * nx;
  const rbCross = rbx * ny - rby * nx;
  return a.invMass + b.invMass
    + a.invInertia * raCross * raCross
    + b.invInertia * rbCross * rbCross;
}

/** 2D cross product of two vectors, as a scalar. */
function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

/**
 * Solve one pair of bodies and all its contacts together. The positional
 * push is split between the contacts (see solveContact's note in the code
 * history: two corners must share one push, not double it). The normal
 * impulses are solved as a pair, not one after the other: two face contacts
 * share their spin through the body, so solving the first and then the
 * second from the changed velocity leaves a twist behind every step, and a
 * resting stack walks itself over. Solving the 2x2 push matrix together
 * finds the pair of pushes that stops both contacts at once.
 */
function solvePair(a, b, contacts) {
  // Positional correction per contact, each applying only its share.
  for (const contact of contacts) {
    const { px, py, nx, ny, depth } = contact;
    const totalInv = a.invMass + b.invMass;
    if (totalInv > 0 && depth > SOLVER.slop) {
      const push = (depth - SOLVER.slop) * SOLVER.correction * (contact.share ?? 1) / totalInv;
      const ax = -nx * push * a.invMass;
      const ay = -ny * push * a.invMass;
      const bx = nx * push * b.invMass;
      const by = ny * push * b.invMass;
      if (!a.isStatic) { a.x += ax; a.y += ay; }
      if (!b.isStatic) { b.x += bx; b.y += by; }
    }
  }

  // Normal impulses: one contact is a single divide; two contacts are a
  // 2x2 system solved together, with any push that comes out pulling
  // (negative) clamped to zero and the other re-solved alone.
  const lambdas = new Array(contacts.length).fill(0);
  const vns = contacts.map((c) => {
    const va = pointVelocity(a, c.px, c.py);
    const vb = pointVelocity(b, c.px, c.py);
    return (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
  });
  const approaching = vns.map((vn) => vn < 0);
  if (contacts.length === 1) {
    if (approaching[0]) {
      const c = contacts[0];
      const e = vns[0] < -60 ? Math.max(a.restitution, b.restitution) : 0;
      const denom = impulseDenom(a, b, c.px, c.py, c.nx, c.ny);
      if (denom !== 0) lambdas[0] = (-(1 + e) * vns[0]) / denom;
    }
  } else if (contacts.length === 2) {
    const [c1, c2] = contacts;
    const k = (c, n) => {
      const rax = c.px - a.x;
      const ray = c.py - a.y;
      const rbx = c.px - b.x;
      const rby = c.py - b.y;
      return {
        ra: cross(rax, ray, n.x, n.y),
        rb: cross(rbx, rby, n.x, n.y),
      };
    };
    const k1 = k(c1, { x: c1.nx, y: c1.ny });
    const k2 = k(c2, { x: c2.nx, y: c2.ny });
    const nDot = c1.nx * c2.nx + c1.ny * c2.ny;
    const massSum = a.invMass + b.invMass;
    const k11 = massSum + a.invInertia * k1.ra * k1.ra + b.invInertia * k1.rb * k1.rb;
    const k22 = massSum + a.invInertia * k2.ra * k2.ra + b.invInertia * k2.rb * k2.rb;
    const k12 = massSum * nDot + a.invInertia * k1.ra * k2.ra + b.invInertia * k1.rb * k2.rb;
    const e1 = vns[0] < -60 ? Math.max(a.restitution, b.restitution) : 0;
    const e2 = vns[1] < -60 ? Math.max(a.restitution, b.restitution) : 0;
    const rhs1 = approaching[0] ? -(1 + e1) * vns[0] : 0;
    const rhs2 = approaching[1] ? -(1 + e2) * vns[1] : 0;
    const det = k11 * k22 - k12 * k12;
    if (det !== 0 && (approaching[0] || approaching[1])) {
      let l1 = (rhs1 * k22 - rhs2 * k12) / det;
      let l2 = (rhs2 * k11 - rhs1 * k12) / det;
      // A push that pulls the bodies together is no push: drop it and
      // re-solve the other contact on its own.
      if (l1 < 0) { l1 = 0; l2 = k22 !== 0 ? rhs2 / k22 : 0; }
      if (l2 < 0) { l2 = 0; l1 = k11 !== 0 ? rhs1 / k11 : 0; }
      if (l1 < 0) l1 = 0;
      if (l2 < 0) l2 = 0;
      lambdas[0] = l1;
      lambdas[1] = l2;
    }
  }
  contacts.forEach((c, i) => {
    if (lambdas[i] === 0) return;
    applyImpulse(a, c.px, c.py, -c.nx * lambdas[i], -c.ny * lambdas[i]);
    applyImpulse(b, c.px, c.py, c.nx * lambdas[i], c.ny * lambdas[i]);
  });

  // Friction per contact, from the velocity AFTER the normal impulses: the
  // normal push already changed the spin, and friction from the stale
  // velocity would pump energy into the contact instead of damping it.
  // Friction is small next to the normal push, so solving it one contact
  // at a time is fine.
  contacts.forEach((c, i) => {
    const denom = impulseDenom(a, b, c.px, c.py, c.nx, c.ny);
    if (denom === 0) return;
    const va = pointVelocity(a, c.px, c.py);
    const vb = pointVelocity(b, c.px, c.py);
    const tx = -c.ny;
    const ty = c.nx;
    const vt = (vb.x - va.x) * tx + (vb.y - va.y) * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / denom;
    jt = Math.max(-mu * lambdas[i], Math.min(mu * lambdas[i], jt));
    applyImpulse(a, c.px, c.py, -tx * jt, -ty * jt);
    applyImpulse(b, c.px, c.py, tx * jt, ty * jt);
  });
}

/** Project a box's corners on an axis; returns [min, max]. */
function projectBox(body, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of boxCorners(body)) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** Box-box contacts via the separating axis test on both boxes' face axes. */
function boxBoxContacts(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = projectBox(a, axis.x, axis.y);
    const [minB, maxB] = projectBox(b, axis.x, axis.y);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return [];
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal points from A to B.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: every corner of either box that lies inside the other.
  const contacts = [];
  const inside = (body, px, py) => {
    const local = toLocal(body, px, py);
    return Math.abs(local.x) <= body.w / 2 + 0.5 && Math.abs(local.y) <= body.h / 2 + 0.5;
  };
  for (const p of boxCorners(a)) {
    if (inside(b, p.x, p.y)) contacts.push({ px: p.x, py: p.y, nx, ny, depth: bestOverlap });
  }
  for (const p of boxCorners(b)) {
    if (inside(a, p.x, p.y)) contacts.push({ px: p.x, py: p.y, nx, ny, depth: bestOverlap });
  }
  if (contacts.length === 0) {
    // Boxes overlap but no corner is inside the other (edge crossing): use the
    // midpoint between the centres, pushed along the normal.
    contacts.push({ px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, nx, ny, depth: bestOverlap });
  }
  // Two contacts at the corners of the contact face: a flat face needs both
  // so the push can spread across it — with a single centre contact a stack
  // a few pixels off-centre has no restoring twist and wobbles over on its
  // own. Each corner carries its share of the pair's correction.
  const kept = contacts.slice(0, 2);
  for (const c of kept) c.share = 1 / kept.length;
  return kept;
}

/** Circle-box contacts: closest point on the box to the circle's centre. */
function circleBoxContacts(circle, box) {
  const local = toLocal(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, local.x));
  const cy = Math.max(-hh, Math.min(hh, local.y));
  const inside = local.x >= -hw && local.x <= hw && local.y >= -hh && local.y <= hh;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (inside) {
    // Centre inside the box: push out along the least-penetration face axis.
    const dx = hw - Math.abs(local.x);
    const dy = hh - Math.abs(local.y);
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    if (dx < dy) {
      const sign = local.x >= 0 ? 1 : -1;
      nx = c * sign; ny = s * sign;
      depth = dx + circle.r;
      px = box.x + c * sign * hw; py = box.y + s * sign * hw;
    } else {
      const sign = local.y >= 0 ? 1 : -1;
      nx = -s * sign; ny = c * sign;
      depth = dy + circle.r;
      px = box.x - s * sign * hh; py = box.y + c * sign * hh;
    }
  } else {
    const wx = box.x + cx * Math.cos(box.angle) - cy * Math.sin(box.angle);
    const wy = box.y + cx * Math.sin(box.angle) + cy * Math.cos(box.angle);
    const ddx = circle.x - wx;
    const ddy = circle.y - wy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= circle.r) return [];
    if (dist < 0.0001) { nx = 0; ny = -1; } else { nx = ddx / dist; ny = ddy / dist; }
    depth = circle.r - dist;
    px = wx; py = wy;
  }
  // Normal must point from the box toward the circle.
  const toCircleX = circle.x - box.x;
  const toCircleY = circle.y - box.y;
  if (toCircleX * nx + toCircleY * ny < 0) { nx = -nx; ny = -ny; }
  return [{ px, py, nx, ny, depth }];
}

/** Circle-circle contacts. */
function circleCircleContacts(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const sum = a.r + b.r;
  if (dist >= sum || dist < 0.0001) {
    if (dist < 0.0001) return [{ px: a.x, py: a.y, nx: 1, ny: 0, depth: sum }];
    return [];
  }
  return [{ px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, nx: dx / dist, ny: dy / dist, depth: sum - dist }];
}

/** All contacts between two bodies, in either order. */
export function findContacts(a, b) {
  let contacts;
  if (a.kind === 'box' && b.kind === 'box') contacts = boxBoxContacts(a, b);
  else if (a.kind === 'circle' && b.kind === 'circle') contacts = circleCircleContacts(a, b);
  else if (a.kind === 'circle' && b.kind === 'box') {
    contacts = circleBoxContacts(a, b).map((c) => ({ ...c, nx: -c.nx, ny: -c.ny }));
  } else contacts = circleBoxContacts(b, a);
  // Deduplicate: a face-to-face stack finds the same corner twice (once from
  // each box). Two contacts a few pixels apart would double every impulse and
  // torque the stack sideways; keep the deeper of any near-duplicates.
  const kept = [];
  for (const c of contacts) {
    const twin = kept.find((k) => Math.hypot(k.px - c.px, k.py - c.py) < 4);
    if (twin) {
      if (c.depth > twin.depth) {
        twin.px = c.px; twin.py = c.py; twin.depth = c.depth;
      }
    } else kept.push({ ...c });
  }
  return kept;
}

/** Cheap broad-phase: do the bodies' bounding circles overlap at all? */
function maybeTouching(a, b) {
  const ra = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
  const rb = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sum = ra + rb;
  return dx * dx + dy * dy < sum * sum;
}

/** A rope between two bodies, anchored at local offsets on each. */
export function makeRope(a, b, ax, ay, bx, by) {
  const wax = a.x + ax * Math.cos(a.angle) - ay * Math.sin(a.angle);
  const way = a.y + ax * Math.sin(a.angle) + ay * Math.cos(a.angle);
  const wbx = b.x + bx * Math.cos(b.angle) - by * Math.sin(b.angle);
  const wby = b.y + bx * Math.sin(b.angle) + by * Math.cos(b.angle);
  const rest = Math.hypot(wbx - wax, wby - way) + ROPE.slack;
  return { a, b, ax, ay, bx, by, rest, broken: false };
}

function ropeAnchor(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** Pull two rope-ends together when the rope is stretched past its rest length. */
function solveRope(rope) {
  if (rope.broken) return;
  const pa = ropeAnchor(rope.a, rope.ax, rope.ay);
  const pb = ropeAnchor(rope.b, rope.bx, rope.by);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy);
  if (len <= rope.rest) return;
  if (len > rope.rest * ROPE.snapStretch) {
    rope.broken = true;
    return;
  }
  const nx = dx / len;
  const ny = dy / len;
  const stretch = len - rope.rest;
  const va = pointVelocity(rope.a, pa.x, pa.y);
  const vb = pointVelocity(rope.b, pb.x, pb.y);
  const relAlong = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const denom = impulseDenom(rope.a, rope.b, pa.x, pa.y, nx, ny);
  if (denom === 0) return;
  const pull = (stretch * ROPE.stiffness - relAlong * ROPE.damping) / denom;
  const clamped = Math.max(0, pull);
  applyImpulse(rope.a, pa.x, pa.y, nx * clamped, ny * clamped);
  applyImpulse(rope.b, pb.x, pb.y, -nx * clamped, -ny * clamped);
}

/**
 * Advance the world one fixed step: gravity, motor spin, integrate, then
 * several relaxation passes over contacts and ropes.
 */
export function stepPhysics(bodies, ropes, dt, gravity) {
  for (const body of bodies) {
    if (body.isStatic) continue;
    body.vy += gravity * dt;
    if (body.wheel && body.motorOn) {
      // A motor wheel is driven, not free: its spin is pulled hard toward the
      // target speed every step, so a loaded cart still climbs instead of
      // bogging down. The contact friction still caps what the spin can push.
      body.angVel += (body.motorTarget - body.angVel) * 0.5;
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angVel * dt;
    body.vx *= SOLVER.linearDamping;
    body.vy *= SOLVER.linearDamping;
    body.angVel *= SOLVER.angularDamping;
    // A body that has all but stopped is at rest: zero it so stacks settle
    // instead of jittering forever on tiny leftover velocities.
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < SOLVER.restSpeed && Math.abs(body.angVel) < SOLVER.restSpin) {
      body.vx = 0;
      body.vy = 0;
      body.angVel = 0;
    }
  }

  for (let pass = 0; pass < SOLVER.iterations; pass += 1) {
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.isStatic && b.isStatic) continue;
        if (!maybeTouching(a, b)) continue;
        const contacts = findContacts(a, b);
        if (contacts.length === 0) continue;
        solvePair(a, b, contacts);
      }
    }
    for (const rope of ropes) solveRope(rope);
  }
}
