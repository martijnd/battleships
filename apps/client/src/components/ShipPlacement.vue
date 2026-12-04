<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import {
  FLEET,
  Orientation,
  PlacedShip,
  ShipKind,
  cellKey,
  inBounds,
  randomFleet,
  shipCells,
  shipLength,
} from "@battleships/protocol";
import Grid from "./Grid.vue";
import { HULL } from "./ships";
import { t } from "../i18n";

const props = defineProps<{
  /** Fleet to start from, e.g. the one you just took back to change. */
  initial?: PlacedShip[];
}>();
const emit = defineEmits<{ ready: [ships: PlacedShip[]] }>();

const placed = ref<Partial<Record<ShipKind, PlacedShip>>>(
  Object.fromEntries((props.initial ?? []).map((s) => [s.kind, s]))
);
const selected = ref<ShipKind | null>(FLEET.find((s) => !placed.value[s.kind])?.kind ?? null);
const orientation = ref<Orientation>("h");
const hover = ref<{ x: number; y: number } | null>(null);

const placedList = computed(() => Object.values(placed.value) as PlacedShip[]);
const complete = computed(() => placedList.value.length === FLEET.length);

function occupiedBy(except?: ShipKind) {
  const map = new Map<string, ShipKind>();
  for (const ship of placedList.value) {
    if (ship.kind === except) continue;
    for (const c of shipCells(ship)) map.set(cellKey(c), ship.kind);
  }
  return map;
}

const preview = computed(() => {
  if (!selected.value || !hover.value) return null;
  const ship: PlacedShip = { kind: selected.value, orientation: orientation.value, ...hover.value };
  const occupied = occupiedBy(selected.value);
  const valid = shipCells(ship).every((c) => inBounds(c) && !occupied.has(cellKey(c)));
  return { ship, valid };
});

function pickUp(kind: ShipKind) {
  const { [kind]: removed, ...rest } = placed.value;
  if (removed) orientation.value = removed.orientation;
  placed.value = rest;
  selected.value = kind;
}

function onClick(x: number, y: number) {
  if (preview.value?.valid) {
    placed.value = { ...placed.value, [preview.value.ship.kind]: preview.value.ship };
    selected.value = FLEET.find((s) => !placed.value[s.kind])?.kind ?? null;
    return;
  }
  const kind = occupiedBy().get(cellKey({ x, y }));
  if (kind) pickUp(kind);
}

const rotate = () => (orientation.value = orientation.value === "h" ? "v" : "h");

function randomize() {
  placed.value = Object.fromEntries(randomFleet().map((s) => [s.kind, s]));
  selected.value = null;
}

function clear() {
  placed.value = {};
  selected.value = FLEET[0].kind;
}

function onKey(event: KeyboardEvent) {
  if (event.key === "r" || event.key === "R") rotate();
}
onMounted(() => window.addEventListener("keydown", onKey));
onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div class="flex flex-col items-start gap-8 md:flex-row">
    <div class="flex flex-col items-start gap-3">
      <Grid
        :cells="new Map()"
        :ships="placedList"
        :ghost="preview"
        interactive
        @click="onClick"
        @hover="(x, y) => (hover = { x, y })"
        @leave="hover = null"
      />
      <!-- Right under the board, where your thumb already is while placing -->
      <button class="btn-ghost" @click="rotate">
        <svg
          class="h-5 w-5 transition-transform duration-200"
          :class="{ 'rotate-90': orientation === 'v' }"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
        {{ t("placement.turn") }}
      </button>
    </div>

    <div class="flex w-full max-w-xs flex-col gap-4">
      <p class="text-white/80">
        {{ t("placement.pick") }}
        <span class="hidden md:inline">
          {{ t("placement.keyBefore") }} <kbd class="rounded bg-white/20 px-1.5">R</kbd> {{ t("placement.keyAfter") }}
        </span>
        {{ t("placement.move") }}
      </p>
      <ul class="flex flex-col gap-2">
        <li v-for="ship in FLEET" :key="ship.kind">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-display text-sm font-semibold capitalize transition-colors"
            :class="selected === ship.kind ? 'bg-white text-sea-night' : 'border border-white/10 bg-white/[0.07] hover:bg-white/[0.12]'"
            @click="placed[ship.kind] ? pickUp(ship.kind) : (selected = ship.kind)"
          >
            <span>{{ t(`ships.${ship.kind}`) }}</span>
            <span class="flex items-center gap-2">
              <span v-if="placed[ship.kind]" class="text-sm text-go-dark" :class="{ 'text-go': selected !== ship.kind }">
                {{ t("placement.placed") }}
              </span>
              <span
                class="block h-4 rounded-full shadow-[inset_0_-2px_0_rgb(0_0_0/.2)]"
                :style="{ width: `${shipLength(ship.kind) * 0.9}rem`, background: HULL[ship.kind] }"
              />
            </span>
          </button>
        </li>
      </ul>
      <div class="flex flex-wrap gap-2">
        <button class="btn-ghost" @click="randomize">{{ t("placement.shuffle") }}</button>
        <button class="btn-ghost" @click="clear">{{ t("placement.clear") }}</button>
      </div>
      <button class="btn-go" :disabled="!complete" @click="emit('ready', placedList)">
        {{ t("placement.ready") }}
      </button>
    </div>
  </div>
</template>
