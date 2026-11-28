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
  if (!here) holding = false;
  told = "";
}

// aim.x is in screen widths and aim.y runs from 0 (top) to 1 (bottom).
function aimAt(aim) {
  if (centers !== null && aim.c !== centers) anchor = camera; // Center puts the light mid-view
  centers = aim.c;
  light.x = clamp(anchor + (aim.x - 0.5) * ACROSS, 0, ROOM.width);
  light.y = aim.y * ROOM.height;
}

function switchLight(now, seconds) {
  if (!phoneHere || !holding) on = false;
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

function tellPhone() {
  const news = JSON.stringify({ s: stage() });
  if (!phoneHere || news === told || ws.readyState !== WebSocket.OPEN) return;
  told = news;
  ws.send(news);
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

  const off = light.x - camera;
  if (phoneHere && Math.abs(off) > view * STILL) {
    camera += (off - Math.sign(off) * view * STILL) * (1 - Math.exp(-PAN * seconds));
  }
  camera = view >= ROOM.width ? ROOM.width / 2 : clamp(camera, view / 2, ROOM.width - view / 2);

  switchLight(now, seconds);
  updateThings(seconds, light, on);
  tellPhone();

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#000";
  g.fillRect(0, 0, wide, high);
  if (phoneHere) {
    g.setTransform(scale, 0, 0, scale, wide / 2 - camera * scale, 0);
    drawRoom(g, Object.fromEntries(Object.entries(game.at).map(([name, it]) => [name, it.pose])));
    drawShade(view);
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
    if ("h" in data) holding = Boolean(data.h);
    if ("x" in data) aimAt(data);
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
