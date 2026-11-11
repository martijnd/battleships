/** Pure game rules shared by client and server. No I/O in here. */

export const BOARD_SIZE = 10;

export const FLEET = [
  { kind: "carrier", length: 5 },
  { kind: "battleship", length: 4 },
  { kind: "cruiser", length: 3 },
  { kind: "submarine", length: 3 },
  { kind: "destroyer", length: 2 },
] as const;

export type ShipKind = (typeof FLEET)[number]["kind"];
export type Orientation = "h" | "v";

export interface Coord {
  x: number;
  y: number;
}

export interface PlacedShip extends Coord {
  kind: ShipKind;
  orientation: Orientation;
}

export interface Shot extends Coord {
  hit: boolean;
}

export function shipLength(kind: ShipKind): number {
  return FLEET.find((s) => s.kind === kind)!.length;
}

/** All cells a ship occupies. (x, y) is the top-left cell. */
export function shipCells(ship: PlacedShip): Coord[] {
  const length = shipLength(ship.kind);
  return Array.from({ length }, (_, i) => ({
    x: ship.x + (ship.orientation === "h" ? i : 0),
    y: ship.y + (ship.orientation === "v" ? i : 0),
  }));
}

export function inBounds({ x, y }: Coord): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < BOARD_SIZE &&
    y < BOARD_SIZE
  );
}

export const cellKey = ({ x, y }: Coord) => `${x},${y}`;

/** Returns an error message, or null when the fleet is a legal placement. */
export function validateFleet(ships: PlacedShip[]): string | null {
  if (ships.length !== FLEET.length) {
    return `Expected ${FLEET.length} ships, got ${ships.length}`;
  }
  const kinds = new Set(ships.map((s) => s.kind));
  for (const { kind } of FLEET) {
    if (!kinds.has(kind)) return `Missing ship: ${kind}`;
  }
  if (kinds.size !== ships.length) return "Duplicate ship kinds";

  const occupied = new Set<string>();
  for (const ship of ships) {
    for (const cell of shipCells(ship)) {
      if (!inBounds(cell)) return `${ship.kind} is out of bounds`;
      const key = cellKey(cell);
      if (occupied.has(key)) return `${ship.kind} overlaps another ship`;
      occupied.add(key);
    }
  }
  return null;
}

/** Ships where every cell has been hit. */
export function sunkShips(ships: PlacedShip[], shots: Shot[]): PlacedShip[] {
  const hits = new Set(shots.filter((s) => s.hit).map(cellKey));
  return ships.filter((ship) => shipCells(ship).every((c) => hits.has(cellKey(c))));
}

export function allSunk(ships: PlacedShip[], shots: Shot[]): boolean {
  return ships.length > 0 && sunkShips(ships, shots).length === ships.length;
}

/** Random legal fleet, used for the "randomize" button. */
export function randomFleet(rand: () => number = Math.random): PlacedShip[] {
  for (;;) {
    const ships: PlacedShip[] = [];
    const occupied = new Set<string>();
    let ok = true;
    for (const { kind } of FLEET) {
      let placed = false;
      for (let attempt = 0; attempt < 100 && !placed; attempt++) {
        const orientation: Orientation = rand() < 0.5 ? "h" : "v";
        const ship: PlacedShip = {
          kind,
          orientation,
          x: Math.floor(rand() * BOARD_SIZE),
          y: Math.floor(rand() * BOARD_SIZE),
        };
        const cells = shipCells(ship);
        if (cells.every((c) => inBounds(c) && !occupied.has(cellKey(c)))) {
          cells.forEach((c) => occupied.add(cellKey(c)));
          ships.push(ship);
          placed = true;
        }
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (ok) return ships;
  }
}
