import { getCurrentInstance, onBeforeUnmount, ref, shallowRef, watch, type Ref } from "vue";
import type { GameView, Shot } from "@battleships/protocol";
import { SHOT_ANIMATION_MS, SHOT_STAGGER_MS } from "../three/layout";

/** What the screen shows: the server's view, with a few fields lagging behind. */
export type PresentedView = GameView & {
  /** Shots at you, as counted for "which of your ships are sunk". */
  shotsForSunk: Shot[];
};

const shotCount = (v: GameView) => v.yourShots.length + v.shotsAtYou.length;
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
 */
export function usePresentedView(source: Ref<GameView | null>) {
  const shown = shallowRef<PresentedView | null>(null);
  /** True while the boards are still playing out a shot. */
  const holding = ref(false);

  let base: PresentedView | null = null; // what was on screen when the hold began
  let holdUntil = 0;
  let lastCount = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const full = (v: GameView): PresentedView => ({ ...v, shotsForSunk: v.shotsAtYou });
  const lagging = (next: GameView, held: PresentedView): PresentedView => ({
    ...next,
    phase: held.phase,
    yourTurn: held.yourTurn,
    winner: held.winner,
    sunkOpponentShips: held.sunkOpponentShips,
    opponentShips: held.opponentShips,
    shotsForSunk: held.shotsForSunk,
  });

  function release() {
    clearTimeout(timer);
    holdUntil = 0;
    base = null;
    holding.value = false;
    if (source.value) shown.value = full(source.value);
  }

  watch(
    source,
    (next) => {
      if (!next) {
        clearTimeout(timer);
        holdUntil = 0;
        base = null;
        holding.value = false;
        lastCount = 0;
        shown.value = null;
        return;
      }
      const added = shotCount(next) - lastCount;
      lastCount = shotCount(next);

      // First view (or a different game): nothing is animating, show it as is.
      if (!shown.value || shown.value.id !== next.id) {
        shown.value = full(next);
        return;
      }

      const now = Date.now();
      if (added > 0 && !reducedMotion()) {
        if (now >= holdUntil) base = shown.value;
        holdUntil = Math.max(holdUntil, now + SHOT_ANIMATION_MS + (added - 1) * SHOT_STAGGER_MS);
        clearTimeout(timer);
        timer = setTimeout(release, holdUntil - now);
        holding.value = true;
      }
      shown.value = base && now < holdUntil ? lagging(next, base) : full(next);
    },
    { immediate: true }
  );

  if (getCurrentInstance()) onBeforeUnmount(() => clearTimeout(timer));

  return { shown, holding };
}
