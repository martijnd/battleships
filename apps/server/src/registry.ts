import { randomInt } from "node:crypto";
import { Game } from "./game";

// No 0/O/1/I so codes are easy to read out loud.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class GameRegistry {
  private games = new Map<string, Game>();

  create(): Game {
    let id: string;
    do {
      id = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    } while (this.games.has(id));
    const game = new Game(id);
    this.games.set(id, game);
    return game;
  }

  get(id: string): Game | undefined {
    return this.games.get(id);
  }

  get size(): number {
    return this.games.size;
  }

  /** Drop abandoned games. Returns the ids removed. */
  sweep(now = Date.now(), idleMs = 10 * 60_000, maxAgeMs = 24 * 3600_000): string[] {
    const removed: string[] = [];
    for (const [id, game] of this.games) {
      const abandoned = !game.hasConnectedPlayers() && now - game.lastActivity > idleMs;
      const tooOld = now - game.createdAt > maxAgeMs;
      if (abandoned || tooOld) {
        this.games.delete(id);
        removed.push(id);
      }
    }
    return removed;
  }
}
