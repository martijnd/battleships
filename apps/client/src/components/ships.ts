import type { ShipKind } from "@battleships/protocol";

/** Candy hull colors, so every ship is recognisable at a glance. */
export const HULL: Record<ShipKind, string> = {
  carrier: "#ff8a3d",
  battleship: "#8b6cff",
  cruiser: "#2fd27a",
  submarine: "#ffd23f",
  destroyer: "#ff6fb5",
};
