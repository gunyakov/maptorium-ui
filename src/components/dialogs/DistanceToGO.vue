<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="q-dialog-plugin">
      <q-card-section class="text-h6">{{ dialogTitle }}</q-card-section>
      <q-card-section>
        <q-input
          v-model.number="data.distance"
          type="number"
          min="0"
          :label="t('dialog.gps.distance_to_go.descr')"
        />
        <q-select
          v-model="data.units"
          emit-value
          map-options
          :options="distanceUnitOptions"
          :label="t('dialog.gps.distance_to_go.units')"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn color="primary" :label="t('dialog.actions.ok')" @click="onOKClick" />
        <q-btn color="primary" :label="t('dialog.actions.cancel')" @click="onDialogCancel" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, type Ref } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import type { ModalsList } from 'src/composables/useDialogs';
import { useI18n } from 'vue-i18n';
import { DistanceUnits } from 'src/enum';
import type { DistanceToGo } from 'src/interface';
const { t } = useI18n();
const distanceUnitOptions = Object.keys(DistanceUnits)
  .filter((key) => Number.isNaN(Number(key)))
  .map((key) => ({
    label: t(`distance.units.${key}`),
    value: key,
  }));
const props = defineProps<{
  modalName: ModalsList;
  distance?: number;
  units?: keyof typeof DistanceUnits;
}>();
const data: Ref<DistanceToGo> = ref({
  distance: props.distance ?? 0,
  units: props.units ?? 'nmile',
});
const dialogTitle = computed(() => t(`dialog.${props.modalName}.title`));
defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();
function onOKClick() {
  const distance = Number(data.value.distance);
  if (!Number.isFinite(distance) || distance < 0) return;
  onDialogOK({ data: { distance, units: data.value.units } });
}
</script>
