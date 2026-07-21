<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="q-dialog-plugin">
      <q-card-section class="text-h6">{{ t('dialog.api_key.title', { name: mapName }) }}</q-card-section>
      <q-card-section>
        <q-input v-model="key" :label="t('dialog.api_key.label')" autofocus />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('dialog.actions.cancel')" color="primary" @click="onDialogCancel" />
        <q-btn flat :label="t('dialog.actions.ok')" color="primary" @click="onOKClick" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import { t } from 'src/i18n';

const props = defineProps<{
  mapID: string;
  mapName: string;
  currentKey?: string;
}>();

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

const key = ref(props.currentKey ?? '');

function onOKClick() {
  onDialogOK({ data: key.value });
}
</script>
