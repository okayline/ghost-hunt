const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => letters[n % letters.length]).join("");
const dot = document.getElementById("dot");
const statusLine = document.getElementById("status");
document.getElementById("code").textContent = code;

function connect() {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=tv&code=${code}`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if ("phone" in data) {
      dot.hidden = !data.phone;
      statusLine.textContent = data.phone ? "Phone connected" : `On your phone, open ${location.host}/phone and type:`;
    } else {
      // x and y run from 0 to 1 across the screen
      dot.style.left = `${data.x * 100}%`;
      dot.style.top = `${data.y * 100}%`;
    }
  };
  ws.onclose = (event) => {
    dot.hidden = true;
    if (event.code === 4000) return;
    statusLine.textContent = "Reconnecting…";
    setTimeout(connect, 1000);
  };
}
connect();
