<template>
  <q-layout view="hHh lpr fFf" class="shadow-2 rounded-borders">
    <q-header elevated>
      <q-bar class="q-electron-drag">
        <q-icon name="img:icons/favicon-32x32.png" />

        <div>Maptorium</div>

        <q-space />

        <UserMenu />
        <template v-if="isElectronApp()">
          <q-btn dense flat icon="minimize" @click="minimize()" />
          <q-btn dense flat icon="crop_square" @click="toggleMaximize()" />
          <q-btn dense flat icon="close" @click="closeApp()" />
        </template>
      </q-bar>
      <TopBarMenuComponent />
    </q-header>

    <q-drawer v-if="auth.isAdmin" v-model="jobManagerOpen" bordered show-if-above :width="320">
      <JobManager />
    </q-drawer>

    <q-drawer v-model="poiManagerOpen" side="right" bordered show-if-above :width="320">
      <POIManager />
    </q-drawer>

    <!--
      No show-if-above here (unlike the drawers above): that prop forces the
      drawer open on initial render whenever the viewport is above the
      breakpoint, REGARDLESS of v-model - which is exactly why this kept
      appearing on startup even with layerInspector excluded from persisted
      state and the v-if below in place (show-if-above flips the v-model
      itself, so the v-if child still mounted).
    -->
    <q-drawer v-model="layerInspectorOpen" side="right" bordered :width="340">
      <!--
        v-if (not just the drawer's own hidden/visible state) keeps this
        component entirely unmounted until first opened - it reads the live
        map style on mount, and mounting it unconditionally at app start (like
        the other drawers' panels do) raced maplibregl.Map's own construction
        in MapComponent.vue, throwing during boot even though the drawer was
        visually closed.
      -->
      <LayerInspector v-if="layerInspectorOpen" />
    </q-drawer>

    <q-page-container :style="{ height: `calc(100vh - 0px)` }">
      <MapComponent />
    </q-page-container>

    <LoginDialog />
  </q-layout>
</template>

<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import MapComponent from 'src/components/MapComponent.vue';
import POIManager from 'src/components/POIManager.vue';
import LayerInspector from 'src/components/LayerInspector.vue';
import JobManager from 'src/components/JobManager.vue';
import TopBarMenuComponent from 'src/components/TopBarMenuComponent.vue';
import LoginDialog from 'src/components/LoginDialog.vue';
import UserMenu from 'src/components/UserMenu.vue';
import { useSettingsStore } from 'src/stores/settings';
import { useAuthStore } from 'src/stores/auth';
import { getMap } from 'src/map/Map';
import { useWindowControls } from 'src/composables/useWindowControl';

const { isElectronApp, minimize, toggleMaximize, closeApp } = useWindowControls();

declare global {
  interface Window {
    appControls?: {
      minimize: () => void;
      toggleMaximize: () => void;
      close: () => void;
    };
  }
}

const settingsStore = useSettingsStore();
const auth = useAuthStore();

const jobManagerOpen = computed({
  get: () => settingsStore.jobManager,
  set: (value: boolean) => settingsStore.set_jobManager(value),
});

const poiManagerOpen = computed({
  get: () => settingsStore.poiManager,
  set: (value: boolean) => settingsStore.set_poiManager(value),
});

const layerInspectorOpen = computed({
  get: () => settingsStore.layerInspector,
  set: (value: boolean) => settingsStore.set_layerInspector(value),
});

function resizeMapAfterDrawerChange() {
  const resize = () => {
    try {
      const map = getMap().current();
      map?.resize();
    } catch {
      return;
    }
  };

  void nextTick(() => {
    resize();
    window.setTimeout(resize, 320);
  });
}

watch([jobManagerOpen, poiManagerOpen, layerInspectorOpen], () => {
  resizeMapAfterDrawerChange();
});
</script>
