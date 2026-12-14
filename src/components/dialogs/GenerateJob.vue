<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide" :maximized="$q.screen.lt.sm">
    <q-card class="q-dialog-plugin generate-dialog-card">
      <q-card-section class="text-h6">
        {{ t('dialog.job.generate.title') }}
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="row q-col-gutter-md no-wrap items-start">
          <div class="col">
            <q-select
              v-model="mapID"
              :options="mapOptions"
              emit-value
              map-options
              outlined
              dense
              :label="t('dialog.job.main.map')"
            />
            <q-select
              v-model="fromZoom"
              class="q-mt-sm"
              :options="fromZoomOptions"
              emit-value
              map-options
              outlined
              dense
              :label="t('dialog.job.generate.from_zoom')"
            />
            <div class="q-mt-sm">
              <q-checkbox v-model="previousZoom" :label="t('dialog.job.generate.previous_zoom')" />
            </div>
            <div class="q-mt-sm">
              <q-checkbox v-model="updateTiles" :label="t('dialog.job.generate.update_tiles')" />
            </div>
            <div class="q-mt-sm">
              <q-checkbox v-model="completeTiles" :label="t('dialog.job.generate.complete_tiles')" />
            </div>
          </div>

          <div class="zoom-column">
            <div class="text-subtitle2 q-mb-sm">{{ t('dialog.job.generate.zooms') }}</div>
            <q-option-group v-model="selectedZooms" :options="zoomOptions" type="checkbox" />
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          color="primary"
          :disable="!mapID || selectedZooms.length === 0"
          :label="t('dialog.actions.ok')"
          @click="onOKClick"
        />
        <q-btn color="primary" :label="t('dialog.actions.cancel')" @click="onDialogCancel" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import { useI18n } from 'vue-i18n';
import { useMapsList, dedupeMapsByInnerID } from 'src/composables/useMapsList';
import { eMapFormat } from 'src/enum';
import type { iGenJobConfig } from 'src/interface';

defineOptions({
  name: 'GenerateJobDialog',
});

const { t } = useI18n();
const mapsList = useMapsList();

const props = defineProps<{
  polygonID: number;
  polygonPoints: Array<{ lat: number; lng: number }>;
}>();

const zoomLabel = (zoom: number) => `Z${zoom < 10 ? '0' : ''}${zoom}`;

const mapID = ref(mapsList.currentBaseMap.value || '');
const fromZoom = ref(14);
const selectedZooms = ref<Array<number>>([]);
const previousZoom = ref(true);
const updateTiles = ref(false);
const completeTiles = ref(false);

// Only image tiles can be drawn into smaller ones.
const mapOptions = computed(() =>
  dedupeMapsByInnerID(mapsList.rawMapsList.value)
    .filter((item) => item.format === eMapFormat.raster)
    .map((item) => ({ label: item.title || item.name, value: item.id })),
);

const fromZoomOptions = Array.from({ length: 20 }, (_, i) => 1 + i).map((zoom) => ({
  label: zoomLabel(zoom),
  value: zoom,
}));

const zoomOptions = computed(() =>
  Array.from({ length: fromZoom.value }, (_, i) => fromZoom.value - 1 - i).map((zoom) => ({
    label: zoomLabel(zoom),
    value: zoom,
  })),
);

// Zooms at or above the base zoom cannot be made from it.
watch(fromZoom, (base) => {
  selectedZooms.value = selectedZooms.value.filter((zoom) => zoom < base);
});

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

onMounted(async () => {
  if (mapsList.rawMapsList.value.length === 0) {
    await mapsList.refresh();
  }
  if (!mapOptions.value.some((item) => item.value === mapID.value)) {
    mapID.value = mapOptions.value[0]?.value ?? '';
  }
});

function onOKClick() {
  const order: iGenJobConfig = {
    mapID: mapID.value,
    polygonID: props.polygonID,
    polygon: props.polygonPoints,
    zoom: selectedZooms.value,
    fromZoom: fromZoom.value,
    updateTiles: updateTiles.value,
    completeTiles: completeTiles.value,
    previousZoom: previousZoom.value,
  };
  onDialogOK({ data: order });
}
</script>

<style scoped>
.generate-dialog-card {
  width: min(95vw, 640px);
  max-width: 95vw;
}

.zoom-column {
  flex: 0 0 150px;
  width: 150px;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
