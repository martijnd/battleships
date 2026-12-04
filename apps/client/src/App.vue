<script setup lang="ts">
import { LOCALES, locale, setLocale, t } from "./i18n";
</script>

<template>
  <main class="mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-8">
    <header class="flex items-center justify-between gap-3">
      <router-link to="/" class="inline-flex items-center gap-2 font-display text-2xl uppercase tracking-wide sm:text-3xl">
        <!-- A red peg, seen from above -->
        <svg class="h-6 w-6 sm:h-7 sm:w-7" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="17" r="13" fill="#9c1d1d" />
          <circle cx="16" cy="15" r="13" fill="#d62a2a" />
          <circle cx="11.5" cy="10.5" r="3.5" fill="#fff" opacity=".55" />
        </svg>
        <span class="leading-none">{{ t("app.name") }}</span>
      </router-link>

      <div class="flex gap-1.5" role="group" :aria-label="t('language.label')">
        <button
          v-for="code in LOCALES"
          :key="code"
          type="button"
          class="rounded-md px-2.5 py-1 font-display text-sm uppercase tracking-wide transition-[transform,box-shadow] duration-75"
          :class="
            locale === code
              ? 'translate-y-[2px] bg-case text-label shadow-[0_1px_0_#3a5262]'
              : 'bg-label text-print shadow-[inset_0_1px_0_rgb(255_255_255/.8),0_3px_0_#9fb0ba] hover:bg-white'
          "
          :aria-pressed="locale === code"
          :lang="code"
          @click="setLocale(code)"
        >
          {{ code }}
        </button>
      </div>
    </header>
    <router-view />
  </main>
</template>
