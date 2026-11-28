// The way out of the parlor, and the house seen from the side.
const DOOR = { box: [90, 220, 260, 480], arrow: { x: 220, y: 470 }, reach: 150 }; // room units
const OPEN_SECONDS = 2; // of flashlight on the door until it is open
const SHUT_SECONDS = 0.6;
const ARROW_SECONDS = 5; // how long an arrow lasts when nobody points at it

const door = { open: 0, arrow: 0 }; // open runs from 0 to 1. arrow is the seconds it has left.

const onArrow = (aim) => Math.hypot(aim.x - DOOR.arrow.x, aim.y - DOOR.arrow.y) <= DOOR.reach;

function updateDoor(dt, aim, on) {
  const [left, top, width, height] = DOOR.box;
  const lit = on && aim.x > left - 20 && aim.x < left + width + 20 && aim.y > top - 20 && aim.y < top + height + 20;
  if (door.arrow > 0) door.arrow = lit || onArrow(aim) ? ARROW_SECONDS : door.arrow - dt;
  else {
    door.open = within(door.open + (lit ? dt / OPEN_SECONDS : -dt / SHUT_SECONDS), 0, 1);
    if (door.open === 1) door.arrow = ARROW_SECONDS;
  }
}

function shutDoor() {
  door.open = door.arrow = 0;
}

// Glows on its own, so it shows with the flashlight off.
function drawArrow(g, now, aim) {
  const size = (onArrow(aim) ? 1.2 : 1) + 0.04 * Math.sin(now / 320);
  g.save();
  g.globalAlpha = within(door.arrow, 0, 1); // fades over its last second
  g.translate(DOOR.arrow.x, DOOR.arrow.y);
  g.scale(size, size);
  g.shadowColor = "#ffd45a";
  g.shadowBlur = 40;
  g.fillStyle = "#ffe39a";
  g.beginPath();
  for (const [x, y] of [[-90, 0], [-10, -70], [-10, -30], [80, -30], [80, 30], [-10, 30], [-10, 70]]) g.lineTo(x, y);
  g.fill();
  g.restore();
}

const HOUSE = { width: 1280, height: 720 };
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// Only rooms marked open can be entered.
const ROOMS = [
  { name: "Attic", shape: [[487, 120], [793, 120], [1079, 250], [201, 250]], label: [418, 222] },
  { name: "Bedroom", shape: box(202, 262, 430, 180), label: [214, 284] },
  { name: "Nursery", shape: box(644, 262, 434, 180), label: [1004, 284] },
  { name: "Parlor", shape: box(202, 454, 590, 200), label: [214, 476], open: true },
  { name: "Kitchen", shape: box(804, 454, 274, 200), label: [992, 476] },
];
const houseArt = new Image();
houseArt.src = "/house.svg";

function inShape(shape, { x, y }) {
  let inside = false;
  shape.forEach(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

const roomAt = (point) => ROOMS.find((room) => inShape(room.shape, point));

// point is where the phone aims, in house units. The room there gets the moonlight.
function drawHouse(g, point) {
  if (houseArt.complete) g.drawImage(houseArt, 0, 0, HOUSE.width, HOUSE.height);
  const pointed = roomAt(point);
  for (const room of ROOMS) {
    g.beginPath();
    for (const [x, y] of room.shape) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = room === pointed ? "rgba(70, 90, 190, 0.14)" : "rgba(4, 6, 18, 0.68)";
    g.fill();
    if (room === pointed) {
      g.strokeStyle = "#aab8ff";
      g.lineWidth = 3;
      g.stroke();
    }
    const text = room === pointed && !room.open ? `${room.name} (locked)` : room.name;
    g.font = "15px system-ui, sans-serif";
    const wide = g.measureText(text).width + 18;
    const x = Math.min(room.label[0], 1070 - wide); // stays inside the house
    g.fillStyle = "rgba(5, 7, 18, 0.8)";
    g.fillRect(x, room.label[1] - 18, wide, 26);
    g.fillStyle = "#e6e9f7";
    g.fillText(text, x + 9, room.label[1]);
  }
  const moon = g.createRadialGradient(point.x, point.y, 0, point.x, point.y, 70);
  moon.addColorStop(0, "rgba(210, 220, 255, 0.5)");
  moon.addColorStop(1, "rgba(210, 220, 255, 0)");
  g.fillStyle = moon;
  g.fillRect(point.x - 70, point.y - 70, 140, 140);
}
