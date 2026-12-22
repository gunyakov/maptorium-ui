<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="q-dialog-plugin help-card">
      <q-card-section class="text-h6">{{ t('dialog.help.main.title') }}</q-card-section>
      <q-card-section class="q-pt-none" style="max-height: 65vh; overflow-y: auto">
        <p>{{ t('dialog.help.main.intro') }}</p>
        <p class="text-caption text-grey">{{ t('dialog.help.main.data_disclaimer') }}</p>

        <div v-for="section in sections" :key="section" class="q-mb-sm">
          <div class="text-subtitle2">{{ t(`dialog.help.main.sections.${section}.title`) }}</div>
          <div>{{ t(`dialog.help.main.sections.${section}.text`) }}</div>
        </div>

        <p class="q-mt-md">{{ t('dialog.help.main.question', { email: authorEmail }) }}</p>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('dialog.actions.close')" color="primary" @click="onDialogOK" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { useDialogPluginComponent } from 'quasar';
import { useI18n } from 'vue-i18n';

defineOptions({
  name: 'HelpDialog',
});

defineEmits([...useDialogPluginComponent.emits]);

const { t } = useI18n();
const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();

const authorEmail = 'web@gunyakov.pro';
const sections = [
  'maps',
  'layers',
  'styles',
  'formats',
  'draw',
  'gps',
  'view',
  'pro',
  'downloads',
] as const;
</script>

<style scoped>
.help-card {
  width: 700px;
  max-width: 90vw;
}
</style>
