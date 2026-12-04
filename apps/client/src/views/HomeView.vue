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
  <section class="mt-10 grid grid-cols-[minmax(0,1fr)] items-center gap-12 md:mt-16 md:grid-cols-[minmax(0,1fr)_auto]">
    <div class="flex max-w-md flex-col gap-6">
      <h1 class="font-display text-4xl leading-[1.02] min-[380px]:text-5xl sm:text-6xl">{{ t("home.title") }}</h1>
      <p class="text-lg text-slate-300">
        {{ t("home.intro") }}
      </p>

      <button class="btn-buoy self-start text-xl" :disabled="busy" @click="create">{{ t("home.start") }}</button>
      <p v-if="failed" class="rounded-xl bg-peg/90 px-4 py-2 text-sm font-semibold" role="alert">{{ t("home.createFailed") }}</p>

      <form class="flex gap-2" @submit.prevent="join">
        <input
          v-model="code"
          maxlength="6"
          :placeholder="t('home.codePlaceholder')"
          :aria-label="t('home.codeLabel')"
          class="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-base font-bold uppercase tracking-widest text-white placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-white/50"
        />
        <button class="btn-ghost" :disabled="!code.trim()">{{ t("home.join") }}</button>
      </form>
    </div>

    <div class="hidden justify-self-center sm:block" aria-hidden="true">
      <Grid :cells="shotCells(shots)" :ships="demoShips" :sunk="demoSunk" />
    </div>
  </section>
</template>
