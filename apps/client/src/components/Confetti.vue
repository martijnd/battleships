<script setup lang="ts">
// A shower of pegs: red hits, white misses, and a few lamp colours.
const colors = ["#d62a2a", "#f1ecdf", "#d62a2a", "#f1ecdf", "#3aa55c", "#f2b632"];
const pieces = Array.from({ length: 48 }, (_, i) => ({
  left: `${Math.random() * 100}%`,
  background: colors[i % colors.length],
  animationDuration: `${2.4 + Math.random() * 2}s`,
  animationDelay: `${Math.random() * 1.2}s`,
}));
</script>

<template>
  <div class="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
    <span v-for="(style, i) in pieces" :key="i" class="confetti-piece" :style="style" />
  </div>
</template>
