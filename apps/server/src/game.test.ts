import { describe, expect, it } from "vitest";
import { FLEET, PlacedShip, Seat, shipCells } from "@battleships/protocol";
import { Game } from "./game";

// Fleet laid out in rows 0..4, all horizontal from x=0.
const fleet: PlacedShip[] = FLEET.map((s, i) => ({
  kind: s.kind,
  x: 0,
  y: i,
  orientation: "h",
}));
const allCells = fleet.flatMap((s) => shipCells(s));

function startedGame() {
  const game = new Game("ABC234");
  const a = game.join();
  const b = game.join();
  if (!a.ok || !b.ok) throw new Error("join failed");
  game.ready("p1", fleet);
  game.ready("p2", fleet);
  return game;
}

/** Fire at an empty cell so the turn passes. */
const miss = (game: Game, seat: "p1" | "p2") => game.fire(seat, 9, 9);

describe("joining", () => {
  it("seats two players and rejects a third", () => {
    const game = new Game("ABC234");
    expect(game.join()).toMatchObject({ ok: true, value: { seat: "p1" } });
    expect(game.join()).toMatchObject({ ok: true, value: { seat: "p2" } });
    expect(game.join()).toMatchObject({ ok: false, code: "game-full" });
  });

  it("lets a player rejoin their seat with the token", () => {
    const game = new Game("ABC234");
    const first = game.join();
    if (!first.ok) throw new Error();
    game.disconnect("p1");
    const again = game.join(first.value.token);
    expect(again).toMatchObject({ ok: true, value: { seat: "p1" } });
  });

  it("does not hand out a seat for a bogus token when full", () => {
    const game = new Game("ABC234");
    game.join();
    game.join();
    expect(game.join("nope")).toMatchObject({ ok: false, code: "game-full" });
  });
});

describe("phases", () => {
  it("moves waiting -> placing -> playing", () => {
    const game = new Game("ABC234");
    game.join();
    expect(game.phase).toBe("waiting");
    game.join();
    expect(game.phase).toBe("placing");
    game.ready("p1", fleet);
    expect(game.phase).toBe("placing");
    game.ready("p2", fleet);
    expect(game.phase).toBe("playing");
  });

  it("rejects an illegal fleet and double-ready", () => {
    const game = new Game("ABC234");
    game.join();
    game.join();
    expect(game.ready("p1", fleet.slice(1))).toMatchObject({
      ok: false,
      code: "invalid-fleet",
    });
    expect(game.ready("p1", fleet).ok).toBe(true);
    expect(game.ready("p1", fleet)).toMatchObject({ ok: false, code: "already-ready" });
  });

  it("can ready up before the opponent arrives", () => {
    const game = new Game("ABC234");
    game.join();
    expect(game.ready("p1", fleet).ok).toBe(true);
    game.join();
    expect(game.ready("p2", fleet).ok).toBe(true);
    expect(game.phase).toBe("playing");
  });
});

describe("firing", () => {
  it("rejects firing before the game starts", () => {
    const game = new Game("ABC234");
    game.join();
    game.join();
    expect(game.fire("p1", 0, 0)).toMatchObject({ ok: false, code: "wrong-phase" });
  });

  it("enforces turn order", () => {
    const game = startedGame();
    const first = game.view("p1").yourTurn ? "p1" : "p2";
    const second = first === "p1" ? "p2" : "p1";
    expect(game.fire(second, 0, 0)).toMatchObject({ ok: false, code: "not-your-turn" });
    expect(game.fire(first, 9, 9).ok).toBe(true);
  });

  it("keeps the turn on a hit and passes it on a miss", () => {
    const game = startedGame();
    const first = game.view("p1").yourTurn ? "p1" : "p2";
    const second = first === "p1" ? "p2" : "p1";
    expect(game.fire(first, 0, 0)).toMatchObject({ ok: true, value: { hit: true } });
    expect(game.view(first).yourTurn).toBe(true);
    expect(game.fire(first, 9, 9)).toMatchObject({ ok: true, value: { hit: false } });
    expect(game.view(second).yourTurn).toBe(true);
  });

  it("rejects repeat and out-of-bounds shots", () => {
    const game = startedGame();
    const first = game.view("p1").yourTurn ? "p1" : "p2";
    game.fire(first, 0, 0); // hit, keeps turn
    expect(game.fire(first, 0, 0)).toMatchObject({ ok: false, code: "invalid-shot" });
    expect(game.fire(first, 10, 0)).toMatchObject({ ok: false, code: "invalid-shot" });
  });
});

describe("winning", () => {
  it("finishes when every ship is sunk and reveals the fleets", () => {
    const game = startedGame();
    const first = game.view("p1").yourTurn ? "p1" : "p2";
    const second = first === "p1" ? "p2" : "p1";
    for (const { x, y } of allCells) game.fire(first, x, y);

    expect(game.phase).toBe("finished");
    expect(game.view(first).winner).toBe("you");
    expect(game.view(second).winner).toBe("opponent");
    expect(game.view(second).opponentShips).toHaveLength(5);
    expect(game.fire(first, 9, 9)).toMatchObject({ ok: false, code: "wrong-phase" });
  });

  it("reports sunk ships along the way", () => {
    const game = startedGame();
    const first = game.view("p1").yourTurn ? "p1" : "p2";
    game.fire(first, 0, 4);
    game.fire(first, 1, 4);
    expect(game.view(first).sunkOpponentShips.map((s) => s.kind)).toEqual(["destroyer"]);
  });
});

describe("information hiding", () => {
  it("never reveals the opponent's fleet during play", () => {
    const game = startedGame();
    expect(game.view("p1").opponentShips).toBeNull();
    expect(game.view("p1").sunkOpponentShips).toEqual([]);
  });
});

describe("disconnects", () => {
  it("reflects the opponent's connection state", () => {
    const game = startedGame();
    expect(game.view("p1").opponentConnected).toBe(true);
    game.disconnect("p2");
    expect(game.view("p1").opponentConnected).toBe(false);
    void miss;
  });
});

describe("changing a submitted fleet", () => {
  it("lets a ready player unready while the opponent is still placing", () => {
    const game = new Game("ABC234");
    game.join();
    game.join();
    game.ready("p1", fleet);
    expect(game.unready("p1").ok).toBe(true);
    expect(game.view("p1").youReady).toBe(false);
    expect(game.view("p1").ships).toEqual([]);
    expect(game.view("p2").opponentReady).toBe(false);
    // Readying again with a changed fleet works.
    const moved = fleet.map((s) => ({ ...s, y: s.y + 5 }));
    expect(game.ready("p1", moved).ok).toBe(true);
    expect(game.view("p1").ships).toEqual(moved);
  });

  it("rejects unready when not ready or once the game has started", () => {
    const game = new Game("ABC234");
    game.join();
    game.join();
    expect(game.unready("p1")).toMatchObject({ ok: false, code: "not-ready" });
    game.ready("p1", fleet);
    game.ready("p2", fleet);
    expect(game.unready("p1")).toMatchObject({ ok: false, code: "wrong-phase" });
  });
});

describe("rematch and score", () => {
  function finishedGame() {
    const game = startedGame();
    const first: Seat = game.view("p1").yourTurn ? "p1" : "p2";
    for (const { x, y } of allCells) game.fire(first, x, y);
    return { game, winner: first, loser: (first === "p1" ? "p2" : "p1") as Seat };
  }

  it("counts wins for each side", () => {
    const { game, winner, loser } = finishedGame();
    expect(game.view(winner).score).toEqual({ you: 1, opponent: 0 });
    expect(game.view(loser).score).toEqual({ you: 0, opponent: 1 });
  });

  it("only starts a new round once both players ask, keeping the score", () => {
    const { game, winner, loser } = finishedGame();
    expect(game.rematch(winner)).toMatchObject({ ok: true, value: { started: false } });
    expect(game.phase).toBe("finished");
    expect(game.view(loser).opponentWantsRematch).toBe(true);
    expect(game.view(winner).youWantRematch).toBe(true);

    expect(game.rematch(loser)).toMatchObject({ ok: true, value: { started: true } });
    const view = game.view(winner);
    expect(view.phase).toBe("placing");
    expect(view).toMatchObject({
      winner: null,
      youReady: false,
      opponentReady: false,
      ships: [],
      shotsAtYou: [],
      yourShots: [],
      sunkOpponentShips: [],
      opponentShips: null,
      youWantRematch: false,
      opponentWantsRematch: false,
      score: { you: 1, opponent: 0 },
    });

    game.ready("p1", fleet);
    game.ready("p2", fleet);
    expect(game.phase).toBe("playing");
  });

  it("rejects a rematch before the game is over", () => {
    const game = startedGame();
    expect(game.rematch("p1")).toMatchObject({ ok: false, code: "wrong-phase" });
  });
});
