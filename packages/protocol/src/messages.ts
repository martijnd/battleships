import { z } from "zod";
import { BOARD_SIZE, FLEET } from "./rules";

const kind = z.enum(FLEET.map((s) => s.kind) as [string, ...string[]]) as z.ZodType<
  (typeof FLEET)[number]["kind"]
>;
const coord = z.number().int().min(0).max(BOARD_SIZE - 1);

export const placedShipSchema = z.object({
  kind,
  x: coord,
  y: coord,
  orientation: z.enum(["h", "v"]),
});

export const gameIdSchema = z.string().regex(/^[A-Z0-9]{6}$/);

// ---- client -> server ----

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("join"),
    gameId: gameIdSchema,
    /** Session token from a previous join; lets a player rejoin after a refresh. */
    token: z.string().min(1).max(100).optional(),
  }),
  z.object({
    type: z.literal("ready"),
    ships: z.array(placedShipSchema).max(FLEET.length),
  }),
  /** Take back a submitted fleet to change it, while the opponent is still placing. */
  z.object({ type: z.literal("unready") }),
  z.object({ type: z.literal("fire"), x: coord, y: coord }),
  /** After a game: ask for another round. Starts once both players have asked. */
  z.object({ type: z.literal("rematch") }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

// ---- server -> client ----

/** WebSocket close code sent to a socket replaced by a newer one for the same seat. */
export const CLOSE_REPLACED = 4000;

export type Seat = "p1" | "p2";
export type Phase = "waiting" | "placing" | "playing" | "finished";

export interface GameView {
  id: string;
  phase: Phase;
  you: Seat;
  opponentConnected: boolean;
  youReady: boolean;
  opponentReady: boolean;
  yourTurn: boolean;
  winner: "you" | "opponent" | null;
  /** Your own fleet (empty until you've readied up). */
  ships: z.infer<typeof placedShipSchema>[];
  /** Shots the opponent has fired at you. */
  shotsAtYou: { x: number; y: number; hit: boolean }[];
  /** Shots you have fired at the opponent. */
  yourShots: { x: number; y: number; hit: boolean }[];
  /** Opponent ships you have sunk. */
  sunkOpponentShips: z.infer<typeof placedShipSchema>[];
  /** Opponent's full fleet, only revealed once the game is finished. */
  opponentShips: z.infer<typeof placedShipSchema>[] | null;
  /** Games won by each side in this session. */
  score: { you: number; opponent: number };
  /** After a game: who has asked to play again. */
  youWantRematch: boolean;
  opponentWantsRematch: boolean;
}

export type ErrorCode =
  | "bad-message"
  | "not-found"
  | "game-full"
  | "not-joined"
  | "wrong-phase"
  | "not-your-turn"
  | "invalid-fleet"
  | "invalid-shot"
  | "already-ready"
  | "not-ready";

export type ServerMessage =
  | { type: "joined"; token: string; view: GameView }
  | { type: "state"; view: GameView }
  | { type: "error"; code: ErrorCode; message: string };
