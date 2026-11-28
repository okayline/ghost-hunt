// The things that move in the room, and the spirit hiding in one of them.
const FULL = 8; // seconds of flashlight until a spirit is at its most restless
const CHANGE = 0.15; // share of FULL before a spirit's motion starts to differ
const KNOCK = 0.35; // share of FULL where the phone starts to beat
const BURST = 0.75; // share of FULL where it jumps

// box: left, top, width, height in room units.
const THINGS = {
  book: { box: [460, 180, 360, 520] },
  clock: { box: [930, 190, 150, 510] },
  chair: { box: [1755, 410, 320, 330] },
  candle: { box: [2100, 440, 160, 190] },
};

const names = Object.keys(THINGS);
const game = { haunted: names[Math.floor(Math.random() * names.length)], at: {} };
for (const name of names) game.at[name] = { focus: 0, lit: false, t: 0, phase: Math.random() * 2, wait: 0, pose: {} };

const within = (v, low, high) => Math.max(low, Math.min(high, v));

function isLit(name, it, light) {
  const [left, top, width, height] = THINGS[name].box;
  const inside = (dx, dy) =>
    light.x > left + dx - 20 && light.x < left + dx + width + 20 && light.y > top + dy - 20 && light.y < top + dy + height + 20;
  // where it rests, or where it has jumped to
  return inside(0, 0) || inside(it.pose.dx || 0, it.pose.dy || 0);
}

// Everything moves all the time. change is 0 for an ordinary motion, and grows toward 1 while a spirit
// is under the flashlight, so a haunted thing looks ordinary until it has been lit for a while.
const MOTIONS = {
  // The pendulum swings evenly. Haunted: it pauses at one side.
  clock(it, dt, change) {
    if (it.wait > 0) it.wait -= dt;
    else {
      const turn = (p) => Math.floor((p - Math.PI / 2) / (2 * Math.PI));
      const next = it.phase + dt * Math.PI;
      if (change > 0 && turn(next) > turn(it.phase)) {
        it.phase = Math.PI / 2 + 2 * Math.PI * turn(next) + 1e-6;
        it.wait = 0.15 + 1.25 * change;
      } else it.phase = next;
    }
    return { angle: 0.11 * Math.sin(it.phase) };
  },
  // The flame flickers unevenly. Haunted: a slow rhythm creeps in, like breathing.
  candle(it, dt, change) {
    it.t += dt;
    it.phase += dt * 2 * Math.PI * (0.5 + 0.5 * change);
    const flicker = 0.14 * Math.sin(it.t * 13.1) + 0.1 * Math.sin(it.t * 7.7 + 1) + 0.06 * Math.sin(it.t * 23);
    return { flame: 1 + (1 - change) * flicker + change * 0.38 * Math.sin(it.phase) };
  },
  // The cushion sinks and springs back. Haunted: it stays down, as if someone sat.
  chair(it, dt, change) {
    const stay = 0.05 + 1.8 * change;
    it.phase += dt;
    if (it.phase >= 2.2 + stay) it.phase = 0;
    const c = it.phase;
    const sunk = c < 0.25 ? c / 0.25 : c < 0.25 + stay ? 1 : c < 0.5 + stay ? 1 - (c - 0.25 - stay) / 0.25 : 0;
    return { sink: (16 + 10 * change) * sunk };
  },
  // A book peeks out and slides back. Haunted: it knocks a second time.
  book(it, dt, change) {
    it.phase += dt;
    if (it.phase >= 3.2) it.phase = 0;
    const c = it.phase;
    const peek = c < 0.4 ? c / 0.4 : c < 0.9 ? 1 : c < 1.3 ? 1 - (c - 0.9) / 0.4 : 0;
    const again = c > 1.45 && c < 1.95 ? Math.sin(((c - 1.45) / 0.5) * Math.PI) : 0;
    return { out: 0.7 * peek + change * again };
  },
};

// How a restless thing jumps. r grows from 0.4 to 1.
const JUMPS = {
  clock: (t, r) => ({ dx: Math.sin(t * 3.1) * 140 * r, dy: -Math.abs(Math.sin(t * 5.5)) * 35 * r }),
  chair: (t, r) => ({ dx: Math.sin(t * 2.3) * 170 * r, dy: -Math.abs(Math.sin(t * 5)) * 55 * r }),
  candle: (t, r) => ({ dx: Math.sin(t * 3) * 150 * r, dy: -Math.abs(Math.sin(t * 6)) * 60 * r }),
  book: (t, r) => ({ dx: Math.sin(t * 2.7) * 160 * r, dy: (Math.sin(t * 4.3) * 50 - 20) * r, turn: Math.sin(t * 5) * 0.5 * r, out: 1 }),
};

// light is where the flashlight is shining, or null while it is off.
function updateThings(dt, light) {
  for (const name of names) {
    const it = game.at[name];
    const spirit = name === game.haunted;
    it.lit = light !== null && isLit(name, it, light);
    it.focus = within(it.focus + (it.lit ? dt : -1.5 * dt), 0, FULL);
    const level = spirit ? it.focus / FULL : 0;
    it.pose = MOTIONS[name](it, dt, within((level - CHANGE) / (BURST - CHANGE), 0, 1));
    if (level >= BURST) {
      it.jumping = (it.jumping || 0) + dt;
      Object.assign(it.pose, JUMPS[name](it.jumping, 0.4 + (0.6 * (level - BURST)) / (1 - BURST)));
    } else it.jumping = 0;
  }
}

// 0: nothing to feel. 1: something is stirring under the light. 2: it is jumping.
function stage() {
  const it = game.at[game.haunted];
  const level = it.focus / FULL;
  if (!it.lit) return 0;
  return level >= BURST ? 2 : level >= KNOCK ? 1 : 0;
}
