import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import type { GameView } from "@battleships/protocol";
import { usePresentedView } from "./usePresentedView";
import { SHOT_ANIMATION_MS, SHOT_STAGGER_MS, SINK_ANIMATION_MS } from "../three/layout";

const view = (over: Partial<GameView> = {}): GameView => ({
  id: "ABC234",
  phase: "playing",
  you: "p1",
  opponentConnected: true,
  youReady: true,
  opponentReady: true,
  yourTurn: true,
  winner: null,
  ships: [],
  shotsAtYou: [],
  yourShots: [],
  sunkOpponentShips: [],
  opponentShips: null,
  score: { you: 0, opponent: 0 },
  youWantRematch: false,
  opponentWantsRematch: false,
  ...over,
});

const setup = (initial: GameView | null = view()) => {
  const source = shallowRef<GameView | null>(initial);
  const presented = usePresentedView(source);
  return { source, ...presented };
};

describe("usePresentedView", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows the first view straight away", () => {
    const { shown, holding } = setup();
    expect(shown.value?.yourTurn).toBe(true);
    expect(holding.value).toBe(false);
  });

  it("shows a new shot at once but holds the turn change until the animation is done", async () => {
    const { source, shown, holding } = setup();
    source.value = view({ yourShots: [{ x: 9, y: 9, hit: false }], yourTurn: false });
    await nextTick();

    expect(shown.value?.yourShots).toHaveLength(1); // the board can start animating
    expect(shown.value?.yourTurn).toBe(true); // ...but the turn hasn't flipped yet
    expect(holding.value).toBe(true);

    vi.advanceTimersByTime(SHOT_ANIMATION_MS - 1);
    expect(shown.value?.yourTurn).toBe(true);

    vi.advanceTimersByTime(2);
    expect(shown.value?.yourTurn).toBe(false);
    expect(holding.value).toBe(false);
  });

  it("holds sunk ships and the winner until the final shot has landed", async () => {
    const { source, shown } = setup();
    const ship = { kind: "destroyer", x: 0, y: 0, orientation: "h" } as const;
    source.value = view({
      yourShots: [{ x: 1, y: 0, hit: true }],
      sunkOpponentShips: [ship],
      opponentShips: [ship],
      phase: "finished",
      winner: "you",
    });
    await nextTick();
    expect(shown.value?.phase).toBe("playing");
    expect(shown.value?.winner).toBeNull();
    expect(shown.value?.sunkOpponentShips).toEqual([]);

    // Shot landed: the ship is shown sunk so it can go under, the outcome waits.
    vi.advanceTimersByTime(SHOT_ANIMATION_MS + 1);
    expect(shown.value?.sunkOpponentShips).toEqual([ship]);
    expect(shown.value?.phase).toBe("playing");
    expect(shown.value?.winner).toBeNull();

    vi.advanceTimersByTime(SINK_ANIMATION_MS);
    expect(shown.value?.phase).toBe("finished");
    expect(shown.value?.winner).toBe("you");
  });

  it("blocks firing until a sunk ship has gone down", async () => {
    const { source, shown, holding } = setup();
    const ship = { kind: "destroyer", x: 0, y: 0, orientation: "h" } as const;
    const shots = [
      { x: 0, y: 0, hit: true },
      { x: 1, y: 0, hit: true },
    ];
    source.value = view({ yourShots: shots.slice(0, 1) });
    await nextTick();
    vi.advanceTimersByTime(SHOT_ANIMATION_MS + 1);
    expect(holding.value).toBe(false); // a plain hit only waits for the shell

    source.value = view({ yourShots: shots, sunkOpponentShips: [ship] });
    await nextTick();
    vi.advanceTimersByTime(SHOT_ANIMATION_MS + 1);
    expect(shown.value?.sunkOpponentShips).toEqual([ship]);
    expect(holding.value).toBe(true);

    vi.advanceTimersByTime(SINK_ANIMATION_MS - 10);
    expect(holding.value).toBe(true);
    vi.advanceTimersByTime(20);
    expect(holding.value).toBe(false);
    expect(shown.value?.yourTurn).toBe(true);
  });

  it("also waits for one of your own ships to sink before showing their turn ended", async () => {
    const ship = { kind: "destroyer", x: 0, y: 0, orientation: "h" } as const;
    const { source, shown, holding } = setup(view({ ships: [ship], yourTurn: false }));
    source.value = view({
      ships: [ship],
      yourTurn: false,
      shotsAtYou: [
        { x: 0, y: 0, hit: true },
        { x: 1, y: 0, hit: true },
      ],
    });
    await nextTick();
    vi.advanceTimersByTime(SHOT_ANIMATION_MS + SHOT_STAGGER_MS + 1); // two shells, staggered
    expect(shown.value?.shotsForSunk).toHaveLength(2); // your ship starts sinking
    expect(holding.value).toBe(true);
    vi.advanceTimersByTime(SINK_ANIMATION_MS);
    expect(holding.value).toBe(false);
  });

  it("keeps holding when more updates arrive mid-animation, then shows the latest", async () => {
    const { source, shown } = setup();
    source.value = view({ yourShots: [{ x: 9, y: 9, hit: false }], yourTurn: false });
    await nextTick();
    vi.advanceTimersByTime(300);

    // e.g. the opponent disconnects while the shot is still in flight
    source.value = view({
      yourShots: [{ x: 9, y: 9, hit: false }],
      yourTurn: false,
      opponentConnected: false,
    });
    await nextTick();
    expect(shown.value?.opponentConnected).toBe(false); // unrelated info isn't delayed
    expect(shown.value?.yourTurn).toBe(true); // the turn still is

    vi.advanceTimersByTime(SHOT_ANIMATION_MS);
    expect(shown.value?.yourTurn).toBe(false);
  });

  it("applies updates without new shots immediately", async () => {
    const { source, shown, holding } = setup();
    source.value = view({ opponentConnected: false });
    await nextTick();
    expect(shown.value?.opponentConnected).toBe(false);
    expect(holding.value).toBe(false);
  });

  it("does not delay a game that is joined mid-way (existing shots)", async () => {
    const { source, shown } = setup(null);
    source.value = view({ yourShots: [{ x: 1, y: 1, hit: true }], yourTurn: false });
    await nextTick();
    expect(shown.value?.yourTurn).toBe(false);
  });
});
