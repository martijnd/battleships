import { randomUUID } from "node:crypto";
import {
  ErrorCode,
  GameView,
  PlacedShip,
  Phase,
  Seat,
  Shot,
  allSunk,
  cellKey,
  inBounds,
  shipCells,
  sunkShips,
  validateFleet,
} from "@battleships/protocol";

interface PlayerState {
  token: string;
  connected: boolean;
  ships: PlacedShip[] | null;
  /** Shots this player has received. */
  shotsReceived: Shot[];
  /** Games won in this session. */
  wins: number;
  /** Asked to play again after a finished game. */
  wantsRematch: boolean;
}

export type Result<T = void> =
  | { ok: true; value: T }
  | { ok: false; code: ErrorCode; message: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (code: ErrorCode, message: string): Result<never> => ({
  ok: false,
  code,
  message,
});

const other = (seat: Seat): Seat => (seat === "p1" ? "p2" : "p1");

/**
 * One game of battleships. Pure state machine: no sockets, no timers.
 * waiting -> placing -> playing -> finished, and back to placing on a rematch.
 */
export class Game {
  readonly createdAt = Date.now();
  lastActivity = Date.now();

  private players: Partial<Record<Seat, PlayerState>> = {};
  private turn: Seat = "p1";
  private winner: Seat | null = null;

  constructor(readonly id: string) {}

  get phase(): Phase {
    const { p1, p2 } = this.players;
    if (this.winner) return "finished";
    if (!p1 || !p2) return "waiting";
    if (p1.ships && p2.ships) return "playing";
    return "placing";
  }

  hasConnectedPlayers(): boolean {
    return Object.values(this.players).some((p) => p?.connected);
  }

  /** Join as a new player, or rejoin an existing seat with its token. */
  join(token?: string): Result<{ seat: Seat; token: string }> {
    this.touch();
    if (token) {
      for (const seat of ["p1", "p2"] as const) {
        if (this.players[seat]?.token === token) {
          this.players[seat]!.connected = true;
          return ok({ seat, token });
        }
      }
    }
    const seat = (["p1", "p2"] as const).find((s) => !this.players[s]);
    if (!seat) return fail("game-full", "This game already has two players");
    const newToken = randomUUID();
    this.players[seat] = {
      token: newToken,
      connected: true,
      ships: null,
      shotsReceived: [],
      wins: 0,
      wantsRematch: false,
    };
    return ok({ seat, token: newToken });
  }

  disconnect(seat: Seat): void {
    const player = this.players[seat];
    if (player) player.connected = false;
    this.touch();
  }

  ready(seat: Seat, ships: PlacedShip[]): Result {
    this.touch();
    const player = this.players[seat];
    if (!player) return fail("not-joined", "You have not joined this game");
    if (this.phase === "playing" || this.phase === "finished") {
      return fail("wrong-phase", "The game has already started");
    }
    if (player.ships) return fail("already-ready", "You are already ready");
    const problem = validateFleet(ships);
    if (problem) return fail("invalid-fleet", problem);

    player.ships = ships;
    if (this.bothReady()) {
      this.turn = Math.random() < 0.5 ? "p1" : "p2";
    }
    return ok(undefined);
  }

  /** Take the fleet back to change it. Only possible until both players are ready. */
  unready(seat: Seat): Result {
    this.touch();
    const player = this.players[seat];
    if (!player) return fail("not-joined", "You have not joined this game");
    if (this.phase === "playing" || this.phase === "finished") {
      return fail("wrong-phase", "The game has already started");
    }
    if (!player.ships) return fail("not-ready", "You are not ready yet");
    player.ships = null;
    return ok(undefined);
  }

  /** Ask for another round. Once both players have asked, a fresh game starts. */
  rematch(seat: Seat): Result<{ started: boolean }> {
    this.touch();
    const player = this.players[seat];
    if (!player) return fail("not-joined", "You have not joined this game");
    if (this.phase !== "finished") return fail("wrong-phase", "The game is not over yet");
    player.wantsRematch = true;
    const { p1, p2 } = this.players;
    if (!p1?.wantsRematch || !p2?.wantsRematch) return ok({ started: false });

    for (const p of [p1, p2]) {
      p.ships = null;
      p.shotsReceived = [];
      p.wantsRematch = false;
    }
    this.winner = null;
    return ok({ started: true });
  }

  /** A hit keeps the turn, a miss passes it. */
  fire(seat: Seat, x: number, y: number): Result<{ hit: boolean }> {
    this.touch();
    if (!this.players[seat]) return fail("not-joined", "You have not joined this game");
    if (this.phase !== "playing") return fail("wrong-phase", "The game is not in progress");
    if (this.turn !== seat) return fail("not-your-turn", "It is not your turn");
    if (!inBounds({ x, y })) return fail("invalid-shot", "Out of bounds");

    const target = this.players[other(seat)]!;
    if (target.shotsReceived.some((s) => s.x === x && s.y === y)) {
      return fail("invalid-shot", "You already fired there");
    }

    const hit = target.ships!.some((ship) =>
      shipCells(ship).some((c) => cellKey(c) === cellKey({ x, y }))
    );
    target.shotsReceived.push({ x, y, hit });

    if (allSunk(target.ships!, target.shotsReceived)) {
      this.winner = seat;
      this.players[seat]!.wins++;
    } else if (!hit) {
      this.turn = other(seat);
    }
    return ok({ hit });
  }

  /** The snapshot a given player is allowed to see. */
  view(seat: Seat): GameView {
    const me = this.players[seat];
    const opponent = this.players[other(seat)];
    const finished = this.phase === "finished";
    return {
      id: this.id,
      phase: this.phase,
      you: seat,
      opponentConnected: opponent?.connected ?? false,
      youReady: !!me?.ships,
      opponentReady: !!opponent?.ships,
      yourTurn: this.phase === "playing" && this.turn === seat,
      winner: this.winner ? (this.winner === seat ? "you" : "opponent") : null,
      ships: me?.ships ?? [],
      shotsAtYou: me?.shotsReceived ?? [],
      yourShots: opponent?.shotsReceived ?? [],
      sunkOpponentShips:
        opponent?.ships ? sunkShips(opponent.ships, opponent.shotsReceived) : [],
      opponentShips: finished ? (opponent?.ships ?? null) : null,
      score: { you: me?.wins ?? 0, opponent: opponent?.wins ?? 0 },
      youWantRematch: !!me?.wantsRematch,
      opponentWantsRematch: !!opponent?.wantsRematch,
    };
  }

  private bothReady(): boolean {
    return !!(this.players.p1?.ships && this.players.p2?.ships);
  }

  private touch() {
    this.lastActivity = Date.now();
  }
}
