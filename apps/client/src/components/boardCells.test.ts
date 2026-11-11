import { describe, expect, it } from "vitest";
import { shotCells } from "./boardCells";

describe("shotCells", () => {
  it("maps shots to hit and miss pegs keyed by coordinate", () => {
    const cells = shotCells([
      { x: 2, y: 3, hit: true },
      { x: 0, y: 0, hit: false },
    ]);
    expect(cells.get("2,3")).toBe("hit");
    expect(cells.get("0,0")).toBe("miss");
    expect(cells.size).toBe(2);
  });

  it("is empty with no shots", () => {
    expect(shotCells([]).size).toBe(0);
  });
});
