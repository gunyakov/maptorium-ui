<template>
  <div class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.about.root') }}
    <q-menu>
      <q-list dense style="min-width: 100px">
        <q-item clickable v-close-popup @click="openHelp">
          <q-item-section side>
            <q-icon name="help" />
          </q-item-section>
          <q-item-section>{{ $t('menu.about.help') }}</q-item-section>
        </q-item>
        <q-item clickable v-close-popup @click="openAbout">
          <q-item-section side>
            <q-icon name="info" />
          </q-item-section>
          <q-item-section>{{ $t('menu.about.about') }}</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </div>
</template>
<script setup lang="ts">
import { ModalsList, useDialogs } from 'src/composables/useDialogs';

const dialogs = useDialogs();

const openHelp = async () => {
  await dialogs(ModalsList.Help);
};

const openAbout = async () => {
  await dialogs(ModalsList.About);
};
</script>
