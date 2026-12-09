<template>
  <div class="logo-header mx-auto">
    <!-- RAK co-branding variant -->
    <div
      v-if="vendorCobrandingTag === 'RAK'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <img
          v-if="themeStore.isDark"
          src="@/assets/img/logo.svg"
          class="logo-icon"
          alt="Meshtastic Logo"
        >
        <img
          v-else
          src="@/assets/img/logo-dark.svg"
          class="logo-icon"
          alt="Meshtastic Logo"
        >
        <span class="logo-separator">×</span>
        <img
          src="@/public/img/icon_rak-cropped.svg"
          class="logo-icon-partner"
          alt="RAK Logo"
        >
      </div>
      <h1 class="logo-title">
        {{ $t('header_title') }}
      </h1>
    </div>

    <!-- Hamcation event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'Hamcation'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
        <span class="logo-separator">×</span>
        <img
          src="@/assets/img/hamcation.svg"
          class="logo-icon-event"
          alt="Hamcation Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.eventName }}
      </p>
    </div>

    <!-- Open Sauce event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'Open Sauce'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
        <span class="logo-separator">×</span>
        <img
          src="@/assets/img/opensauce.webp"
          class="logo-icon-event logo-icon-opensauce"
          alt="Open Sauce 2026 Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.tagline || eventMode.eventName }}
      </p>
    </div>

    <!-- Burning Man event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'Burning Man'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
        <span class="logo-separator">×</span>
        <img
          v-if="themeStore.isDark"
          src="@/assets/img/burningmesh.webp"
          class="logo-icon-event logo-icon-burningmesh"
          alt="Burning Mesh Logo"
        >
        <img
          v-else
          src="@/assets/img/burningmesh-dark.webp"
          class="logo-icon-event logo-icon-burningmesh"
          alt="Burning Mesh Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.tagline || eventMode.eventName }}
      </p>
    </div>

    <!-- DEF CON event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'DEFCON'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
        <span class="logo-separator">×</span>
        <img
          src="@/assets/img/defcon.svg"
          class="logo-icon-event logo-icon-defcon"
          alt="DEF CON 34 Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.tagline || eventMode.eventName }}
      </p>
    </div>

    <!-- FAB26 Boston event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'FAB26'"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
        <span class="logo-separator">×</span>
        <img
          src="@/assets/img/fab26.png"
          class="logo-icon-event logo-icon-fab26"
          alt="FAB26 Boston Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.tagline || eventMode.eventName }}
      </p>
    </div>

    <!-- Hamvention event branding variant -->
    <div
      v-else-if="eventMode.enabled && eventMode.eventTag === 'Hamvention'"
      class="logo-header-content logo-header-hamvention"
    >
      <div class="logo-container">
        <img
          src="@/assets/img/hamvention.svg"
          class="logo-icon-event"
          alt="Hamvention Logo"
        >
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.eventName }}
      </p>
    </div>

    <!-- Generic event branding (theme-driven, e.g. DEFCON) -->
    <div
      v-else-if="eventMode.enabled"
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="eventMode.iconUrl"
            :src="eventMode.iconUrl"
            class="logo-icon-event"
            :alt="`${eventMode.eventName} Logo`"
          >
          <img
            v-else-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ eventMode.tagline || eventMode.eventName }}
      </p>
    </div>

    <!-- Standard variant -->
    <div
      v-else
      class="logo-header-content"
    >
      <div class="logo-container">
        <div class="logo-glow">
          <img
            v-if="themeStore.isDark"
            src="@/assets/img/logo.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
          <img
            v-else
            src="@/assets/img/logo-dark.svg"
            class="logo-icon"
            alt="Meshtastic Logo"
          >
        </div>
      </div>
      <h1 class="logo-title">
        <span class="logo-title-gradient">{{ $t('header_title') }}</span>
      </h1>
      <p class="logo-tagline">
        {{ $t('description') }}
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { vendorCobrandingTag } from '~/types/resources'
import { useThemeStore } from '~/stores/themeStore'
import { useEventMode } from '~/composables/useEventMode'

const themeStore = useThemeStore()
const { eventMode } = useEventMode()
</script>

<style scoped>
.logo-header {
  text-align: center;
  padding: 1rem 0;
}

.logo-header-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.logo-container {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.logo-glow {
  position: relative;
}

.logo-glow::before {
  content: '';
  position: absolute;
  inset: -8px;
  background: radial-gradient(circle, var(--accent-glow), transparent 70%);
  border-radius: 50%;
  opacity: 0.5;
  animation: logo-pulse 3s ease-in-out 2;
  will-change: transform, opacity;
  transform: translateZ(0);
}

@keyframes logo-pulse {
  0%, 100% { opacity: 0.5; transform: scale(1) translateZ(0); }
  50% { opacity: 0.8; transform: scale(1.05) translateZ(0); }
}

.logo-icon {
  position: relative;
  height: 4rem;
  width: 4rem;
  object-fit: contain;
  filter: drop-shadow(0 0 20px var(--accent-glow));
  transition: transform 0.3s ease, filter 0.3s ease;
}

.logo-icon:hover {
  transform: scale(1.05);
  filter: drop-shadow(0 0 30px var(--accent-subtle));
}

@media (min-width: 640px) {
  .logo-icon {
    height: 5rem;
    width: 5rem;
  }
}

@media (min-width: 768px) {
  .logo-icon {
    height: 6rem;
    width: 6rem;
  }
}

.logo-icon-partner {
  height: 6rem;
  width: 6rem;
}

@media (min-width: 640px) {
  .logo-icon-partner {
    height: 8rem;
    width: 8rem;
  }
}

.logo-icon-event {
  height: 5rem;
  width: auto;
  object-fit: contain;
  border-radius: 0.5rem;
}

/* The Open Sauce logo ships white for dark headers; darken to a solid
   silhouette in light mode so it stays visible on a light background. */
:root[data-theme="light"] .logo-icon-opensauce {
  filter: brightness(0);
}

@media (min-width: 640px) {
  .logo-icon-event {
    height: 6rem;
  }
}

@media (min-width: 768px) {
  .logo-icon-event {
    height: 7rem;
  }
}

/* The full DEF CON 34 mark (mesh burst + skull) is a detailed square, so it runs
   a little larger than the M to let the artwork read. It ships transparent and
   theme-adaptive: the opaque gradient mesh reads on either background and the
   skull's knockout face shows the page behind it, so it needs no filter/tile. */
.logo-icon-defcon {
  height: 6rem;
}

@media (min-width: 640px) {
  .logo-icon-defcon {
    height: 7rem;
  }
}

@media (min-width: 768px) {
  .logo-icon-defcon {
    height: 8rem;
  }
}

/* The Burning Mesh lockup is the same art the event firmware boots to, wordmark
   and all, so it runs a little larger than the M to keep "BURNING MESH" legible.
   It ships in two theme-paired cuts (white figure + mint wordmark for the dark
   header, ink figure + the light theme's green for the cream one) rather than a
   filter, so the green survives in both. */
.logo-icon-burningmesh {
  height: 6rem;
  border-radius: 0;
}

@media (min-width: 640px) {
  .logo-icon-burningmesh {
    height: 7rem;
  }
}

@media (min-width: 768px) {
  .logo-icon-burningmesh {
    height: 8rem;
  }
}

/* The FAB26 Boston mark is a round badge with the "26" tab breaking its top-right
   edge, so it runs a little larger than the M to let the badge read. It ships
   transparent: the navy disc pops on the cream light header and stays distinct
   from the near-black dark header, while its cream/gold/red interior reads on
   both — so it needs no filter. */
.logo-icon-fab26 {
  height: 6rem;
  border-radius: 0;
}

@media (min-width: 640px) {
  .logo-icon-fab26 {
    height: 7rem;
  }
}

@media (min-width: 768px) {
  .logo-icon-fab26 {
    height: 8rem;
  }
}

.logo-header-hamvention {
  position: relative;
  background-image: url('@/assets/img/hamvention-bg.png');
  background-size: cover;
  background-position: center;
  border-radius: 1rem;
  padding: 2rem 1rem;
  overflow: hidden;
  isolation: isolate;
}

.logo-header-hamvention::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.15) 0%, rgba(0, 0, 0, 0.45) 100%);
  z-index: -1;
}

.logo-header-hamvention .logo-title-gradient,
.logo-header-hamvention .logo-tagline {
  color: #fff;
  -webkit-text-fill-color: #fff;
  background: none;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
}

:root[data-theme="light"] .logo-header-hamvention .logo-title-gradient {
  color: #fff;
  -webkit-text-fill-color: #fff;
}

.logo-separator {
  font-size: 2rem;
  color: var(--text-muted);
  font-weight: 200;
}

.logo-title {
  font-family: 'Doto', sans-serif;
  font-size: 2rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  margin: 0;
  color: var(--text-default);
}

@media (min-width: 640px) {
  .logo-title {
    font-size: 3rem;
  }
}

@media (min-width: 768px) {
  .logo-title {
    font-size: 3.75rem;
  }
}

.logo-title-gradient {
  background: linear-gradient(135deg, var(--accent) 0%, var(--accent) 40%, var(--accent-dark) 70%, var(--accent-dark) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-shadow: none;
  filter: drop-shadow(0 2px 10px var(--accent-glow));
}

:root[data-theme="light"] .logo-title-gradient {
  background: none;
  -webkit-background-clip: unset;
  -webkit-text-fill-color: unset;
  background-clip: unset;
  color: #1a1a1a;
  filter: none;
}

.logo-tagline {
  font-size: 0.875rem;
  color: var(--text-muted);
  max-width: 80%;
  text-align: center;
  margin-top: 0.25rem;
}

@media (min-width: 640px) {
  .logo-tagline {
    font-size: 1rem;
  }
}
</style>
