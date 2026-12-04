import { shipCells, shipLength, type Coord, type PlacedShip } from "@battleships/protocol";

/**
 * The ship turned a quarter around `pivot`, one of its own cells, so the cell
 * you tapped stays covered. When that doesn't fit (edge of the board, another
 * ship), it slides along its new direction to the nearest spot that still
 * covers the pivot. Returns null when no turned position fits.
 */
export function turnAround(
  ship: PlacedShip,
  pivot: Coord,
  fits: (ship: PlacedShip) => boolean
): PlacedShip | null {
  const index = shipCells(ship).findIndex((c) => c.x === pivot.x && c.y === pivot.y);
  if (index < 0) return null;
  const orientation = ship.orientation === "h" ? "v" : "h";
  const length = shipLength(ship.kind);
  // Same index first (a true turn), then the nearest offsets either side.
  const offsets = Array.from({ length }, (_, i) => i).sort(
    (a, b) => Math.abs(a - index) - Math.abs(b - index) || a - b
  );
  for (const offset of offsets) {
    const turned: PlacedShip = {
      kind: ship.kind,
      orientation,
      x: orientation === "h" ? pivot.x - offset : pivot.x,
      y: orientation === "v" ? pivot.y - offset : pivot.y,
    };
    if (fits(turned)) return turned;
  }
  return null;
}
