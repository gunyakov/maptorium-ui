<template>
  <div v-if="visible" class="sea-route-hover-overlay">
    <q-card class="bg-primary text-white">
      <q-card-section class="q-py-sm q-px-md">
        <div class="text-weight-bold q-mb-xs">{{ $t('menu.sea.hover.from') }}</div>
        <div>{{ from }}</div>

        <div class="text-weight-bold q-mt-sm q-mb-xs">{{ $t('menu.sea.hover.to') }}</div>
        <div>{{ to }}</div>

        <div class="text-weight-bold q-mt-sm">
          {{ $t('menu.sea.hover.distance') }}: {{ distance }}
        </div>
        <div class="text-weight-bold">{{ $t('menu.sea.hover.distance_nm') }}: {{ distanceNm }}</div>
      </q-card-section>
    </q-card>
  </div>
</template>

<script setup lang="ts">
import { useSeaRouteHover } from 'src/composables/useSeaRouteHover';

const { visible, from, to, distance, distanceNm } = useSeaRouteHover();
</script>

<style scoped>
.sea-route-hover-overlay {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 5;
  min-width: 220px;
  max-width: 320px;
  pointer-events: none;
}
</style>
