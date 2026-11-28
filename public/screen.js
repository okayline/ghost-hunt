const ACROSS = 1600; // room units covered by one screen width of aim from the phone
const MOON = 430; // radius of the moonlight that follows the aim, in room units. The flashlight is about a third.
const RELIGHT_MS = 500; // the flashlight cannot come on again sooner than this, so mashing cannot strobe the screen
const FADE_IN = 0.15; // seconds
const FADE_OUT = 0.25;
// The shade over the room, from the aim point outward: [stop, with the flashlight off, with it on].
const SHADE = [
  [0, [16, 30, 74, 0.66], [0, 0, 0, 0]],
  [0.18, [15, 29, 71, 0.69], [0, 0, 0, 0.08]],
  [0.26, [15, 28, 70, 0.7], [0, 0, 0, 0.6]],
  [0.33, [14, 26, 67, 0.72], [2, 3, 10, 0.94]],
  [0.39, [13, 25, 64, 0.74], [2, 3, 10, 0.955]],
  [0.49, [11, 21, 55, 0.79], [1, 2, 8, 0.975]],
  [0.72, [6, 11, 30, 0.9], [1, 2, 8, 0.975]],
  [1, [0, 1, 4, 0.985], [0, 1, 4, 0.985]],
];
const STILL = 0.25; // the view holds still while the light is this close to its middle, in view widths
const PAN = 2.5; // how fast the view catches up, per second
const MOVE_SECONDS = 1; // going between the room and the house: half to fade out, half to fade in
const NOWHERE = { x: -9999, y: 0 }; // where the room is lit from while nobody is in it

const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => letters[n % letters.length]).join("");
const canvas = document.getElementById("view");
const g = canvas.getContext("2d");
const panel = document.getElementById("panel");
const statusLine = document.getElementById("status");
document.getElementById("code").textContent = code;

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const light = { x: ROOM.width / 2, y: ROOM.height / 2 };
let phoneHere = false;
let camera = ROOM.width / 2; // room x at the middle of the view
let anchor = camera; // room x the light is on when the phone aims at its middle
let centers = null;
let before = performance.now();
let holding = false; // the phone's pad is held down
let on = false; // the flashlight
let beam = 0; // how far it has faded in, 0 to 1
let cameOn = -Infinity;
let scene = "room"; // or "house"
let move = null; // on the way to another scene: { to, t } with t from 0 to 1
let pressed = false; // the pad went down since the last frame, which is a click
let spent = false; // this press was used to go somewhere, so it lights nothing until let go
let raw = { x: 0.5, y: 0.5 }; // the aim as the phone sent it, in screen widths and heights
let ws;
let told = ""; // the last news sent to the phone

function setPhone(here) {
  if (here && !phoneHere) {
    anchor = camera;
    centers = null;
    light.x = camera;
    light.y = ROOM.height / 2;
  }
  phoneHere = here;
  panel.hidden = here;
  if (!here) holding = spent = false;
  told = "";
}

// aim.x is in screen widths and aim.y runs from 0 (top) to 1 (bottom).
function aimAt(aim) {
  if (centers !== null && aim.c !== centers) anchor = camera; // Center puts the light mid-view
  centers = aim.c;
  raw = { x: aim.x, y: aim.y };
  light.x = clamp(anchor + (aim.x - 0.5) * ACROSS, 0, ROOM.width);
  light.y = aim.y * ROOM.height;
}

function switchLight(now, seconds) {
  if (!phoneHere || !holding || spent || scene !== "room" || move) on = false;
  else if (!on && now - cameOn >= RELIGHT_MS) {
    on = true;
    cameOn = now;
  }
  beam = clamp(beam + (on ? seconds / FADE_IN : -seconds / FADE_OUT), 0, 1);
}

function glow(x, y, radius, stops) {
  const fill = g.createRadialGradient(x, y, 0, x, y, radius);
  for (const [stop, color] of stops) fill.addColorStop(stop, color);
  g.fillStyle = fill;
}

// Moonlight and flashlight share one aim, so one shade covers both.
function drawShade(view) {
  glow(light.x, light.y, MOON, SHADE.map(([stop, off, lit]) => [stop, `rgba(${off.map((v, i) => v + (lit[i] - v) * beam).join(", ")})`]));
  g.fillRect(camera - view / 2 - 2, -2, view + 4, ROOM.height + 4);
  g.globalCompositeOperation = "lighter";
  glow(1460, 270, 300, [[0, "rgba(50, 70, 140, 0.14)"], [1, "rgba(50, 70, 140, 0)"]]); // the window, as a landmark
  g.fillRect(1160, 0, 600, 600);
  if (beam > 0) {
    glow(light.x, light.y, MOON / 3, [[0, `rgba(255, 225, 150, ${0.22 * beam})`], [1, "rgba(255, 225, 150, 0)"]]);
    g.fillRect(light.x - MOON / 3, light.y - MOON / 3, (MOON * 2) / 3, (MOON * 2) / 3);
  }
  g.globalCompositeOperation = "source-over";
}

function wisp(x, y, radius, color) {
  glow(x, y, radius, [[0, "#fff"], [0.35, color], [1, "rgba(0, 0, 0, 0)"]]);
  g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

// A spirit shows over the dark: stretched toward the phone during a tug, or in flight.
function drawSpirit(now) {
  g.globalCompositeOperation = "lighter";
  if (game.haunted && game.reach > 0.01) {
    const [x, y] = middleOf(game.haunted);
    const peak = report().s === 4;
    let tip;
    g.globalAlpha = peak ? 0.55 : 0.3;
    for (let i = 0; i <= 14; i++) {
      const f = (i / 14) * game.reach;
      const sway = Math.sin(now / 90 + i * 0.8) * 14 * Math.sin((i / 14) * Math.PI);
      tip = [x + (camera - x) * f + sway, y + (ROOM.height - 40 - y) * f - sway];
      wisp(...tip, 30 + i * 3, THINGS[game.haunted].color);
    }
    g.globalAlpha = 1;
    if (peak) {
      // let go now
      g.strokeStyle = "#fff";
      g.lineWidth = 8;
      g.beginPath();
      g.arc(...tip, 90, 0, Math.PI * 2);
      g.stroke();
    }
  }
  if (game.leaving) {
    const { x, y, to, color, t } = game.leaving;
    const f = t * t;
    const caught = to === "phone";
    g.globalAlpha = 1 - 0.6 * f;
    wisp(x + (caught ? (camera - x) * f : Math.sin(t * 14) * 40), y + ((caught ? ROOM.height + 60 : -80) - y) * f, 110 - 50 * t, color);
    g.globalAlpha = 1;
  }
  g.globalCompositeOperation = "source-over";
}

function tellPhone() {
  const news = JSON.stringify(report());
  if (!phoneHere || news === told || ws.readyState !== WebSocket.OPEN) return;
  told = news;
  ws.send(news);
}

function go(to) {
  move = { to, t: 0 };
  spent = true;
}

// Coming into the room, the view starts at the door end, with the aim matching the screen.
function arrive(to, view) {
  scene = to;
  shutDoor();
  if (to !== "room") return;
  camera = anchor = Math.min(ROOM.width, view) / 2;
  aimAt({ ...raw, c: centers });
}

function drawParlor(now, scale, wide, view) {
  g.setTransform(scale, 0, 0, scale, wide / 2 - camera * scale, 0);
  drawRoom(g, { ...Object.fromEntries(Object.entries(game.at).map(([name, it]) => [name, it.pose])), door });
  drawShade(view);
  drawSpirit(now);
  if (door.arrow > 0) drawArrow(g, now, light);
}

// near runs from 0, the whole house, to 1, close up on the parlor.
function drawDollhouse(wide, high, point, near) {
  const fit = Math.min(wide / HOUSE.width, high / HOUSE.height);
  const scale = fit * (1 + 1.2 * near);
  const x = HOUSE.width / 2 + (497 - HOUSE.width / 2) * near;
  const y = HOUSE.height / 2 + (554 - HOUSE.height / 2) * near;
  g.setTransform(scale, 0, 0, scale, wide / 2 - x * scale, high / 2 - y * scale);
  drawHouse(g, point);
}

function frame(now) {
  const seconds = Math.min(0.05, (now - before) / 1000);
  before = now;
  const ratio = Math.min(2, devicePixelRatio || 1);
  const wide = Math.round(innerWidth * ratio);
  const high = Math.round(innerHeight * ratio);
  if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
  const scale = high / ROOM.height;
  const view = wide / scale; // how many room units fit across
  const click = pressed && phoneHere && !move;
  pressed = false;

  if (move) {
    move.t += seconds / MOVE_SECONDS;
    if (move.t >= 0.5 && scene !== move.to) arrive(move.to, view);
    if (move.t >= 1) move = null;
  }

  const off = light.x - camera;
  if (phoneHere && Math.abs(off) > view * STILL) {
    camera += (off - Math.sign(off) * view * STILL) * (1 - Math.exp(-PAN * seconds));
  }
  camera = view >= ROOM.width ? ROOM.width / 2 : clamp(camera, view / 2, ROOM.width - view / 2);

  switchLight(now, seconds);
  const hunting = phoneHere && scene === "room" && !move;
  updateThings(seconds, scene === "room" ? light : NOWHERE, on, hunting);
  tellPhone();

  // where the aim falls on the house picture, which fills the screen as far as its shape allows
  const fit = Math.min(wide / HOUSE.width, high / HOUSE.height);
  const point = {
    x: (clamp(raw.x, 0, 1) * wide - (wide - HOUSE.width * fit) / 2) / fit,
    y: (clamp(raw.y, 0, 1) * high - (high - HOUSE.height * fit) / 2) / fit,
  };
  if (scene === "room" && !move) {
    updateDoor(seconds, light, on);
    if (click && door.arrow > 0 && onArrow(light)) go("house");
  } else if (scene === "house" && click && roomAt(point)?.open) go("room");

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = scene === "house" ? "#070b1c" : "#000";
  g.fillRect(0, 0, wide, high);
  if (phoneHere) {
    // zooming in on the way into the room, and out on the way from it
    const near = !move ? 0 : move.to === "room" ? clamp(move.t * 2, 0, 1) : clamp(2 - move.t * 2, 0, 1);
    if (scene === "room") drawParlor(now, scale, wide, view);
    else drawDollhouse(wide, high, point, near * near);
    if (move) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = `rgba(0, 0, 0, ${clamp(1 - Math.abs(move.t - 0.5) * 2, 0, 1)})`;
      g.fillRect(0, 0, wide, high);
    }
  }
  requestAnimationFrame(frame);
}

function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=tv&code=${code}`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if ("phone" in data) {
      setPhone(data.phone);
      statusLine.textContent = `On your phone, open ${location.host}/phone and type:`;
      return;
    }
    if ("h" in data) {
      if (data.h && !holding) pressed = true;
      if (!data.h) spent = false;
      holding = Boolean(data.h);
    }
    if ("x" in data) aimAt(data);
    if (data.again && game.caught) newSpirit(game.caught);
  };
  ws.onclose = (event) => {
    setPhone(false);
    if (event.code === 4000) return;
    statusLine.textContent = "Reconnecting…";
    setTimeout(connect, 1000);
  };
}
connect();
requestAnimationFrame(frame);
