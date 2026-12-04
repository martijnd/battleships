import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import dotenv from "dotenv";
import {
  CLOSE_REPLACED,
  ClientMessage,
  ErrorCode,
  Seat,
  ServerMessage,
  clientMessageSchema,
} from "@battleships/protocol";
import { Game } from "./game";
import { GameRegistry } from "./registry";
import { serveStatic } from "./static";

dotenv.config();

const PORT = Number(process.env.PORT ?? process.env.APP_PORT ?? 3004);
const CLIENT_DIST = resolve(process.env.CLIENT_DIST ?? "../client/dist");

const registry = new GameRegistry();
const connections = new WeakMap<WebSocket, Connection>();
/** Live sockets per game, per seat. */
const sockets = new WeakMap<Game, Partial<Record<Seat, WebSocket>>>();

interface Connection {
  game?: Game;
  seat?: Seat;
  alive: boolean;
}

function send(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function sendError(ws: WebSocket, code: ErrorCode, message: string) {
  send(ws, { type: "error", code, message });
}

function broadcast(game: Game) {
  const live = sockets.get(game) ?? {};
  for (const seat of ["p1", "p2"] as const) {
    const ws = live[seat];
    if (ws) send(ws, { type: "state", view: game.view(seat) });
  }
}

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://x");

  if (pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, games: registry.size }));
    return;
  }
  if (pathname === "/api/games" && req.method === "POST") {
    const game = registry.create();
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id: game.id }));
    return;
  }
  if (existsSync(CLIENT_DIST)) {
    serveStatic(CLIENT_DIST, req, res);
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found\n");
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

wss.on("connection", (ws) => {
  const conn: Connection = { alive: true };
  connections.set(ws, conn);
  ws.on("pong", () => (conn.alive = true));

  ws.on("message", (raw) => {
    let json: unknown;
    try {
      json = JSON.parse(raw.toString());
    } catch {
      return sendError(ws, "bad-message", "Invalid JSON");
    }
    const parsed = clientMessageSchema.safeParse(json);
    if (!parsed.success) return sendError(ws, "bad-message", "Invalid message");
    handle(ws, conn, parsed.data);
  });

  ws.on("close", () => {
    const { game, seat } = conn;
    if (!game || !seat) return;
    const live = sockets.get(game);
    // Ignore if this seat has already been taken over by a newer socket.
    if (live?.[seat] !== ws) return;
    delete live[seat];
    game.disconnect(seat);
    broadcast(game);
  });
});

function handle(ws: WebSocket, conn: Connection, msg: ClientMessage) {
  if (msg.type === "join") {
    if (conn.game) return sendError(ws, "bad-message", "Already joined a game");
    const game = registry.get(msg.gameId);
    if (!game) return sendError(ws, "not-found", "Game not found");
    const result = game.join(msg.token);
    if (!result.ok) return sendError(ws, result.code, result.message);

    const live = sockets.get(game) ?? {};
    sockets.set(game, live);
    // A rejoin replaces any stale socket for the same seat.
    const previous = live[result.value.seat];
    live[result.value.seat] = ws;
    previous?.close(CLOSE_REPLACED, "replaced");

    conn.game = game;
    conn.seat = result.value.seat;
    send(ws, {
      type: "joined",
      token: result.value.token,
      view: game.view(result.value.seat),
    });
    broadcast(game);
    return;
  }

  const { game, seat } = conn;
  if (!game || !seat) return sendError(ws, "not-joined", "Join a game first");

  const result =
    msg.type === "ready"
      ? game.ready(seat, msg.ships)
      : msg.type === "unready"
        ? game.unready(seat)
        : msg.type === "rematch"
          ? game.rematch(seat)
          : game.fire(seat, msg.x, msg.y);
  if (!result.ok) return sendError(ws, result.code, result.message);
  broadcast(game);
}

// Terminate sockets that miss a pong. Also keeps the reverse proxy from
// timing out idle connections.
setInterval(() => {
  for (const ws of wss.clients) {
    const conn = connections.get(ws);
    if (conn && !conn.alive) {
      ws.terminate();
      continue;
    }
    if (conn) conn.alive = false;
    ws.ping();
  }
}, 30_000).unref();

setInterval(() => registry.sweep(), 60_000).unref();

server.listen(PORT, () => console.log(`Listening on :${PORT}`));
