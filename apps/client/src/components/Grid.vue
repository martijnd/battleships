<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { BOARD_SIZE, PlacedShip, ShipKind, shipCells, cellKey } from "@battleships/protocol";
import { ASPECT, rowFrac } from "../three/layout";
import type { BoardScene, Cell } from "../three/BoardScene";
import { HULL } from "./ships";
import { play } from "../audio/sfx";
import { t } from "../i18n";

export type CellState = "hit" | "miss";

const props = defineProps<{
  /** "x,y" -> peg. Missing cells are open water. */
  cells: Map<string, CellState>;
  /** Ships to draw. */
  ships?: PlacedShip[];
  /** Kinds that have been sunk. */
  sunk?: ShipKind[];
  /** Translucent ship following the cursor while placing. */
  ghost?: { ship: PlacedShip; valid: boolean } | null;
  interactive?: boolean;
  /** Pulses a yellow border: "this is the board to act on". */
  active?: boolean;
  label?: string;
  /** Phones: size the board so two of them fit on screen at once. */
  compact?: boolean;
  /** Play the shot and sinking sounds for this board (off for the decorative demo). */
  sounds?: boolean;
}>();

const emit = defineEmits<{
  click: [x: number, y: number];
  hover: [x: number, y: number];
  leave: [];
}>();

const range = Array.from({ length: BOARD_SIZE }, (_, i) => i);
const letter = (x: number) => String.fromCharCode(65 + x);
const shot = (x: number, y: number) => props.cells.has(`${x},${y}`);

const canvas = ref<HTMLCanvasElement | null>(null);
const webgl = ref(true);
let scene: BoardScene | null = null;
let observer: ResizeObserver | null = null;
let cursor: Cell | null = null;

function apply() {
  if (!scene) return;
  scene.setInteractive(!!props.interactive);
  scene.setShips(props.ships ?? [], props.sunk ?? []);
  scene.setShots(props.cells);
  scene.setGhost(props.ghost ?? null);
}

function moveCursor(cell: Cell | null) {
  cursor = cell;
  scene?.setCursor(props.interactive ? cell : null);
  if (cell) emit("hover", cell.x, cell.y);
  else emit("leave");
}

onMounted(async () => {
  try {
    const { BoardScene } = await import("../three/BoardScene");
    if (!canvas.value) return; // unmounted while the chunk loaded
    scene = new BoardScene(canvas.value, {
      onHover: moveCursor,
      onClick: (cell) => emit("click", cell.x, cell.y),
      onSound: (sound) => {
        if (props.sounds) play(sound);
      },
    });
    observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0) scene?.resize(width, height);
    });
    observer.observe(canvas.value);
    apply();
  } catch (error) {
    console.warn("3D board unavailable, using the plain grid.", error);
    webgl.value = false;
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  scene?.dispose();
  scene = null;
});

watch(() => [props.cells, props.ships, props.sunk, props.ghost, props.interactive], apply);

function onKey(event: KeyboardEvent) {
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const move = moves[event.key];
  if (move) {
    event.preventDefault();
    const from = cursor ?? { x: 0, y: 0 };
    moveCursor({
      x: Math.min(BOARD_SIZE - 1, Math.max(0, from.x + (cursor ? move[0] : 0))),
      y: Math.min(BOARD_SIZE - 1, Math.max(0, from.y + (cursor ? move[1] : 0))),
    });
  } else if ((event.key === "Enter" || event.key === " ") && cursor) {
    event.preventDefault();
    emit("click", cursor.x, cursor.y);
  }
}

/** Plain-grid fallback colours, used only when WebGL is unavailable. */
function fallbackClass(x: number, y: number) {
  const state = props.cells.get(`${x},${y}`);
  if (state === "hit") return "bg-flag-red";
  if (state === "miss") return "bg-white";
  const ship = props.ships?.find((s) => shipCells(s).some((c) => cellKey(c) === `${x},${y}`));
  return ship ? "" : "bg-water";
}
function fallbackStyle(x: number, y: number) {
  const ship = props.ships?.find((s) => shipCells(s).some((c) => cellKey(c) === `${x},${y}`));
  return ship && !props.cells.has(`${x},${y}`) ? { background: HULL[ship.kind] } : {};
}
</script>

<template>
  <div
    class="tray select-none sm:[--bw:24rem] lg:[--bw:26rem] max-sm:p-1.5 max-sm:pb-2 max-sm:pr-2"
    :class="[
      compact
        ? 'max-sm:[--bw:min(21rem,calc(100vw_-_4rem),calc((50dvh_-_6.6rem)*var(--aspect)))]'
        : 'max-sm:[--bw:min(21rem,calc(100vw_-_4rem))]',
      { 'tray-active': active },
    ]"
    :style="{ '--aspect': String(ASPECT) }"
  >
    <slot name="header" />
    <div class="relative z-10 ml-6 grid grid-cols-10 max-sm:ml-5" style="width: var(--bw)">
      <div v-for="x in range" :key="x" class="grid h-6 place-items-center text-xs font-semibold max-sm:h-5 max-sm:text-[10px]">
        {{ letter(x) }}
      </div>
    </div>

    <!-- On phones the letters overlap the empty headroom above the water -->
    <div class="flex max-sm:-mt-3.5">
      <div class="relative w-6 max-sm:w-5" :style="{ height: `calc(var(--bw) / ${ASPECT})` }" aria-hidden="true">
        <span
          v-for="y in range"
          :key="y"
          class="absolute left-0 w-full -translate-y-1/2 text-center text-xs font-semibold max-sm:text-[10px]"
          :style="{ top: `${rowFrac(y) * 100}%` }"
        >
          {{ y + 1 }}
        </span>
      </div>

      <div class="relative" style="width: var(--bw)">
        <canvas
          v-show="webgl"
          ref="canvas"
          class="block w-full rounded-sm"
          :style="{ aspectRatio: String(ASPECT) }"
          tabindex="0"
          role="application"
          :aria-label="t('grid.hint', { label: label ?? t('grid.board') })"
          @keydown="onKey"
        />

        <!-- Buttons for assistive tech (and the fallback when WebGL is missing). -->
        <div
          :class="webgl ? 'sr-only' : 'grid grid-cols-10 gap-px rounded-sm bg-water-deep p-px'"
          :style="webgl ? undefined : { width: 'var(--bw)', height: `calc(var(--bw) / ${ASPECT})` }"
        >
          <template v-for="y in range" :key="y">
            <button
              v-for="x in range"
              :key="x"
              type="button"
              tabindex="-1"
              :disabled="!interactive || shot(x, y)"
              :aria-label="`${letter(x)}${y + 1}`"
              :class="webgl ? '' : fallbackClass(x, y)"
              :style="webgl ? undefined : fallbackStyle(x, y)"
              @click="emit('click', x, y)"
              @mouseenter="emit('hover', x, y)"
            />
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
