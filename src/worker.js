// Passes messages between a phone and a screen. Nothing is saved.
import { DurableObject } from "cloudflare:workers";

const ROLES = ["tv", "phone"];
const REPLACED = 4000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/ws") return env.ASSETS.fetch(request);
    const code = url.searchParams.get("code") || "";
    if (!/^[A-Z]{4}$/.test(code) || !ROLES.includes(url.searchParams.get("role"))) {
      return new Response("Bad request", { status: 400 });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    return env.ROOM.getByName(code).fetch(request);
  },
};

// One room per code: one screen and one phone. A newer one takes the older one's place.
export class Room extends DurableObject {
  fetch(request) {
    const role = new URL(request.url).searchParams.get("role");
    const [client, server] = Object.values(new WebSocketPair());
    const old = this.ctx.getWebSockets(role);
    this.ctx.acceptWebSocket(server, [role]);
    for (const ws of old) ws.close(REPLACED, "replaced");
    this.tellWhoIsHere(old);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > 100) return;
    const other = this.ctx.getTags(ws).includes("phone") ? "tv" : "phone";
    for (const peer of this.ctx.getWebSockets(other)) send(peer, message);
  }

  webSocketClose(ws) {
    try { ws.close(1000); } catch {}
    this.tellWhoIsHere([ws]);
  }

  webSocketError(ws) {
    this.tellWhoIsHere([ws]);
  }

  tellWhoIsHere(gone) {
    const here = (role) => this.ctx.getWebSockets(role).some((ws) => !gone.includes(ws));
    const message = JSON.stringify({ tv: here("tv"), phone: here("phone") });
    for (const ws of this.ctx.getWebSockets()) if (!gone.includes(ws)) send(ws, message);
  }
}

function send(ws, message) {
  try { ws.send(message); } catch {}
}
