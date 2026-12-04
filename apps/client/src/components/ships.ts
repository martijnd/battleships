import type { ShipKind } from "@battleships/protocol";

/**
 * Grey moulded-plastic ships, like the pieces of a travel board game. Each
 * kind is a slightly different grey; length tells them apart in the lists.
 */
export const HULL: Record<ShipKind, string> = {
  carrier: "#a7aeb3",
  battleship: "#9aa2a8",
  cruiser: "#b1b7bb",
  submarine: "#8f979d",
  destroyer: "#a3aaaf",
};
