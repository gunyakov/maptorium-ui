<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="q-dialog-plugin about-card">
      <q-card-section class="text-h6">{{ t('dialog.about.title') }}</q-card-section>
      <q-card-section>
        <div>{{ t('dialog.about.version', { version: appVersion }) }}</div>
        <div>{{ t('dialog.about.description') }}</div>
        <div>{{ t('dialog.about.author', { author: appAuthor }) }}</div>
        <div>
          {{ t('dialog.about.engine', { engine: engineName }) }}
          <a :href="engineUrl" target="_blank" rel="noopener noreferrer">{{ engineUrl }}</a>
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('dialog.actions.close')" color="primary" v-close-popup @click="onDialogOK" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { useDialogPluginComponent } from 'quasar';
import { t } from 'src/i18n';

defineOptions({
  name: 'AboutDialog',
});

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();

const appVersion = '4.1.2';
const appAuthor = 'Oleg Gunyakov';
const engineName = 'MapLibre GL JS';
const engineUrl = 'https://maplibre.org/';
</script>

<style scoped>
.about-card {
  min-width: 320px;
}
</style>
