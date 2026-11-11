import { Shot, cellKey } from "@battleships/protocol";
import type { CellState } from "./Grid.vue";

/** Pegs for a list of shots. */
export function shotCells(shots: Shot[]): Map<string, CellState> {
  return new Map(shots.map((s) => [cellKey(s), s.hit ? "hit" : "miss"] as const));
}
