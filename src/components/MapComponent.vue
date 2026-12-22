<template>
  <div class="map-wrapper">
    <div id="map" class="map-container"></div>
    <DrawMeasureOverlay />
    <RouteHoverMeasureOverlay />
    <SeaRouteHoverOverlay />
    <GPSinfo />
    <CachedMapBar />
    <InfoBar />
  </div>
</template>
<script setup lang="ts">
import { onMounted } from 'vue';
import { getMap } from 'src/map/Map';
import { useMapsList } from 'src/composables/useMapsList';
import InfoBar from 'src/components/InfoBar.vue';
import GPSinfo from 'src/components/GPSinfo.vue';
import CachedMapBar from 'src/components/CachedMapBar.vue';
import DrawMeasureOverlay from 'src/components/DrawMeasureOverlay.vue';
import RouteHoverMeasureOverlay from 'src/components/RouteHoverMeasureOverlay.vue';
import SeaRouteHoverOverlay from 'src/components/SeaRouteHoverOverlay.vue';
import { useSettingsStore } from 'src/stores/settings';
import { useAuthStore } from 'src/stores/auth';
import Routes from 'src/API/Routes';
import init from 'src/API/init';
import Alerts from 'src/alerts';
import wait from 'src/helpers/wait';
import socket from 'src/API/Socket';
//Set up a flag to check for socket connection before initializing the map and fetching data
let noConnection = true;
//Update the flag when the socket connects
socket.on('connect', () => {
  noConnection = false;
});
socket.on('pong', () => {
  noConnection = false;
});
//On component mount
onMounted(async () => {
  const settingsStore = useSettingsStore();
  settingsStore.poiManager = false;
  settingsStore.jobManager = false;
  Alerts.showLoading('txt.preLoader');
  console.log('Waiting for socket connection...');
  //Wait for the socket connection before initializing the map and fetching data
  while (noConnection) {
    await wait(1000);
    socket.emit('ping');
  }
  // Maps and settings are for logged-in users: wait for the login dialog.
  const auth = useAuthStore();
  if (!auth.user) {
    Alerts.hideLoading();
    while (!auth.user) await wait(300);
  }
  Alerts.showLoading('txt.initializing', false, 2000);
  await init();
  const maps = useMapsList();
  await maps.refresh();
  const Map = getMap();
  Map.init();

  Routes.refresh().catch((e) => {
    console.error(e.message);
  });
});
</script>
<style lang="css" scoped>
.map-wrapper {
  position: relative;
  height: 100%;
}

.map-container {
  height: 100%;
  /* These two lines are still needed for iOS Safari */
  overflow-y: hidden !important;
  scrollbar-width: none;
  -ms-overflow-style: none;
  background: radial-gradient(circle at center, rgba(20, 20, 60, 0.8) 0%, #000 70%);
}
</style>
