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
  <div class="mt-2 sm:mt-8">
    <div v-if="store.status === 'failed'" class="flex max-w-md flex-col items-start gap-4">
      <p class="rounded-xl bg-peg/90 px-4 py-3 font-semibold" role="alert">{{ t(`errors.${store.errorCode ?? "bad-message"}`) }}</p>
      <button class="btn-buoy" @click="router.push('/')">{{ t("game.back") }}</button>
    </div>
    <p v-else-if="!view" class="font-display text-xl text-white/80">{{ t("game.connecting") }}</p>

    <template v-else>
      <div
        v-if="store.status === 'replaced'"
        class="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-buoy px-4 py-2 text-sea-night sm:mb-5"
        role="status"
      >
        <span class="font-semibold">{{ t("game.replaced") }}</span>
        <button class="rounded-lg bg-sea-night/15 px-3 py-1 text-sm font-semibold hover:bg-sea-night/25" @click="store.takeOver()">
          {{ t("game.takeOver") }}
        </button>
      </div>
      <p
        v-else-if="store.status === 'reconnecting'"
        class="mb-5 inline-block rounded-full bg-buoy px-4 py-1.5 text-sm font-semibold text-sea-night"
        role="status"
      >
        {{ t("game.reconnecting") }}
      </p>
      <p
        v-else-if="view.phase !== 'waiting' && !view.opponentConnected"
        class="mb-5 inline-block rounded-full bg-buoy px-4 py-1.5 text-sm font-semibold text-sea-night"
        role="status"
      >
        {{ t("game.opponentLeft") }}
      </p>

      <!-- Invite -->
      <section v-if="view.phase === 'waiting'" class="mb-8 flex max-w-lg flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-5">
        <h2 class="font-display text-2xl">{{ t("game.invite.title") }}</h2>
        <p class="text-slate-300">
          {{ t("game.invite.text") }}
        </p>
        <div class="flex gap-2">
          <input
            readonly
            :value="inviteUrl"
            :aria-label="t('game.invite.linkLabel')"
            class="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 font-medium"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <button class="btn-buoy" @click="copyInvite">{{ copied ? t("game.invite.copied") : t("game.invite.copy") }}</button>
        </div>
        <p class="text-sm text-white/70">
          {{ t("game.invite.orCode") }} <strong class="font-display text-lg tracking-widest text-white">{{ id }}</strong>
        </p>
      </section>

      <!-- Placing ships -->
      <template v-if="view.phase === 'waiting' || view.phase === 'placing'">
        <p v-if="hasScore" class="mb-3 text-sm font-semibold text-slate-300">
          {{ t("game.score.label") }}: {{ t("game.score.you") }} {{ view.score.you }} – {{ view.score.opponent }} {{ t("game.score.opponent") }}
        </p>
        <section v-if="!view.youReady">
          <h2 class="mb-4 font-display text-2xl">{{ t("game.place.title") }}</h2>
          <ShipPlacement :initial="lastFleet" @ready="store.ready" />
        </section>
        <!-- Ready: show the fleet you submitted, and let you take it back to change it -->
        <section v-else class="flex flex-col items-start gap-5">
          <p class="font-display text-xl sm:text-2xl">
            <template v-if="view.phase === 'placing'">
              {{ t("game.place.waitingForOpponent") }}<span class="inline-flex gap-0.5">
                <i v-for="n in 3" :key="n" class="not-italic [animation:dots_1.2s_infinite]" :style="{ animationDelay: `${n * 0.2}s` }">.</i>
              </span>
            </template>
            <template v-else>{{ t("game.place.fleetReady") }}</template>
          </p>
          <div class="flex flex-col items-start gap-4 md:flex-row md:items-end md:gap-8">
            <Grid :cells="noShots" :ships="view.ships" :label="t('game.boards.mine')" />
            <button class="btn-ghost" @click="store.unready()">{{ t("game.place.edit") }}</button>
          </div>
        </section>
      </template>

      <!-- Battle -->
      <section v-if="view.phase === 'playing' || view.phase === 'finished'">
        <Confetti v-if="view.winner === 'you'" />
        <div class="mb-2 flex flex-wrap items-center gap-2 sm:mb-6 sm:gap-4">
          <h2
            :key="`${view.phase}-${view.yourTurn}-${view.winner}`"
            class="inline-block animate-pop rounded-full px-4 py-1 font-display text-base sm:px-5 sm:py-2 sm:text-2xl"
            :class="
              view.phase === 'finished'
                ? view.winner === 'you'
                  ? 'bg-go text-sea-night'
                  : 'bg-peg text-white'
                : view.yourTurn
                  ? 'bg-buoy text-sea-night'
                  : 'border border-white/15 bg-white/10'
            "
          >
            <template v-if="view.phase === 'finished'">
              {{ view.winner === "you" ? t("game.turn.won") : t("game.turn.lost") }}
            </template>
            <template v-else-if="view.yourTurn">{{ t("game.turn.yours") }}</template>
            <template v-else>{{ t("game.turn.theirs") }}</template>
          </h2>
          <span
            v-if="hasScore"
            class="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-semibold sm:text-base"
            :aria-label="t('game.score.label')"
          >
            {{ t("game.score.you") }} {{ view.score.you }} – {{ view.score.opponent }} {{ t("game.score.opponent") }}
          </span>
          <template v-if="view.phase === 'finished'">
            <button v-if="!view.youWantRematch" class="btn-buoy !px-4 !py-1.5 text-sm sm:text-base" @click="store.rematch()">
              {{ t("game.playAgain") }}
            </button>
            <span v-else class="text-sm font-semibold text-slate-300 sm:text-base" role="status">{{ t("game.rematch.waiting") }}</span>
            <span v-if="view.opponentWantsRematch && !view.youWantRematch" class="text-sm font-semibold text-buoy sm:text-base" role="status">
              {{ t("game.rematch.opponentWants") }}
            </span>
          </template>
        </div>

        <div class="flex flex-col gap-2 sm:gap-10 lg:flex-row lg:gap-12">
          <!-- keyed by id, not title, so switching language does not rebuild the 3D boards -->
          <div v-for="board in boards" :key="board.id">
            <h3 class="mb-3 hidden font-display text-base text-slate-300 sm:block">{{ board.title }}</h3>
            <Grid
              compact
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
                  <span class="font-display text-xs text-slate-300">{{ board.title }}</span>
                  <span class="flex gap-1.5">
                    <span
                      v-for="ship in FLEET"
                      :key="ship.kind"
                      class="h-2.5 w-2.5 rounded-full transition-opacity"
                      :class="board.sunk.includes(ship.kind) ? 'opacity-25' : ''"
                      :style="{ background: HULL[ship.kind] }"
                      :title="t(`ships.${ship.kind}`)"
                    />
                  </span>
                </div>
              </template>
            </Grid>
            <ul class="mt-4 hidden flex-wrap gap-2 text-sm font-semibold capitalize sm:flex">
              <li
                v-for="ship in FLEET"
                :key="ship.kind"
                class="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1"
                :class="{ 'line-through opacity-50': board.sunk.includes(ship.kind) }"
              >
                <span class="h-2.5 w-2.5 rounded-full" :style="{ background: HULL[ship.kind] }" />
                {{ t(`ships.${ship.kind}`) }}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
