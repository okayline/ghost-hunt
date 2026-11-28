// The things that move in the room, and the spirit hiding in one of them.
const FULL = 8; // seconds of flashlight until a spirit is at its most restless
const WAKE = 0.4; // share of FULL where it starts moving again under the flashlight
const BURST = 0.75; // share of FULL where it jumps
const SLIDE_SECONDS = 12; // one slide there and back, in the dark
const MOONLIT = 250; // how near the aim must be, in room units, for moonlight to slow it
const MOON_SPEED = 0.35; // share of the speed in the dark
const WAKE_SPEED = 2.5; // times the speed in the dark, just before it jumps
const SHAKE = 6; // room units
const ESCAPE_SECONDS = 60; // of moving in the dark until a spirit gets away
const RATTLE = 14; // how far a spirit about to get away shakes its thing, room units
const TUGS = 2; // good tugs it takes to catch one
const PULL_SECONDS = 1.6; // of flashlight on a jumping spirit until a tug peaks
const PEAK_SECONDS = 1; // how long the peak lasts. Letting go during it is a good tug.
const EARLY_SECONDS = 0.5; // letting go sooner than this costs nothing
const LEAVE_SECONDS = 1.5; // a spirit flying to the phone, or away

// box: left, top, width, height in room units. slide: how far a haunted one travels to each side.
// middle and color: where its spirit comes out, and how it glows.
const THINGS = {
  book: { box: [540, 290, 160, 160], slide: 40, middle: [620, 375], color: "#c79bff" },
  clock: { box: [930, 190, 150, 510], slide: 60, middle: [1005, 420], color: "#ffd45a" },
  chair: { box: [1755, 410, 320, 330], slide: 50, middle: [1915, 590], color: "#6fe3c4" },
  candle: { box: [2100, 440, 160, 190], slide: 40, middle: [2180, 520], color: "#ff9a4a" },
};

const names = Object.keys(THINGS);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const game = {
  haunted: pick(names), // null while the spirit is in the phone
  caught: "",
  escapes: 0,
  tugs: 0,
  loose: 0, // 0 to 1: how close the spirit is to getting away
  pull: 0, // seconds into the tug under way
  slipped: false, // held too long: nothing more until let go
  reach: 0, // how far the spirit is stretched toward the phone, 0 to 1
  leaving: null, // a spirit in flight: { x, y, color, to, t }
  at: {},
};
for (const name of names) {
  game.at[name] = { focus: 0, lit: false, t: Math.random() * 10, phase: Math.random() * 2, slid: Math.random() * 2 * Math.PI, speed: 1, rattle: 0, wild: 0, jumping: 0, off: 0, pose: {} };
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
  it.rattle += 28 * dt;
  const rattle = RATTLE * game.loose * within(2 * it.speed, 0, 1) * Math.sin(it.rattle); // still when it is
  it.off = THINGS[name].slide * Math.sin(it.slid);
  it.pose.dx = it.off + rattle + shake + it.wild * jump.dx;
  it.pose.dy = it.wild * jump.dy;
  it.pose.turn = it.wild * (jump.turn || 0);
}

// where a thing's spirit comes out right now
function middleOf(name) {
  const [x, y] = THINGS[name].middle;
  return [x + (game.at[name].pose.dx || 0), y + (game.at[name].pose.dy || 0)];
}

function leave(name, to) {
  const [x, y] = middleOf(name);
  game.leaving = { x, y, to, color: THINGS[name].color, t: 0 };
}

// another thing than the last one gets a spirit
function newSpirit(last) {
  game.haunted = pick(names.filter((name) => name !== last));
  Object.assign(game, { caught: "", tugs: 0, loose: 0, pull: 0, slipped: false, reach: 0 });
  Object.assign(game.at[game.haunted], { focus: 0, slid: 0, speed: 0, wild: 0 });
}

function slipBack(it) {
  game.tugs = Math.max(0, game.tugs - 1);
  it.focus = WAKE * FULL;
}

// Catching is two tugs: hold the light on the jumping spirit until it peaks, then let go.
// After the first good tug, the next starts as soon as the light finds it again.
function tug(dt, it, on) {
  if (!on) {
    if (game.pull >= PULL_SECONDS) game.tugs++;
    else if (game.pull >= EARLY_SECONDS) slipBack(it);
    game.pull = 0;
    game.slipped = false;
    if (game.tugs < TUGS) return;
    leave(game.haunted, "phone");
    game.caught = game.haunted;
    game.haunted = null;
    return;
  }
  if (game.slipped) return;
  const pulling = it.lit && (game.tugs > 0 || it.focus >= BURST * FULL);
  game.pull = Math.max(0, game.pull + (pulling ? dt : -dt));
  if (game.pull > PULL_SECONDS + PEAK_SECONDS) {
    slipBack(it);
    game.pull = 0;
    game.slipped = true;
  }
}

// aim is where the phone points, on says whether the flashlight is lit, and hunting whether the player is in the room.
function updateThings(dt, aim, on, hunting) {
  for (const name of names) {
    const it = game.at[name];
    const gap = Math.min(away(name, aim), away(name, aim, it.pose.dx, it.pose.dy)); // from home or from where it is
    it.lit = on && gap <= 20;
    it.focus = within(it.focus + (it.lit ? dt : -1.5 * dt), 0, FULL);
    it.pose = MOTIONS[name](it, dt);
    if (name === game.haunted) haunt(name, it, dt, !on && gap <= MOONLIT);
    else if (it.off) {
      // a thing the spirit has left drifts back to its place
      it.off = Math.abs(it.off) < 0.5 ? 0 : it.off * (1 - Math.min(1, 3 * dt));
      it.pose.dx = it.off;
    }
  }
  if (game.leaving && (game.leaving.t += dt / LEAVE_SECONDS) >= 1) game.leaving = null;
  const it = game.at[game.haunted];
  if (it && hunting) {
    tug(dt, it, on);
    // it works its way loose while it moves unlit: fully in the dark, slower by moonlight
    if (game.haunted && !it.lit) game.loose += (it.speed * dt) / ESCAPE_SECONDS;
    if (game.haunted && game.loose >= 1) {
      leave(game.haunted, "away");
      game.escapes++;
      newSpirit(game.haunted);
    }
  } else {
    game.pull = 0;
    game.slipped = false;
  }
  const stretch = game.haunted ? (Math.min(1, game.pull / PULL_SECONDS) * (game.tugs + 1)) / TUGS : 0;
  game.reach += (stretch - game.reach) * Math.min(1, 10 * dt);
}

// News for the phone. s: 0 nothing to feel, 1 stirring, 2 jumping, 3 being pulled (p from 1 to 5), 4 let go now.
// t: good tugs so far. e: spirits that got away. k: the thing whose spirit was caught.
function report() {
  const it = game.at[game.haunted];
  let s = 0;
  let p = 0;
  if (it?.lit) {
    const level = it.focus / FULL;
    if (game.pull >= PULL_SECONDS) s = 4;
    else if (game.pull > 0) {
      s = 3;
      p = 1 + Math.floor((game.pull / PULL_SECONDS) * 5);
    } else s = level >= BURST ? 2 : level >= WAKE ? 1 : 0;
  }
  return { s, p, t: game.tugs, e: game.escapes, k: game.caught };
}
