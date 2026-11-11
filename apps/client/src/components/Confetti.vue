<script setup lang="ts">
const colors = ["#ffd23f", "#ff3b4e", "#3ddc84", "#ff6fb5", "#8b6cff", "#ffffff"];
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
