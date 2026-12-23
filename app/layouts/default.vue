<template>
  <div
    class="min-h-screen font-sans text-neutral-900 dark:text-neutral-100 relative"
  >
    <div
      class="fixed inset-0 z-0 bg-cover bg-center"
      style="background-image: url('/background.png')"
    />

    <div
      class="relative z-10 min-h-screen bg-white/10 dark:bg-black/40 backdrop-blur-[2px] flex flex-col"
    >
      <main class="flex-1 flex flex-col">
        <slot />
      </main>

      <footer class="p-4 flex justify-center">
        <ULocaleSelect
          :model-value="locale"
          :locales="selectLocales"
          class="w-40"
          data-testid="locale-select"
          @update:model-value="onLocaleChange"
        />
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as uiLocales from "@nuxt/ui/locale";

const { locale, locales, setLocale } = useI18n();

// ULocaleSelect expects Nuxt UI locale objects, so map the configured i18n locales to them.
const selectLocales = computed(() =>
  locales.value.map((l) => uiLocales[l.code]),
);

function onLocaleChange(value: string) {
  const match = locales.value.find((l) => l.code === value);
  if (match) setLocale(match.code);
}
</script>
