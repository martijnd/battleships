<script setup lang="ts">
import { LOCALES, locale, setLocale, t } from "./i18n";
</script>

<template>
  <main class="mx-auto max-w-5xl px-3 py-3 sm:px-4 sm:py-10">
    <header class="flex items-center justify-between gap-3">
      <router-link to="/" class="inline-flex items-center gap-2 font-display text-lg sm:gap-2.5 sm:text-2xl">
        <svg class="h-6 w-6 animate-bob sm:h-9 sm:w-9" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M4 22h32l-5 10H9z" fill="#ffd23f" />
          <path d="M4 22h32l-1 2H5z" fill="#fff" opacity=".5" />
          <rect x="14" y="12" width="12" height="10" rx="2" fill="#ff3b4e" />
          <rect x="18" y="6" width="4" height="6" rx="1" fill="#fff" />
          <circle cx="20" cy="17" r="2" fill="#fff" />
        </svg>
        {{ t("app.name") }}
      </router-link>

      <div
        class="flex rounded-full border border-white/15 bg-white/[0.07] p-0.5 text-xs font-bold"
        role="group"
        :aria-label="t('language.label')"
      >
        <button
          v-for="code in LOCALES"
          :key="code"
          type="button"
          class="rounded-full px-2.5 py-1 uppercase transition-colors"
          :class="locale === code ? 'bg-white text-sea-night' : 'text-white/70 hover:text-white'"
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
