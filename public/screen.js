const ACROSS = 1600; // room units covered by one screen width of aim from the phone
const LIGHT = 210; // radius of the light, in room units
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

function setPhone(here) {
  if (here && !phoneHere) {
    anchor = camera;
    centers = null;
    light.x = camera;
    light.y = ROOM.height / 2;
  }
  phoneHere = here;
  panel.hidden = here;
}

// aim.x is in screen widths and aim.y runs from 0 (top) to 1 (bottom).
function aimAt(aim) {
  if (centers !== null && aim.c !== centers) anchor = camera; // Center puts the light mid-view
  centers = aim.c;
  light.x = clamp(anchor + (aim.x - 0.5) * ACROSS, 0, ROOM.width);
  light.y = aim.y * ROOM.height;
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

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#000";
  g.fillRect(0, 0, wide, high);
  if (phoneHere) {
    g.setTransform(scale, 0, 0, scale, wide / 2 - camera * scale, 0);
    drawRoom(g);
    const dark = g.createRadialGradient(light.x, light.y, 0, light.x, light.y, LIGHT);
    dark.addColorStop(0, "rgba(0, 0, 0, 0)");
    dark.addColorStop(0.55, "rgba(0, 0, 0, 0.08)");
    dark.addColorStop(0.8, "rgba(0, 0, 0, 0.6)");
    dark.addColorStop(1, "rgba(0, 0, 0, 0.985)");
    g.fillStyle = dark;
    g.fillRect(camera - view / 2 - 2, -2, view + 4, ROOM.height + 4);
    const warm = g.createRadialGradient(light.x, light.y, 0, light.x, light.y, LIGHT);
    warm.addColorStop(0, "rgba(255, 225, 150, 0.22)");
    warm.addColorStop(1, "rgba(255, 225, 150, 0)");
    g.globalCompositeOperation = "lighter";
    g.fillStyle = warm;
    g.fillRect(light.x - LIGHT, light.y - LIGHT, LIGHT * 2, LIGHT * 2);
    g.globalCompositeOperation = "source-over";
  }
  requestAnimationFrame(frame);
}

function connect() {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=tv&code=${code}`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if ("phone" in data) {
      setPhone(data.phone);
      statusLine.textContent = `On your phone, open ${location.host}/phone and type:`;
    } else {
      aimAt(data);
    }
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
