import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "node:child_process";
import { WebSocket } from "ws";
import { FLEET, PlacedShip, ServerMessage, shipCells } from "@battleships/protocol";

const PORT = 3999;
let proc: ChildProcess;

const fleet: PlacedShip[] = FLEET.map((s, i) => ({ kind: s.kind, x: 0, y: i, orientation: "h" }));

beforeAll(async () => {
  proc = spawn("pnpm", ["exec", "tsx", "src/index.ts"], {
    env: { ...process.env, PORT: String(PORT), CLIENT_DIST: "/nonexistent" },
    stdio: "pipe",
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
afterAll(() => proc.kill());

class Client {
  ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  inbox: ServerMessage[] = [];
  constructor() {
    this.ws.on("message", (d) => this.inbox.push(JSON.parse(d.toString())));
  }
  open = () => new Promise<void>((r) => this.ws.once("open", () => r()));
  send = (m: object) => this.ws.send(JSON.stringify(m));
  async next(pred: (m: ServerMessage) => boolean): Promise<ServerMessage> {
    for (let i = 0; i < 100; i++) {
      const idx = this.inbox.findIndex(pred);
      if (idx >= 0) return this.inbox.splice(idx, 1)[0];
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("timed out waiting for message");
  }
}

describe("full game over websockets", () => {
  it("plays a game to completion", async () => {
    const { id } = (await (
      await fetch(`http://localhost:${PORT}/api/games`, { method: "POST" })
    ).json()) as { id: string };

    const a = new Client();
    const b = new Client();
    await Promise.all([a.open(), b.open()]);
    a.send({ type: "join", gameId: id });
    b.send({ type: "join", gameId: id });
    await a.next((m) => m.type === "joined");
    await b.next((m) => m.type === "joined");

    a.send({ type: "ready", ships: fleet });
    b.send({ type: "ready", ships: fleet });

    const find = async (c: Client) =>
      (await c.next((m) => m.type === "state" && m.view.phase === "playing")) as Extract<
        ServerMessage,
        { type: "state" }
      >;
    const [sa] = await Promise.all([find(a), find(b)]);
    const shooter = sa.view.yourTurn ? a : b;
    const other = shooter === a ? b : a;

    // Out-of-turn shot is rejected.
    other.send({ type: "fire", x: 0, y: 0 });
    expect((await other.next((m) => m.type === "error")) as any).toMatchObject({
      code: "not-your-turn",
    });

    for (const c of fleet.flatMap(shipCells)) shooter.send({ type: "fire", ...c });
    const done = (await shooter.next(
      (m) => m.type === "state" && m.view.phase === "finished"
    )) as Extract<ServerMessage, { type: "state" }>;
    expect(done.view.winner).toBe("you");
    a.ws.close();
    b.ws.close();
  });

  it("rejects malformed input and unknown games", async () => {
    const c = new Client();
    await c.open();
    c.ws.send("not json");
    expect(await c.next((m) => m.type === "error")).toMatchObject({ code: "bad-message" });
    c.send({ type: "join", gameId: "ZZZZZZ" });
    expect(await c.next((m) => m.type === "error")).toMatchObject({ code: "not-found" });
    c.ws.close();
  });

  it("lets a player rejoin after a dropped connection", async () => {
    const { id } = (await (
      await fetch(`http://localhost:${PORT}/api/games`, { method: "POST" })
    ).json()) as { id: string };
    const a = new Client();
    await a.open();
    a.send({ type: "join", gameId: id });
    const joined = (await a.next((m) => m.type === "joined")) as Extract<ServerMessage, { type: "joined" }>;
    a.ws.close();
    const again = new Client();
    await again.open();
    again.send({ type: "join", gameId: id, token: joined.token });
    expect(await again.next((m) => m.type === "joined")).toMatchObject({
      view: { you: "p1" },
    });
    again.ws.close();
  });

  it("closes the old socket with a distinct code when the same player joins again", async () => {
    const { id } = (await (
      await fetch(`http://localhost:${PORT}/api/games`, { method: "POST" })
    ).json()) as { id: string };
    const first = new Client();
    await first.open();
    first.send({ type: "join", gameId: id });
    const joined = (await first.next((m) => m.type === "joined")) as Extract<
      ServerMessage,
      { type: "joined" }
    >;
    const closed = new Promise<number>((resolve) => first.ws.once("close", (code) => resolve(code)));

    const second = new Client();
    await second.open();
    second.send({ type: "join", gameId: id, token: joined.token });
    await second.next((m) => m.type === "joined");

    expect(await closed).toBe(4000);
    second.ws.close();
  });
});
