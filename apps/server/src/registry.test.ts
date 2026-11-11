import { describe, expect, it } from "vitest";
import { GameRegistry } from "./registry";

describe("GameRegistry", () => {
  it("creates games with readable 6-char ids", () => {
    const registry = new GameRegistry();
    const game = registry.create();
    expect(game.id).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(registry.get(game.id)).toBe(game);
  });

  it("sweeps abandoned games but keeps active ones", () => {
    const registry = new GameRegistry();
    const abandoned = registry.create();
    const active = registry.create();
    abandoned.join();
    abandoned.disconnect("p1");
    active.join(); // still connected

    const later = Date.now() + 11 * 60_000;
    const removed = registry.sweep(later);
    expect(removed).toEqual([abandoned.id]);
    expect(registry.get(active.id)).toBe(active);
  });

  it("sweeps games past the max age even if connected", () => {
    const registry = new GameRegistry();
    const game = registry.create();
    game.join();
    expect(registry.sweep(Date.now() + 25 * 3600_000)).toEqual([game.id]);
  });
});
