// Tumbleworks — every tuning number, colour and tool definition in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, floorY: 660 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in px/s^2: Earth pulls hard, the Moon barely tugs. */
export const GRAVITY = { earth: 1500, moon: 260 };

/** The ditch the player must bridge: a gap in the floor. */
export const DITCH = { x0: 430, x1: 580, bottomY: 720 };

/** The ramp up to the flag platform, and the platform itself. */
export const RAMP = { x0: 760, y0: 660, x1: 1000, y1: 545, thick: 18 };
export const PLATFORM = { x0: 1000, x1: 1240, topY: 545, bottomY: 660 };
export const FLAG = { x: 1180, y: 545, poleH: 74, catchR: 78 };

/** Where fresh parts appear when the player clicks in empty space. */
export const SPAWN_ZONE = { x0: 40, x1: 400 };

/** Tools on the build toolbar, in order, with their hotkeys. */
export const TOOLS = [
  { id: 'wood', label: 'Wood block', key: '1', kind: 'box', w: 62, h: 62, density: 0.0011 },
  { id: 'steel', label: 'Steel block', key: '2', kind: 'box', w: 62, h: 62, density: 0.0042 },
  { id: 'plank', label: 'Plank', key: '3', kind: 'box', w: 150, h: 16, density: 0.0011 },
  { id: 'ball', label: 'Ball', key: '4', kind: 'circle', r: 27, density: 0.0016 },
  { id: 'wheel', label: 'Motor wheel', key: '5', kind: 'circle', r: 29, density: 0.0018, wheel: true },
  { id: 'rope', label: 'Rope', key: '6', kind: 'rope' },
  { id: 'eraser', label: 'Eraser', key: '7', kind: 'eraser' },
];

/** Motor wheels: how fast they spin when SPACE is held, in radians a second. */
export const WHEEL = { targetSpeed: 7.5, torque: 26000, grip: 0.9 };

/** Physics solver tuning. */
export const SOLVER = {
  // Eight relaxation passes: a stack converges about one level per pass, so
  // four left the top blocks of a tall stack still falling (leftover speed
  // near 50 px/s), and a tower stacked a few pixels off-centre toppled on
  // its own from the torque that leftover speed puts through the contacts.
  iterations: 8,
  slop: 0.1,
  correction: 0.9,
  restitution: 0.12,
  linearDamping: 0.999,
  angularDamping: 0.995,
  restSpeed: 0.6,
  restSpin: 0.02,
};

/** A rope pulls only past its rest length and snaps when stretched too far. */
export const ROPE = { slack: 6, snapStretch: 1.9, stiffness: 0.55, damping: 0.12 };

/** Scoring: a fast, thrifty run with a tall tower scores best. */
export const SCORE = { base: 8000, perSecond: 90, perPart: 120, towerPerPx: 2, towerCap: 1000, floor: 500 };

export const PALETTE = {
  skyTop: '#7ec8f2',
  skyMid: '#bfe6f7',
  skyLow: '#f7e8c8',
  sun: '#ffd94d',
  hillFar: '#9ccb8e',
  hillNear: '#7fb877',
  groundTop: '#69a84f',
  groundDirt: '#8a6b46',
  groundDark: '#6b5233',
  ditchDark: '#3a2c1c',
  rampWood: '#b07a3e',
  rampEdge: '#8a5f2c',
  platformStone: '#9aa3ad',
  platformDark: '#6e7780',
  flagPole: '#5a4632',
  flagCloth: '#e5534b',
  wood: '#c98f4e',
  woodDark: '#a06a2e',
  steel: '#b9c2cc',
  steelDark: '#7e8894',
  plank: '#d9a55f',
  ball: '#e5534b',
  wheelTire: '#2b2f36',
  wheelHub: '#f2c94c',
  rope: '#e8dcc0',
  toolbar: '#22262e',
  toolbarHi: '#39404d',
  panel: '#252b38',
  panelEdge: '#3a4356',
  text: '#f2f4f7',
  muted: '#aab2c0',
  good: '#7ed491',
  bad: '#ff7a6b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
