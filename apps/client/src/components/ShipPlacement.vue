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
import { t } from "../i18n";
import { play } from "../audio/sfx";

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
  if (removed) play("pick");
}

function onClick(x: number, y: number) {
  if (preview.value?.valid) {
    placed.value = { ...placed.value, [preview.value.ship.kind]: preview.value.ship };
    play("place");
    selected.value = FLEET.find((s) => !placed.value[s.kind])?.kind ?? null;
    return;
  }
  const kind = occupiedBy().get(cellKey({ x, y }));
  if (kind) pickUp(kind);
}

function rotate() {
  orientation.value = orientation.value === "h" ? "v" : "h";
  play("pick");
}

function randomize() {
  placed.value = Object.fromEntries(randomFleet().map((s) => [s.kind, s]));
  selected.value = null;
  play("place");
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
      <div class="flex flex-wrap gap-3">
        <button class="btn-secondary" @click="rotate">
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
        <!-- Phones: once the fleet is complete, ready up from here instead of scrolling down -->
        <button v-if="complete" class="btn-primary md:hidden" @click="emit('ready', placedList)">
          {{ t("placement.ready") }}
        </button>
      </div>
    </div>

    <div class="flex w-full max-w-xs flex-col gap-4">
      <p class="leading-relaxed text-print-soft">
        {{ t("placement.pick") }}
        <span class="hidden md:inline">
          {{ t("placement.keyBefore") }} <kbd class="rounded bg-label px-1.5 font-bold text-print shadow-[0_2px_0_#9fb0ba]">R</kbd> {{ t("placement.keyAfter") }}
        </span>
        {{ t("placement.move") }}
      </p>
      <!-- Each hull drawn cell by cell: hollow until it is on the board, filled once placed -->
      <ul class="flex flex-col gap-1.5">
        <li v-for="ship in FLEET" :key="ship.kind">
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-md border-2 px-3 py-2 text-left font-semibold transition-colors"
            :class="selected === ship.kind ? 'border-case-dark bg-case text-label' : 'border-transparent bg-label text-print shadow-[0_3px_0_#9fb0ba] hover:bg-white'"
            :aria-pressed="selected === ship.kind"
            @click="placed[ship.kind] ? pickUp(ship.kind) : (selected = ship.kind)"
          >
            <span class="flex flex-col leading-tight">
              {{ t(`ships.${ship.kind}`) }}
              <span v-if="placed[ship.kind]" class="text-xs font-medium opacity-70">{{ t("placement.placed") }}</span>
            </span>
            <span class="flex gap-[3px]" aria-hidden="true">
              <span
                v-for="n in shipLength(ship.kind)"
                :key="n"
                class="block h-3.5 w-3.5 rounded-[2px] border-2"
                :class="
                  placed[ship.kind]
                    ? selected === ship.kind
                      ? 'border-label bg-label'
                      : 'border-case bg-case'
                    : selected === ship.kind
                      ? 'border-label/70'
                      : 'border-case/60'
                "
              />
            </span>
          </button>
        </li>
      </ul>
      <div class="flex flex-wrap gap-2">
        <button class="btn-secondary" @click="randomize">{{ t("placement.shuffle") }}</button>
        <button class="btn-secondary" @click="clear">{{ t("placement.clear") }}</button>
      </div>
      <button class="btn-primary py-3 text-lg" :class="{ 'max-md:hidden': complete }" :disabled="!complete" @click="emit('ready', placedList)">
        {{ t("placement.ready") }}
      </button>
    </div>
  </div>
</template>
