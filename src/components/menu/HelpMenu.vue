<template>
  <div class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.help.root') }}
    <q-menu>
      <q-list dense style="min-width: 180px">
        <q-item clickable v-close-popup @click="openAbout">
          <q-item-section>{{ $t('menu.help.about') }}</q-item-section>
        </q-item>
        <q-item clickable v-close-popup @click="openHelp">
          <q-item-section>{{ $t('menu.help.help') }}</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </div>
</template>

<script setup lang="ts">
import { ModalsList, useDialogs } from 'src/composables/useDialogs';

const runDialog = useDialogs();

const openAbout = async () => {
  await runDialog(ModalsList.HelpAbout);
};

const openHelp = async () => {
  await runDialog(ModalsList.HelpMain);
};
</script>
