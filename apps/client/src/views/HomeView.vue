<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { PlacedShip, Shot, cellKey, shipCells, sunkShips } from "@battleships/protocol";
import Grid from "../components/Grid.vue";
import { t } from "../i18n";
import { shotCells } from "../components/boardCells";

const router = useRouter();
const code = ref("");
const busy = ref(false);
const failed = ref(false);

async function create() {
  busy.value = true;
  failed.value = false;
  try {
    const res = await fetch("/api/games", { method: "POST" });
    if (!res.ok) throw new Error(String(res.status));
    const { id } = (await res.json()) as { id: string };
    router.push(`/g/${id}`);
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

function join() {
  const id = code.value.trim().toUpperCase();
  if (id) router.push(`/g/${id}`);
}

// ---- Decorative demo board: a scripted game that loops ----
const demoShips: PlacedShip[] = [
  { kind: "carrier", x: 1, y: 1, orientation: "h" },
  { kind: "battleship", x: 6, y: 3, orientation: "v" },
  { kind: "cruiser", x: 0, y: 6, orientation: "h" },
  { kind: "submarine", x: 4, y: 8, orientation: "h" },
  { kind: "destroyer", x: 8, y: 7, orientation: "v" },
];
const occupied = new Set(demoShips.flatMap(shipCells).map(cellKey));
const script: [number, number][] = [
  [7, 0], [1, 1], [2, 1], [9, 4], [3, 1], [4, 1], [3, 4], [5, 1],
  [6, 3], [6, 4], [0, 9], [6, 5], [6, 6], [5, 5], [8, 7], [8, 8],
];
const fired = ref(0);
const shots = computed<Shot[]>(() =>
  script.slice(0, fired.value).map(([x, y]) => ({ x, y, hit: occupied.has(cellKey({ x, y })) }))
);
const demoSunk = computed(() => sunkShips(demoShips, shots.value).map((s) => s.kind));

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    fired.value = script.length;
    return;
  }
  timer = setInterval(() => {
    // Hold on the finished board for a few beats, then start over.
    fired.value = fired.value >= script.length + 4 ? 0 : fired.value + 1;
  }, 700);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <section class="mt-8 grid grid-cols-[minmax(0,1fr)] items-center gap-12 sm:mt-14 md:grid-cols-[minmax(0,1fr)_auto] md:gap-14">
    <div class="flex max-w-lg flex-col gap-7">
      <h1 class="font-display text-[clamp(3.25rem,14vw,6.5rem)] uppercase leading-[0.88] tracking-wide">{{ t("home.title") }}</h1>
      <p class="max-w-md text-lg leading-relaxed text-print-soft">
        {{ t("home.intro") }}
      </p>

      <div class="flex flex-col gap-4">
        <button class="btn-primary self-start px-7 py-3.5 text-xl" :disabled="busy" @click="create">{{ t("home.start") }}</button>
        <p v-if="failed" class="rounded-md bg-flag-red px-4 py-2 text-sm font-semibold text-white" role="alert">{{ t("home.createFailed") }}</p>

        <form class="flex max-w-sm gap-2" @submit.prevent="join">
          <input
            v-model="code"
            maxlength="6"
            :placeholder="t('home.codePlaceholder')"
            :aria-label="t('home.codeLabel')"
            class="min-w-0 flex-1 rounded-lg border-2 border-case-light/60 bg-white px-4 py-2.5 text-base font-bold uppercase tracking-[0.25em] text-print shadow-[inset_0_2px_3px_rgb(0_0_0/.1)] placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-print-soft focus:border-case focus:outline-none"
          />
          <button class="btn-secondary" :disabled="!code.trim()">{{ t("home.join") }}</button>
        </form>
      </div>
    </div>

    <div class="hidden justify-self-center sm:block" aria-hidden="true">
      <Grid :cells="shotCells(shots)" :ships="demoShips" :sunk="demoSunk" />
    </div>
  </section>
</template>
