// The things that move in the room, and the spirit hiding in one of them.
const FULL = 8; // seconds of flashlight until a spirit is at its most restless
const WAKE = 0.4; // share of FULL where it starts moving again under the flashlight
const BURST = 0.75; // share of FULL where it jumps
const SLIDE_SECONDS = 12; // one slide there and back, in the dark
const MOONLIT = 250; // how near the aim must be, in room units, for moonlight to slow it
const MOON_SPEED = 0.35; // share of the speed in the dark
const WAKE_SPEED = 2.5; // times the speed in the dark, just before it jumps
const SHAKE = 6; // room units

// box: left, top, width, height in room units. slide: how far a haunted one travels to each side.
const THINGS = {
  book: { box: [540, 290, 160, 160], slide: 40 },
  clock: { box: [930, 190, 150, 510], slide: 60 },
  chair: { box: [1755, 410, 320, 330], slide: 50 },
  candle: { box: [2100, 440, 160, 190], slide: 40 },
};

const names = Object.keys(THINGS);
const game = { haunted: names[Math.floor(Math.random() * names.length)], at: {} };
for (const name of names) {
  game.at[name] = { focus: 0, lit: false, t: Math.random() * 10, phase: Math.random() * 2, slid: Math.random() * 2 * Math.PI, speed: 1, wild: 0, jumping: 0, pose: {} };
}

const within = (v, low, high) => Math.max(low, Math.min(high, v));

// How far the aim is from a thing shifted by dx and dy. 0 when it is on it.
function away(name, aim, dx = 0, dy = 0) {
  const [left, top, width, height] = THINGS[name].box;
  const x = left + dx;
  const y = top + dy;
  return Math.hypot(Math.max(x - aim.x, 0, aim.x - x - width), Math.max(y - aim.y, 0, aim.y - y - height));
}

// What every thing does, haunted or not, in any light. It stays where it is.
const MOTIONS = {
  // the pendulum swings
  clock(it, dt) {
    it.phase += dt * Math.PI;
    return { angle: 0.11 * Math.sin(it.phase) };
  },
  // the flame flickers
  candle(it, dt) {
    it.t += dt;
    return { flame: 1 + 0.14 * Math.sin(it.t * 13.1) + 0.1 * Math.sin(it.t * 7.7 + 1) + 0.06 * Math.sin(it.t * 23) };
  },
  // the cushion sinks and springs back
  chair(it, dt) {
    it.phase = (it.phase + dt) % 2.25;
    const c = it.phase;
    const sunk = c < 0.25 ? c / 0.25 : c < 0.3 ? 1 : c < 0.55 ? 1 - (c - 0.3) / 0.25 : 0;
    return { sink: 16 * sunk };
  },
  // the bookmark sways
  book(it, dt) {
    it.t += dt;
    return { sway: 0.35 * Math.sin(it.t * 2.1) + 0.08 * Math.sin(it.t * 5.3) };
  },
};

// How a restless thing jumps. r grows from 0.4 to 1.
const JUMPS = {
  clock: (t, r) => ({ dx: Math.sin(t * 3.1) * 140 * r, dy: -Math.abs(Math.sin(t * 5.5)) * 35 * r }),
  chair: (t, r) => ({ dx: Math.sin(t * 2.3) * 170 * r, dy: -Math.abs(Math.sin(t * 5)) * 55 * r }),
  candle: (t, r) => ({ dx: Math.sin(t * 3) * 150 * r, dy: -Math.abs(Math.sin(t * 6)) * 60 * r }),
  book: (t, r) => ({ dx: Math.sin(t * 2.7) * 160 * r, dy: (Math.sin(t * 4.3) * 50 - 20) * r, turn: Math.sin(t * 5) * 0.5 * r }),
};

// Red light, green light: the haunted thing slides in the dark, creeps in moonlight and stops in the
// flashlight. Held there long enough, it starts again, shakes and then jumps.
function haunt(name, it, dt, moonlit) {
  const level = it.focus / FULL;
  const awake = within((level - WAKE) / (BURST - WAKE), 0, 1);
  const speed = it.lit ? awake * WAKE_SPEED : moonlit ? MOON_SPEED : 1;
  it.speed += (speed - it.speed) * Math.min(1, 12 * dt);
  it.slid += (it.speed * dt * 2 * Math.PI) / SLIDE_SECONDS;
  it.wild = within(it.wild + (level >= BURST ? 2 : -2) * dt, 0, 1);
  it.jumping = it.wild > 0 ? it.jumping + dt : 0;
  const jump = JUMPS[name](it.jumping, within(0.4 + (0.6 * (level - BURST)) / (1 - BURST), 0.4, 1));
  const shake = it.lit ? SHAKE * awake * Math.sin(it.focus * 30) : 0;
  it.pose.dx = THINGS[name].slide * Math.sin(it.slid) + shake + it.wild * jump.dx;
  it.pose.dy = it.wild * jump.dy;
  it.pose.turn = it.wild * (jump.turn || 0);
}

// aim is where the phone points, and on says whether the flashlight is lit.
function updateThings(dt, aim, on) {
  for (const name of names) {
    const it = game.at[name];
    const gap = Math.min(away(name, aim), away(name, aim, it.pose.dx, it.pose.dy)); // from home or from where it is
    it.lit = on && gap <= 20;
    it.focus = within(it.focus + (it.lit ? dt : -1.5 * dt), 0, FULL);
    it.pose = MOTIONS[name](it, dt);
    if (name === game.haunted) haunt(name, it, dt, !on && gap <= MOONLIT);
  }
}

// 0: nothing to feel. 1: something is stirring under the light. 2: it is jumping.
function stage() {
  const it = game.at[game.haunted];
  const level = it.focus / FULL;
  if (!it.lit) return 0;
  return level >= BURST ? 2 : level >= WAKE ? 1 : 0;
}
