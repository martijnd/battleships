import { describe, expect, it } from "vitest";
import { inBounds, shipCells, type PlacedShip } from "@battleships/protocol";
import { turnAround } from "./placement";

const onBoard = (s: PlacedShip) => shipCells(s).every(inBounds);

describe("turnAround", () => {
  it("turns a ship around the tapped cell", () => {
    const cruiser: PlacedShip = { kind: "cruiser", x: 3, y: 5, orientation: "h" };
    // Tapped the middle cell (4,5): it becomes the middle of a vertical ship.
    expect(turnAround(cruiser, { x: 4, y: 5 }, onBoard)).toEqual({
      kind: "cruiser",
      x: 4,
      y: 4,
      orientation: "v",
    });
  });

  it("turns back the other way", () => {
    const cruiser: PlacedShip = { kind: "cruiser", x: 4, y: 4, orientation: "v" };
    expect(turnAround(cruiser, { x: 4, y: 5 }, onBoard)).toEqual({
      kind: "cruiser",
      x: 3,
      y: 5,
      orientation: "h",
    });
  });

  it("slides away from the edge so it stays on the board", () => {
    const carrier: PlacedShip = { kind: "carrier", x: 0, y: 0, orientation: "h" };
    // A true turn around (2,0) would stick out above the board.
    const turned = turnAround(carrier, { x: 2, y: 0 }, onBoard);
    expect(turned).toEqual({ kind: "carrier", x: 2, y: 0, orientation: "v" });
  });

  it("returns null when no turned position fits", () => {
    const destroyer: PlacedShip = { kind: "destroyer", x: 0, y: 0, orientation: "h" };
    expect(turnAround(destroyer, { x: 0, y: 0 }, () => false)).toBeNull();
  });

  it("returns null for a cell the ship doesn't cover", () => {
    const destroyer: PlacedShip = { kind: "destroyer", x: 0, y: 0, orientation: "h" };
    expect(turnAround(destroyer, { x: 5, y: 5 }, onBoard)).toBeNull();
  });
});
