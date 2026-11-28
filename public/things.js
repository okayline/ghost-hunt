// The things that answer the light, and the spirit hiding in one of them.
const FULL = 8; // seconds of light until a spirit is at its most restless
const KNOCK = 0.35; // share of FULL where the phone starts to beat
const BURST = 0.75; // share of FULL where it jumps, and can be drawn in
const PULL = 2.5; // seconds of holding to draw it in
const REACH = 130; // how far to the side the light may trail a jumping thing, in room units

// box: left, top, width, height in room units. middle: where the spirit pulls out from.
const THINGS = {
  book: { box: [460, 180, 360, 520], middle: [620, 375], color: "#c79bff" },
  clock: { box: [930, 190, 150, 510], middle: [1005, 420], color: "#ffd45a" },
  chair: { box: [1755, 410, 320, 330], middle: [1915, 560], color: "#6fe3c4" },
  candle: { box: [2100, 440, 160, 190], middle: [2184, 500], color: "#ff9a4a" },
};

const game = { haunted: null, caught: null, pull: 0, at: {} };

function newRound() {
  const last = game.caught || game.haunted;
  const choices = Object.keys(THINGS).filter((name) => name !== last);
  game.haunted = choices[Math.floor(Math.random() * choices.length)];
  game.caught = null;
  game.pull = 0;
  for (const name in THINGS) game.at[name] = { focus: 0, on: 0, t: 0, phase: 0, wait: 0, pose: {} };
}

const within = (v, low, high) => Math.max(low, Math.min(high, v));

function isLit(name, it, light) {
  const [left, top, width, height] = THINGS[name].box;
  // A jumping thing has to be followed.
  if (name === game.haunted && it.focus >= FULL * BURST) {
    const [x, y] = THINGS[name].middle;
    return Math.abs(light.x - x - (it.pose.dx || 0)) < REACH && Math.abs(light.y - y - (it.pose.dy || 0)) < 260;
  }
  return light.x > left - 20 && light.x < left + width + 20 && light.y > top - 20 && light.y < top + height + 20;
}

// Each thing has a normal action. level is null for an ordinary thing, or 0 to 1 for the haunted one,
// whose action starts close to the normal one and drifts further from it.
const ACTIONS = {
  // The pendulum swings evenly. Haunted: it pauses at one side, longer each time.
  clock(it, dt, level) {
    if (it.wait > 0) it.wait -= dt;
    else {
      const turn = (p) => Math.floor((p - Math.PI / 2) / (2 * Math.PI));
      const next = it.phase + dt * Math.PI;
      if (level !== null && turn(next) > turn(it.phase)) {
        it.phase = Math.PI / 2 + 2 * Math.PI * turn(next) + 1e-6;
        it.wait = 0.18 + 1.2 * level;
      } else it.phase = next;
    }
    return { angle: 0.11 * Math.sin(it.phase) * it.on };
  },
  // The flame flickers unevenly. Haunted: a slow rhythm creeps in, like breathing.
  candle(it, dt, level) {
    const t = it.t;
    const flicker = 0.14 * Math.sin(t * 13.1) + 0.1 * Math.sin(t * 7.7 + 1) + 0.06 * Math.sin(t * 23);
    const share = level === null ? 0 : 0.4 + 0.6 * level;
    it.phase += dt * 2 * Math.PI * (0.45 + 0.6 * (level || 0));
    return { flame: it.on * (1 + (1 - share) * flicker + share * 0.35 * Math.sin(it.phase)) };
  },
  // The cushion sinks and springs back. Haunted: it stays down, as if someone sat.
  chair(it, dt, level) {
    const stay = level === null ? 0.05 : 0.35 + 1.6 * level;
    it.phase = (it.phase + dt) % (1.8 + stay);
    const c = it.phase;
    const sunk = c < 0.25 ? c / 0.25 : c < 0.25 + stay ? 1 : c < 0.5 + stay ? 1 - (c - 0.25 - stay) / 0.25 : 0;
    return { sink: 24 * sunk * it.on };
  },
  // A book slides out and stays out. Haunted: it waits, then slides itself back.
  book(it, dt, level) {
    it.phase += dt;
    if (level === null) return { out: Math.min(1, it.phase / 0.4) * it.on };
    const wait = 1.4 - level;
    const c = it.phase % (1.6 + wait);
    const out = c < 0.4 ? c / 0.4 : c < 0.4 + wait ? 1 : c < 0.8 + wait ? 1 - (c - 0.4 - wait) / 0.4 : 0;
    return { out: out * it.on };
  },
};

// How a restless thing jumps. r grows from 0.4 to 1.
const JUMPS = {
  clock: (t, r) => ({ dx: Math.sin(t * 3.1) * 140 * r, dy: -Math.abs(Math.sin(t * 5.5)) * 35 * r }),
  chair: (t, r) => ({ dx: Math.sin(t * 2.3) * 170 * r, dy: -Math.abs(Math.sin(t * 5)) * 55 * r }),
  candle: (t, r) => ({ dx: Math.sin(t * 3) * 150 * r, dy: -Math.abs(Math.sin(t * 6)) * 60 * r }),
  book: (t, r) => ({ dx: Math.sin(t * 2.7) * 160 * r, dy: (Math.sin(t * 4.3) * 50 - 20) * r, turn: Math.sin(t * 5) * 0.5 * r, out: 1 }),
};

// light is null while no phone is connected.
function updateThings(dt, light, holding) {
  let drawing = false;
  for (const name in THINGS) {
    const it = game.at[name];
    const lit = light !== null && isLit(name, it, light);
    const spirit = name === game.haunted;
    it.focus = within(it.focus + (lit ? dt : -1.5 * dt), 0, FULL);
    it.on = within(it.on + (lit ? 3 * dt : -2 * dt), 0, 1);
    if (it.on === 0) Object.assign(it, { t: 0, phase: 0, wait: 0, pose: {} });
    else {
      it.t += dt;
      const level = spirit ? it.focus / FULL : null;
      it.pose = ACTIONS[name](it, dt, level);
      if (spirit && level >= BURST) {
        Object.assign(it.pose, JUMPS[name](it.t, 0.4 + (0.6 * (level - BURST)) / (1 - BURST)));
        drawing = lit && holding;
      }
    }
  }
  game.pull = within(game.pull + (drawing ? dt / PULL : -0.6 * dt), 0, 1);
  if (game.pull === 1) Object.assign(game, { caught: game.haunted, haunted: null, pull: 0 });
}

// 0: nothing yet. 1: something is stirring. 2: it can be drawn in.
function stage() {
  if (!game.haunted) return 0;
  const level = game.at[game.haunted].focus / FULL;
  return level >= BURST ? 2 : level >= KNOCK ? 1 : 0;
}

newRound();
