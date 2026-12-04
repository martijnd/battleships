import { getCurrentInstance, onBeforeUnmount, ref, shallowRef, watch, type Ref } from "vue";
import { sunkShips, type GameView, type Shot } from "@battleships/protocol";
import { SHOT_ANIMATION_MS, SHOT_STAGGER_MS, SINK_ANIMATION_MS } from "../three/layout";

/** What the screen shows: the server's view, with a few fields lagging behind. */
export type PresentedView = GameView & {
  /** Shots at you, as counted for "which of your ships are sunk". */
  shotsForSunk: Shot[];
};

const shotCount = (v: GameView) => v.yourShots.length + v.shotsAtYou.length;
const sunkCount = (v: PresentedView) =>
  v.sunkOpponentShips.length + sunkShips(v.ships, v.shotsForSunk).length;
const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The server answers a shot instantly, but the boards take about a second to
 * show it (shell flight, then the peg dropping). If the turn flipped straight
 * away you'd be handed control, or lose it, mid-animation.
 *
 * So new shots reach the boards immediately, which starts their animation,
 * while everything a shot *changes* (whose turn it is, sunk ships, the winner)
 * is held back until the animation has finished.
 *
 * When that shot sank a ship there is a second stage: the sunk ship is shown,
 * so it starts going under, but the turn and the winner stay held (and
 * `holding` stays true) until it has gone down. That way you see the ship sink
 * before you can fire again.
 */
export function usePresentedView(source: Ref<GameView | null>) {
  const shown = shallowRef<PresentedView | null>(null);
  /** True while the boards are still playing out a shot or a sinking ship. */
  const holding = ref(false);

  /** What was on screen when the hold began. */
  let base: PresentedView | null = null;
  let stage: "idle" | "shot" | "sink" = "idle";
  let holdUntil = 0;
  let lastCount = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const full = (v: GameView): PresentedView => ({ ...v, shotsForSunk: v.shotsAtYou });
  /** Shot in flight: hold everything the shot changes. */
  const lagging = (next: GameView, held: PresentedView): PresentedView => ({
    ...next,
    phase: held.phase,
    yourTurn: held.yourTurn,
    winner: held.winner,
    sunkOpponentShips: held.sunkOpponentShips,
    opponentShips: held.opponentShips,
    shotsForSunk: held.shotsForSunk,
  });
  /** Ship going down: show it sunk, but hold the turn and the outcome. */
  const sinking = (next: GameView, held: PresentedView): PresentedView => ({
    ...full(next),
    phase: held.phase,
    yourTurn: held.yourTurn,
    winner: held.winner,
    opponentShips: held.opponentShips,
  });

  function present(next: GameView) {
    if (stage === "shot" && base) shown.value = lagging(next, base);
    else if (stage === "sink" && base) shown.value = sinking(next, base);
    else shown.value = full(next);
  }

  function hold(next: "shot" | "sink", ms: number) {
    stage = next;
    holdUntil = Math.max(holdUntil, Date.now() + ms);
    holding.value = true;
    clearTimeout(timer);
    timer = setTimeout(advance, holdUntil - Date.now());
  }

  function reset() {
    clearTimeout(timer);
    stage = "idle";
    holdUntil = 0;
    base = null;
    holding.value = false;
  }

  /** The current stage's animation is over: move on to the next one. */
  function advance() {
    const latest = source.value;
    if (stage === "shot" && base && latest && sunkCount(full(latest)) > sunkCount(base)) {
      hold("sink", SINK_ANIMATION_MS);
      present(latest);
      return;
    }
    reset();
    if (latest) shown.value = full(latest);
  }

  watch(
    source,
    (next) => {
      if (!next) {
        reset();
        lastCount = 0;
        shown.value = null;
        return;
      }
      const added = shotCount(next) - lastCount;
      lastCount = shotCount(next);

      // First view (or a different game): nothing is animating, show it as is.
      if (!shown.value || shown.value.id !== next.id) {
        reset();
        shown.value = full(next);
        return;
      }

      if (added > 0 && !reducedMotion()) {
        // A shot during a hold builds on what is on screen now, so whatever the
        // earlier stage was still holding back stays held.
        if (stage !== "shot") base = shown.value;
        hold("shot", SHOT_ANIMATION_MS + (added - 1) * SHOT_STAGGER_MS);
      }
      present(next);
    },
    { immediate: true }
  );

  if (getCurrentInstance()) onBeforeUnmount(() => clearTimeout(timer));

  return { shown, holding };
}
