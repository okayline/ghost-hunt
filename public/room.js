// One wide room, drawn in its own units. screen.js decides which part of it shows.
const ROOM = { width: 3200, height: 900 };

// pose says how each thing that answers the light is moving right now.
function drawRoom(g, pose = {}) {
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const disc = (color, x, y, rx, ry = rx) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  const shape = (color, ...points) => {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  // draws something shifted by a slide or a jump
  const moved = (how = {}, draw) => {
    g.save();
    g.translate(how.dx || 0, how.dy || 0);
    draw(how);
    g.restore();
  };
  const arch = (color, x, y, w, h) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y + h);
    g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    g.lineTo(x + w, y + h);
    g.fill();
  };

  // wallpaper, wood panels and floor
  box("#4d3a63", 0, 0, ROOM.width, 700);
  for (let x = 20; x < ROOM.width; x += 90) {
    box("#59456f", x, 0, 34, 520);
    for (let y = 60; y < 500; y += 110) disc("#8a6fa6", x + 62, y + ((x / 90) % 2 ? 55 : 0), 7, 12);
  }
  box("#2c1d2f", 0, 0, ROOM.width, 28);
  box("#5a3524", 0, 520, ROOM.width, 180);
  box("#7a4c30", 0, 512, ROOM.width, 18);
  for (let x = 30; x < ROOM.width; x += 150) box("#46281b", x, 560, 105, 105);
  box("#6e4a2c", 0, 690, ROOM.width, 210);
  for (let y = 690, row = 0; y < ROOM.height; y += 42, row++) {
    box("#4a2f1b", 0, y, ROOM.width, 4);
    for (let x = (row * 137) % 330; x < ROOM.width; x += 330) box("#4a2f1b", x, y, 4, 42);
  }

  // door, swinging open on its left side
  const open = pose.door?.open || 0;
  arch("#2a1710", 90, 220, 260, 480);
  arch("#05030a", 110, 240, 220, 460);
  g.save();
  g.translate(110, 0);
  g.scale(1 - 0.8 * open, 1);
  g.translate(-110, 0);
  arch("#8a5632", 110, 240, 220, 460);
  box("#6d4126", 145, 360, 65, 130); box("#6d4126", 230, 360, 65, 130);
  box("#6d4126", 145, 520, 65, 140); box("#6d4126", 230, 520, 65, 140);
  disc("#e8c45a", 300, 505, 13);
  g.restore();

  // bookshelf
  box("#3b2114", 460, 180, 360, 520);
  const books = ["#b6453f", "#3f7fb6", "#4f9a5c", "#d3a13c", "#8a55a8", "#c9c2b0"];
  for (let shelf = 0; shelf < 4; shelf++) {
    const base = 300 + shelf * 125;
    for (let x = 482, i = shelf * 2; x < 780; i++) {
      const w = 18 + (i * 7) % 20;
      const h = 70 + (i * 13) % 32;
      const gap = shelf === 1 && x + w > 560 && x < 680; // room for the book with the bookmark
      if (i % 9 !== 7 && !gap) box(books[(i * 5 + shelf) % books.length], x, base - h, w, h);
      x += w + 4;
    }
    box("#7a4c30", 470, base, 340, 14);
  }

  // the book with the bookmark
  const book = pose.book || {};
  g.save();
  g.translate(620 + (book.dx || 0), 375 + (book.dy || 0));
  g.rotate(book.turn || 0);
  box("#d3a13c", -17, -50, 34, 100);
  box("#f1d58a", -17, -34, 34, 8); box("#f1d58a", -17, 28, 34, 8);
  g.translate(0, 48);
  g.rotate(book.sway || 0);
  shape("#e0485a", [-6, 0], [6, 0], [6, 52], [0, 43], [-6, 52]);
  g.restore();

  // tall clock
  moved(pose.clock, ({ angle = 0 }) => {
    box("#4a2a18", 930, 230, 150, 470);
    disc("#4a2a18", 1005, 230, 75);
    disc("#efe6c8", 1005, 262, 55);
    g.strokeStyle = "#24140c"; g.lineWidth = 7;
    g.beginPath(); g.moveTo(1005, 222); g.lineTo(1005, 262); g.lineTo(1035, 276); g.stroke();
    box("#22130b", 960, 360, 90, 250);
    g.translate(1005, 362);
    g.rotate(angle);
    box("#d9b24c", -3, 0, 6, 170);
    disc("#d9b24c", 0, 183, 26);
  });

  // window with moon and curtains
  arch("#2b1a10", 1290, 100, 340, 420);
  arch("#16264a", 1310, 120, 300, 385);
  disc("#f4f1d0", 1530, 220, 42); disc("#16264a", 1512, 208, 36);
  for (const [x, y] of [[1360, 220], [1400, 340], [1470, 290], [1570, 380], [1350, 430], [1450, 180]]) disc("#fff", x, y, 4);
  box("#2b1a10", 1455, 125, 10, 385); box("#2b1a10", 1310, 315, 300, 10);
  shape("#8e2f46", [1240, 90], [1360, 90], [1330, 330], [1285, 420], [1330, 640], [1240, 640]);
  shape("#8e2f46", [1680, 90], [1560, 90], [1590, 330], [1635, 420], [1590, 640], [1680, 640]);
  box("#d9b24c", 1210, 80, 500, 14);

  // portraits
  for (const [x, y, w, h, back] of [[1790, 170, 150, 200, "#2f5a54"], [1990, 120, 120, 150, "#6a3a3a"], [2900, 150, 170, 220, "#34466e"]]) {
    box("#d9b24c", x, y, w, h);
    box(back, x + 14, y + 14, w - 28, h - 28);
    disc("#d8c3a5", x + w / 2, y + h * 0.42, w * 0.17, w * 0.2);
    shape("#1d1720", [x + 24, y + h - 14], [x + w / 2, y + h * 0.58], [x + w - 24, y + h - 14]);
    disc("#1d1720", x + w * 0.43, y + h * 0.41, 4); disc("#1d1720", x + w * 0.57, y + h * 0.41, 4);
  }

  // rug, armchair and side table
  disc("#7d2c38", 1620, 790, 520, 85); disc("#b5894a", 1620, 790, 450, 66); disc("#5c2431", 1620, 790, 400, 54);
  moved(pose.chair, ({ sink = 0 }) => {
    box("#2f6b5e", 1800, 470, 230, 250);
    disc("#2f6b5e", 1915, 480, 115, 70);
    box("#3d8575", 1790, 630, 250, 70);
    box("#56a893", 1820, 590 + sink, 190, 44 - sink);
    disc("#255449", 1790, 610, 42); disc("#255449", 2040, 610, 42);
    box("#255449", 1755, 610, 70, 130); box("#255449", 2005, 610, 70, 130);
  });
  box("#7a4c30", 2110, 600, 150, 18); box("#4a2a18", 2175, 615, 18, 135); disc("#4a2a18", 2184, 752, 55, 12);
  moved(pose.candle, ({ flame = 0 }) => {
    box("#d9b24c", 2170, 555, 28, 45); box("#efe6c8", 2176, 495, 16, 62); disc("#24140c", 2184, 490, 3, 8);
    if (flame > 0) {
      disc("#ff9a2e", 2184, 490 - 24 * flame, 13 * flame, 28 * flame);
      disc("#fff0a8", 2184, 490 - 15 * flame, 6 * flame, 15 * flame);
    }
  });

  // fireplace
  box("#8b8494", 2400, 350, 400, 360);
  for (let y = 380; y < 700; y += 55) box("#6d6678", 2400, y, 400, 5);
  box("#a9a2b3", 2370, 320, 460, 38);
  arch("#120b10", 2475, 450, 250, 260);
  shape("#5a3524", [2510, 700], [2680, 650], [2690, 675], [2520, 710]);
  shape("#46281b", [2520, 650], [2690, 700], [2680, 712], [2510, 675]);
  disc("#e9e2d0", 2465, 292, 26, 30); disc("#24140c", 2456, 290, 6); disc("#24140c", 2475, 290, 6);
  box("#4f9a8a", 2690, 245, 44, 75); disc("#4f9a8a", 2712, 245, 30, 14);

  // chandelier and cobwebs
  box("#a8853a", 1062, 28, 8, 110);
  box("#d9b24c", 956, 138, 220, 12);
  for (const x of [962, 1030, 1102, 1170]) { box("#efe6c8", x - 6, 100, 12, 40); disc("#d9b24c", x, 150, 15, 10); }
  g.strokeStyle = "#b9b3c7"; g.lineWidth = 2;
  for (const [cx, dir] of [[0, 1], [ROOM.width, -1]]) {
    for (let a = 0; a <= 4; a++) {
      g.beginPath(); g.moveTo(cx, 28); g.lineTo(cx + dir * 190 * Math.cos(a * Math.PI / 8), 28 + 190 * Math.sin(a * Math.PI / 8)); g.stroke();
    }
    for (let r = 55; r < 190; r += 40) {
      g.beginPath(); g.arc(cx, 28, r, dir > 0 ? 0 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI); g.stroke();
    }
  }
}
