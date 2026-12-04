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
import { turnAround } from "./placement";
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
/** The ship you just picked up by tapping it, and the cell you tapped. */
const lifted = ref<{ ship: PlacedShip; at: { x: number; y: number } } | null>(null);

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

function fits(ship: PlacedShip) {
  const occupied = occupiedBy(ship.kind);
  return shipCells(ship).every((c) => inBounds(c) && !occupied.has(cellKey(c)));
}

const preview = computed(() => {
  if (!selected.value || !hover.value) return null;
  // Tapping the cell you just lifted a ship from turns it in place.
  const l = lifted.value;
  if (l && l.ship.kind === selected.value && l.at.x === hover.value.x && l.at.y === hover.value.y) {
    return { ship: turnAround(l.ship, l.at, fits) ?? l.ship, valid: true };
  }
  const ship: PlacedShip = { kind: selected.value, orientation: orientation.value, ...hover.value };
  return { ship, valid: fits(ship) };
});

function pickUp(kind: ShipKind, at?: { x: number; y: number }) {
  const { [kind]: removed, ...rest } = placed.value;
  if (removed) orientation.value = removed.orientation;
  lifted.value = removed && at ? { ship: removed, at } : null;
  placed.value = rest;
  selected.value = kind;
}

function onClick(x: number, y: number) {
  if (preview.value?.valid) {
    const ship = preview.value.ship;
    placed.value = { ...placed.value, [ship.kind]: ship };
    orientation.value = ship.orientation;
    lifted.value = null;
    selected.value = FLEET.find((s) => !placed.value[s.kind])?.kind ?? null;
    // Touch has no hover to move the next ship's ghost off this cell, so drop
    // it; a mouse brings it back on its next move.
    hover.value = null;
    return;
  }
  const kind = occupiedBy().get(cellKey({ x, y }));
  if (kind) pickUp(kind, { x, y });
}

function rotate() {
  orientation.value = orientation.value === "h" ? "v" : "h";
  lifted.value = null;
}

function randomize() {
  placed.value = Object.fromEntries(randomFleet().map((s) => [s.kind, s]));
  selected.value = null;
  lifted.value = null;
}

function clear() {
  placed.value = {};
  selected.value = FLEET[0].kind;
  lifted.value = null;
}

function onKey(event: KeyboardEvent) {
  if (event.key === "r" || event.key === "R") rotate();
}
onMounted(() => window.addEventListener("keydown", onKey));
onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div class="flex flex-col items-start gap-8 md:flex-row">
    <Grid
      :cells="new Map()"
      :ships="placedList"
      :ghost="preview"
      interactive
      @click="onClick"
      @hover="(x, y) => (hover = { x, y })"
      @leave="hover = null"
    />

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
        <button class="btn-ghost" @click="rotate">{{ t("placement.turn") }}</button>
        <button class="btn-ghost" @click="randomize">{{ t("placement.shuffle") }}</button>
        <button class="btn-ghost" @click="clear">{{ t("placement.clear") }}</button>
      </div>
      <button class="btn-go" :disabled="!complete" @click="emit('ready', placedList)">
        {{ t("placement.ready") }}
      </button>
    </div>
  </div>
</template>
