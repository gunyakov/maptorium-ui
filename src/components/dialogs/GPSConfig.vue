<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide" backdrop-filter="blur(4px) grayscale(100%)">
    <q-card class="q-dialog-plugin">
      <q-card-section class="text-h6">{{ dialogTitle }}</q-card-section>
      <q-card-section>
        <div class="text-caption q-mb-sm">{{ t('dialog.gps.config.hint') }}</div>
        <q-input v-model="GPS.data.value.host" :label="t('dialog.gps.config.host')" />
        <q-input
          v-model.number="GPS.data.value.port"
          type="number"
          :label="t('dialog.gps.config.port')"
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
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDialogPluginComponent } from 'quasar';
import { useGPS } from 'src/composables/useGPS';
import type { ModalsList } from 'src/composables/useDialogs';

const { t } = useI18n();
const GPS = useGPS();
const props = defineProps<{
  modalName: ModalsList;
}>();
const dialogTitle = computed(() => t(`dialog.${props.modalName}.title`));

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

function onOKClick() {
  onDialogOK({ data: GPS.data.value });
}
</script>
