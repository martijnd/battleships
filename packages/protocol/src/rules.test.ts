import { describe, expect, it } from "vitest";
import {
  FLEET,
  PlacedShip,
  allSunk,
  randomFleet,
  shipCells,
  sunkShips,
  validateFleet,
} from "./rules";

const goodFleet: PlacedShip[] = FLEET.map((s, i) => ({
  kind: s.kind,
  x: 0,
  y: i,
  orientation: "h",
}));

describe("shipCells", () => {
  it("extends right for horizontal and down for vertical", () => {
    expect(shipCells({ kind: "destroyer", x: 3, y: 4, orientation: "h" })).toEqual([
      { x: 3, y: 4 },
      { x: 4, y: 4 },
    ]);
    expect(shipCells({ kind: "destroyer", x: 3, y: 4, orientation: "v" })).toEqual([
      { x: 3, y: 4 },
      { x: 3, y: 5 },
    ]);
  });
});

describe("validateFleet", () => {
  it("accepts a legal fleet", () => {
    expect(validateFleet(goodFleet)).toBeNull();
  });
  it("rejects wrong ship count", () => {
    expect(validateFleet(goodFleet.slice(1))).toMatch(/Expected 5/);
  });
  it("rejects duplicate kinds", () => {
    const fleet = [...goodFleet.slice(0, 4), { ...goodFleet[0], y: 9 }];
    expect(validateFleet(fleet)).toMatch(/Missing|Duplicate/);
  });
  it("rejects out of bounds", () => {
    const fleet = goodFleet.map((s) => ({ ...s }));
    fleet[0].x = 6; // carrier length 5 -> x 6..10
    expect(validateFleet(fleet)).toMatch(/out of bounds/);
  });
  it("rejects overlap", () => {
    const fleet = goodFleet.map((s) => ({ ...s }));
    fleet[1].y = fleet[0].y;
    expect(validateFleet(fleet)).toMatch(/overlaps/);
  });
});

describe("sinking", () => {
  const shots = (cells: [number, number][]) =>
    cells.map(([x, y]) => ({ x, y, hit: true }));

  it("only reports fully hit ships as sunk", () => {
    const partial = shots([[0, 4]]); // one cell of the destroyer
    expect(sunkShips(goodFleet, partial)).toEqual([]);
    const full = shots([
      [0, 4],
      [1, 4],
    ]);
    expect(sunkShips(goodFleet, full).map((s) => s.kind)).toEqual(["destroyer"]);
  });
  it("detects when everything is sunk", () => {
    const all = goodFleet.flatMap((s) => shipCells(s)).map((c) => ({ ...c, hit: true }));
    expect(allSunk(goodFleet, all)).toBe(true);
    expect(allSunk(goodFleet, all.slice(1))).toBe(false);
  });
});

describe("randomFleet", () => {
  it("always produces a legal fleet", () => {
    for (let i = 0; i < 200; i++) expect(validateFleet(randomFleet())).toBeNull();
  });
});
