<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card style="min-width: 420px; max-width: 620px">
      <q-card-section class="text-h6">{{ dialogTitle }}</q-card-section>

      <q-card-section class="q-pt-none">
        <div class="text-body1 q-mb-sm">{{ t('dialog.help.about.description') }}</div>
        <q-list dense bordered class="rounded-borders">
          <q-item>
            <q-item-section>
              <q-item-label caption>{{ t('dialog.help.about.app_name_label') }}</q-item-label>
              <q-item-label>{{ t('dialog.help.about.app_name') }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-item>
            <q-item-section>
              <q-item-label caption>{{ t('dialog.help.about.version_label') }}</q-item-label>
              <q-item-label>{{ appVersion }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-item>
            <q-item-section>
              <q-item-label caption>{{ t('dialog.help.about.years_label') }}</q-item-label>
              <q-item-label>{{ t('dialog.help.about.years') }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-item>
            <q-item-section>
              <q-item-label caption>{{ t('dialog.help.about.author_label') }}</q-item-label>
              <q-item-label>{{ t('dialog.help.about.author') }}</q-item-label>
            </q-item-section>
          </q-item>
          <q-item>
            <q-item-section>
              <q-item-label caption>{{ t('dialog.help.about.copyright_label') }}</q-item-label>
              <q-item-label>{{ t('dialog.help.about.copyright') }}</q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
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
const appVersion = process.env.APP_VERSION;

const props = defineProps<{
  modalName: ModalsList;
}>();

const dialogTitle = computed(() => t(`dialog.${props.modalName}.title`));

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();

const onOKClick = () => {
  onDialogOK({ data: true });
};
</script>
