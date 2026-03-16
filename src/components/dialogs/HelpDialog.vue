<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card style="min-width: 520px; max-width: 860px; width: 90vw">
      <q-card-section class="text-h6">{{ dialogTitle }}</q-card-section>

      <q-card-section class="q-pt-none" style="max-height: 65vh; overflow-y: auto">
        <div class="text-body1 q-mb-md">{{ t('dialog.help.main.intro') }}</div>

        <div v-for="section in sections" :key="section.title" class="q-mb-md">
          <div class="text-subtitle1 text-weight-medium q-mb-xs">{{ section.title }}</div>
          <ul class="q-mt-none q-mb-none q-pl-md">
            <li v-for="item in section.items" :key="item" class="q-mb-xs">
              {{ item }}
            </li>
          </ul>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn color="primary" :label="t('dialog.actions.ok')" @click="onOKClick" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import { useI18n } from 'vue-i18n';
import type { ModalsList } from 'src/composables/useDialogs';

const { t } = useI18n();

const props = defineProps<{
  modalName: ModalsList;
}>();

const dialogTitle = computed(() => t(`dialog.${props.modalName}.title`));

const sections = computed(() => [
  {
    title: t('dialog.help.main.basemap.title'),
    items: [
      t('dialog.help.main.basemap.step1'),
      t('dialog.help.main.basemap.step2'),
      t('dialog.help.main.basemap.step3'),
    ],
  },
  {
    title: t('dialog.help.main.layers.title'),
    items: [
      t('dialog.help.main.layers.step1'),
      t('dialog.help.main.layers.step2'),
      t('dialog.help.main.layers.step3'),
    ],
  },
  {
    title: t('dialog.help.main.draw.title'),
    items: [
      t('dialog.help.main.draw.step1'),
      t('dialog.help.main.draw.step2'),
      t('dialog.help.main.draw.step3'),
    ],
  },
  {
    title: t('dialog.help.main.gps.title'),
    items: [
      t('dialog.help.main.gps.step1'),
      t('dialog.help.main.gps.step2'),
      t('dialog.help.main.gps.step3'),
      t('dialog.help.main.gps.step4'),
      t('dialog.help.main.gps.step5'),
      t('dialog.help.main.gps.step6'),
      t('dialog.help.main.gps.step7'),
    ],
  },
  {
    title: t('dialog.help.main.view.title'),
    items: [t('dialog.help.main.view.step1'), t('dialog.help.main.view.step2')],
  },
  {
    title: t('dialog.help.main.file.title'),
    items: [t('dialog.help.main.file.step1'), t('dialog.help.main.file.step2')],
  },
]);

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();

const onOKClick = () => {
  onDialogOK({ data: true });
};
</script>
