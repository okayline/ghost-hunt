const SPAN_ACROSS = 40; // degrees of turning to cross the screen
const SPAN_DOWN = 25;
const SEND_EVERY_MS = 33;

const input = document.getElementById("code");
const startButton = document.getElementById("start");
const centerButton = document.getElementById("center");
const statusLine = document.getElementById("status");
let ws, code, aim, middle, retry, wakeLock;
let screenHere = false;
let gotMotion = false;
let lastSent = 0;
let centers = 0;

const say = (text) => { statusLine.textContent = text; };

// Where the top of the phone points, as degrees right (yaw) and up (pitch).
function direction(alpha, beta) {
  const a = alpha * Math.PI / 180;
  const b = beta * Math.PI / 180;
  const x = -Math.sin(a) * Math.cos(b);
  const y = Math.cos(a) * Math.cos(b);
  const z = Math.sin(b);
  return { yaw: Math.atan2(x, y) * 180 / Math.PI, pitch: Math.asin(Math.max(-1, Math.min(1, z))) * 180 / Math.PI };
}

function onMotion(event) {
  if (event.alpha === null || event.beta === null) return;
  gotMotion = true;
  aim = direction(event.alpha, event.beta);
  middle ??= aim;
  const now = performance.now();
  if (now - lastSent < SEND_EVERY_MS || !screenHere || ws.readyState !== WebSocket.OPEN) return;
  lastSent = now;
  const turn = ((aim.yaw - middle.yaw + 540) % 360) - 180;
  const clamp = (v, low, high) => Math.round(Math.max(low, Math.min(high, v)) * 10000) / 10000;
  // x is in screen widths, and runs past the screen so a wider room can be reached. c counts taps on Center.
  const x = clamp(0.5 + turn / SPAN_ACROSS, -1.5, 2.5);
  ws.send(JSON.stringify({ x, y: clamp(0.5 - (aim.pitch - middle.pitch) / SPAN_DOWN, 0, 1), c: centers }));
}

function connect() {
  clearTimeout(retry);
  if (ws) { ws.onclose = null; ws.close(); }
  screenHere = false;
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=phone&code=${code}`);
  ws.onmessage = (event) => {
    screenHere = JSON.parse(event.data).tv;
    say(screenHere ? "Connected. Aim at the middle and tap Center." : `No screen with code ${code}. Check it, or reload to retype.`);
  };
  ws.onclose = (event) => {
    screenHere = false;
    if (event.code === 4000) return say("Another phone took over. Reload to take it back.");
    say("Reconnecting…");
    retry = setTimeout(connect, 1000);
  };
}

// Keeps the phone from locking mid-aim, where the browser allows it.
async function stayAwake() {
  try { wakeLock = await navigator.wakeLock.request("screen"); } catch {}
}

startButton.onclick = async () => {
  code = input.value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return say("The code is 4 letters.");
  if (typeof DeviceOrientationEvent === "undefined") return say("This browser can't read motion. It needs an https page.");
  if (typeof DeviceOrientationEvent.requestPermission === "function") {
    const answer = await DeviceOrientationEvent.requestPermission().catch(() => "denied");
    if (answer !== "granted") return say("Motion access was not allowed. Close this tab, open it again and tap Allow.");
  }
  input.hidden = startButton.hidden = true;
  centerButton.hidden = false;
  addEventListener("deviceorientation", onMotion);
  connect();
  stayAwake();
  setTimeout(() => { if (!gotMotion) say("No motion data from this device."); }, 3000);
};

centerButton.onclick = () => { middle = aim; centers++; };

document.addEventListener("visibilitychange", () => { if (!document.hidden && startButton.hidden) stayAwake(); });
