<script setup lang="ts">
import { LOCALES, locale, setLocale, t } from "./i18n";
import { muted } from "./audio/sfx";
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

      <div class="flex items-center gap-3">
        <!-- Sound on/off; pressed in while sound is on, like the language keys -->
        <button
          type="button"
          class="grid h-8 w-9 place-items-center rounded-md transition-[transform,box-shadow] duration-75"
          :class="
            muted
              ? 'bg-label text-print shadow-[inset_0_1px_0_rgb(255_255_255/.8),0_3px_0_#9fb0ba] hover:bg-white'
              : 'translate-y-[2px] bg-case text-label shadow-[0_1px_0_#3a5262]'
          "
          :aria-label="t('sound.label')"
          :aria-pressed="!muted"
          :title="t('sound.label')"
          @click="muted = !muted"
        >
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
            <template v-if="muted">
              <path d="M17 9l5 6M22 9l-5 6" />
            </template>
            <template v-else>
              <path d="M16.5 8.5a5 5 0 0 1 0 7" />
              <path d="M19.5 5.5a9 9 0 0 1 0 13" />
            </template>
          </svg>
        </button>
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
      </div>
    </header>
    <router-view />
  </main>
</template>
