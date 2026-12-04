<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { FLEET, sunkShips, type PlacedShip } from "@battleships/protocol";
import { useGameStore } from "../stores/game";
import { usePresentedView } from "../composables/usePresentedView";
import Grid from "../components/Grid.vue";
import Confetti from "../components/Confetti.vue";
import ShipPlacement from "../components/ShipPlacement.vue";
import { shotCells } from "../components/boardCells";
import { HULL } from "../components/ships";
import { t } from "../i18n";
import { play } from "../audio/sfx";

const props = defineProps<{ id: string }>();
const store = useGameStore();
const router = useRouter();

onMounted(() => store.connect(props.id));
onUnmounted(() => store.disconnect());

// Shots show up at once; what they change waits for the animation (see composable).
const { shown: view, holding } = usePresentedView(computed(() => store.view));
// The last fleet you submitted, so taking it back (or a rematch) starts from it
// instead of an empty board. Taken from the server's view, so it survives a refresh.
const lastFleet = ref<PlacedShip[]>([]);
watch(
  () => store.view?.ships,
  (ships) => {
    if (ships?.length) lastFleet.value = ships;
  },
  { immediate: true }
);
const noShots = new Map();
// Sounds for what the presented view changes: they follow the board animations,
// because the presented view itself waits for them. Nothing plays on first load.
watch(
  () => (view.value ? { phase: view.value.phase, yourTurn: view.value.yourTurn, winner: view.value.winner } : null),
  (now, before) => {
    if (!now || !before) return;
    if (now.phase === "finished" && before.phase === "playing") play(now.winner === "you" ? "win" : "lose");
    else if (now.phase === "playing" && now.yourTurn && !before.yourTurn) play("turn");
  }
);

/** Scoreboard style: 01, 02, … */
const pad = (n: number) => String(n).padStart(2, "0");
const hasScore = computed(() => !!view.value && view.value.score.you + view.value.score.opponent > 0);

const inviteUrl = computed(() => `${location.origin}/g/${props.id}`);
const copied = ref(false);

async function copyInvite() {
  try {
    await navigator.clipboard.writeText(inviteUrl.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    /* clipboard unavailable; the link is in the field to copy by hand */
  }
}

const mySunk = computed(() =>
  view.value ? sunkShips(view.value.ships, view.value.shotsForSunk).map((s) => s.kind) : []
);
const enemySunk = computed(() => view.value?.sunkOpponentShips.map((s) => s.kind) ?? []);
// Sunk enemy ships appear as wrecks; at game end the whole fleet is revealed.
const enemyShips = computed(() => view.value?.opponentShips ?? view.value?.sunkOpponentShips ?? []);

const boards = computed(() => {
  const v = view.value;
  if (!v) return [];
  return [
    { id: "enemy", title: t("game.boards.enemy"), enemy: true, cells: shotCells(v.yourShots), ships: enemyShips.value, sunk: enemySunk.value },
    { id: "mine", title: t("game.boards.mine"), enemy: false, cells: shotCells(v.shotsAtYou), ships: v.ships, sunk: mySunk.value },
  ];
});
</script>

<template>
  <div class="mt-5 sm:mt-10">
    <div v-if="store.status === 'failed'" class="flex max-w-md flex-col items-start gap-4">
      <p class="rounded-md bg-flag-red px-4 py-3 font-semibold text-white" role="alert">{{ t(`errors.${store.errorCode ?? "bad-message"}`) }}</p>
      <button class="btn-secondary" @click="router.push('/')">{{ t("game.back") }}</button>
    </div>
    <p v-else-if="!view" class="font-display text-2xl text-print-soft">{{ t("game.connecting") }}</p>

    <template v-else>
      <div
        v-if="store.status === 'replaced'"
        class="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-lamp-amber px-4 py-2 text-print sm:mb-6"
        role="status"
      >
        <span class="font-semibold">{{ t("game.replaced") }}</span>
        <button class="rounded-md bg-label px-3 py-0.5 text-sm font-bold text-print shadow-[0_2px_0_#9fb0ba] hover:bg-white" @click="store.takeOver()">
          {{ t("game.takeOver") }}
        </button>
      </div>
      <p
        v-else-if="store.status === 'reconnecting'"
        class="mb-4 inline-block rounded-lg bg-lamp-amber px-4 py-1.5 text-sm font-semibold text-print sm:mb-6"
        role="status"
      >
        {{ t("game.reconnecting") }}
      </p>
      <p
        v-else-if="view.phase !== 'waiting' && !view.opponentConnected"
        class="mb-4 inline-block rounded-lg bg-lamp-amber px-4 py-1.5 text-sm font-semibold text-print sm:mb-6"
        role="status"
      >
        {{ t("game.opponentLeft") }}
      </p>

      <!-- Invite -->
      <section v-if="view.phase === 'waiting'" class="inset mb-10 flex max-w-lg flex-col gap-3 p-5">
        <h2 class="font-display text-3xl uppercase tracking-wide">{{ t("game.invite.title") }}</h2>
        <p class="text-label/80">
          {{ t("game.invite.text") }}
        </p>
        <div class="flex gap-2">
          <input
            readonly
            :value="inviteUrl"
            :aria-label="t('game.invite.linkLabel')"
            class="min-w-0 flex-1 rounded-md border-2 border-case-dark bg-white px-3 py-2 font-medium text-print shadow-[inset_0_2px_3px_rgb(0_0_0/.15)] focus:border-lamp-amber focus:outline-none"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <button class="btn-secondary" @click="copyInvite">{{ copied ? t("game.invite.copied") : t("game.invite.copy") }}</button>
        </div>
        <p class="text-sm text-label/80">
          {{ t("game.invite.orCode") }} <strong class="ml-1 font-display text-3xl tracking-[0.2em] text-white">{{ id }}</strong>
        </p>
      </section>

      <!-- Placing ships -->
      <template v-if="view.phase === 'waiting' || view.phase === 'placing'">
        <p v-if="hasScore" class="mb-3 font-display text-xl uppercase tracking-wide text-print-soft">
          {{ t("game.score.label") }}: {{ t("game.score.you") }} {{ pad(view.score.you) }} – {{ pad(view.score.opponent) }} {{ t("game.score.opponent") }}
        </p>
        <section v-if="!view.youReady">
          <h2 class="mb-5 font-display text-3xl uppercase tracking-wide sm:text-4xl">{{ t("game.place.title") }}</h2>
          <ShipPlacement :initial="lastFleet" @ready="store.ready" />
        </section>
        <!-- Ready: show the fleet you submitted, and let you take it back to change it -->
        <section v-else class="flex flex-col items-start gap-6">
          <h2 class="font-display text-3xl uppercase tracking-wide sm:text-4xl">
            <template v-if="view.phase === 'placing'">
              {{ t("game.place.waitingForOpponent") }}<span class="inline-flex gap-0.5">
                <i v-for="n in 3" :key="n" class="not-italic [animation:dots_1.2s_infinite]" :style="{ animationDelay: `${n * 0.2}s` }">.</i>
              </span>
            </template>
            <template v-else>{{ t("game.place.fleetReady") }}</template>
          </h2>
          <div class="flex flex-col items-start gap-5 md:flex-row md:items-end md:gap-8">
            <Grid :cells="noShots" :ships="view.ships" :label="t('game.boards.mine')" />
            <button class="btn-secondary" @click="store.unready()">{{ t("game.place.edit") }}</button>
          </div>
        </section>
      </template>

      <!-- Battle -->
      <section v-if="view.phase === 'playing' || view.phase === 'finished'">
        <Confetti v-if="view.winner === 'you'" />
        <div class="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mb-7">
          <!-- Whose move it is, shown as an indicator lamp: amber yours, off theirs, green won, red lost. -->
          <h2
            :key="`${view.phase}-${view.yourTurn}-${view.winner}`"
            class="flex animate-pop items-center gap-3 font-display text-2xl uppercase tracking-wide sm:text-4xl"
          >
            <span
              class="h-4 w-4 shrink-0 rounded-full sm:h-5 sm:w-5"
              :class="
                view.phase === 'finished'
                  ? view.winner === 'you'
                    ? 'bg-lamp-green shadow-[0_0_0_2px_rgb(0_0_0/.25),0_0_12px_2px_rgb(58_165_92/.8)]'
                    : 'bg-peg-red shadow-[0_0_0_2px_rgb(0_0_0/.25),0_0_12px_2px_rgb(214_42_42/.7)]'
                  : view.yourTurn
                    ? 'animate-glow bg-lamp-amber'
                    : 'bg-[#8a969d] shadow-[inset_0_2px_3px_rgb(0_0_0/.35),0_0_0_2px_rgb(0_0_0/.15)]'
              "
              aria-hidden="true"
            />
            <template v-if="view.phase === 'finished'">
              {{ view.winner === "you" ? t("game.turn.won") : t("game.turn.lost") }}
            </template>
            <template v-else-if="view.yourTurn">{{ t("game.turn.yours") }}</template>
            <template v-else><span class="text-print-soft">{{ t("game.turn.theirs") }}</span></template>
          </h2>
          <span
            v-if="hasScore"
            class="rounded-md bg-print px-3 py-1 font-display text-xl tabular-nums tracking-wider text-lamp-amber shadow-[inset_0_2px_4px_rgb(0_0_0/.5)] sm:text-2xl"
            :aria-label="t('game.score.label')"
          >
            {{ t("game.score.you") }} {{ pad(view.score.you) }} – {{ pad(view.score.opponent) }} {{ t("game.score.opponent") }}
          </span>
          <template v-if="view.phase === 'finished'">
            <button v-if="!view.youWantRematch" class="btn-primary !px-4 !py-1.5 text-sm sm:text-base" @click="store.rematch()">
              {{ t("game.playAgain") }}
            </button>
            <span v-else class="text-sm font-semibold text-print-soft sm:text-base" role="status">{{ t("game.rematch.waiting") }}</span>
            <span v-if="view.opponentWantsRematch && !view.youWantRematch" class="text-sm font-bold text-peg-red sm:text-base" role="status">
              {{ t("game.rematch.opponentWants") }}
            </span>
          </template>
        </div>

        <div class="flex flex-col gap-3 sm:gap-10 lg:flex-row lg:gap-12">
          <!-- keyed by id, not title, so switching language does not rebuild the 3D boards -->
          <div v-for="board in boards" :key="board.id">
            <h3 class="mb-3 hidden font-display text-2xl uppercase tracking-wide sm:block">{{ board.title }}</h3>
            <Grid
              compact
              sounds
              :cells="board.cells"
              :ships="board.ships"
              :sunk="board.sunk"
              :interactive="board.enemy && view.phase === 'playing' && view.yourTurn && !holding"
              :active="board.enemy && view.phase === 'playing' && view.yourTurn && !holding"
              :label="board.title"
              @click="store.fire"
            >
              <!-- Phones: title and fleet status live inside the frame to save height -->
              <template #header>
                <div class="mb-1 flex items-center justify-between px-1 sm:hidden">
                  <span class="font-display text-base uppercase leading-none tracking-wide text-label">{{ board.title }}</span>
                  <span class="flex items-center gap-1">
                    <span
                      v-for="ship in FLEET"
                      :key="ship.kind"
                      class="h-1.5 rounded-sm transition-opacity"
                      :class="board.sunk.includes(ship.kind) ? 'opacity-20' : ''"
                      :style="{ width: `${ship.length * 0.3}rem`, background: HULL[ship.kind] }"
                      :title="t(`ships.${ship.kind}`)"
                    />
                  </span>
                </div>
              </template>
            </Grid>
            <!-- Fleet status: each hull drawn to length, struck through once sunk -->
            <ul class="mt-5 hidden flex-wrap gap-x-5 gap-y-2 text-sm font-semibold sm:flex">
              <li
                v-for="ship in FLEET"
                :key="ship.kind"
                class="flex items-center gap-2"
                :class="{ 'text-print-soft/60 line-through': board.sunk.includes(ship.kind) }"
              >
                <span
                  class="h-2 rounded-sm"
                  :class="{ 'opacity-30': board.sunk.includes(ship.kind) }"
                  :style="{ width: `${ship.length * 0.45}rem`, background: HULL[ship.kind] }"
                />
                {{ t(`ships.${ship.kind}`) }}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
