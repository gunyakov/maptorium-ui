<template>
  <!-- Start Main Layer menu list -->
  <div class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.maps') }}
    <q-menu>
      <q-list dense style="min-width: 100px">
        <template v-for="(item, key) in maps.mapsListMenu.value" :key="key">
          <template v-if="Array.isArray(item)">
            <q-item clickable>
              <q-item-section>{{ key }}</q-item-section>
              <q-item-section side>
                <q-icon name="keyboard_arrow_right" />
              </q-item-section>

              <q-menu anchor="top end" self="top start">
                <q-list>
                  <template v-for="(subItem, subKey) in item" :key="subKey">
                    <q-separator v-if="'isDivider' in subItem" />
                    <q-item
                      v-else
                      dense
                      clickable
                      v-close-popup
                      @click="maps.setBaseMap(subItem.id, subItem.style)"
                    >
                      <q-item-section side>
                        <q-icon v-if="isActive(subItem)" name="check" />
                      </q-item-section>
                      <q-item-section
                      >{{ subItem.name }} ({{ formatMapType(subItem.format) }})</q-item-section>
                      <q-item-section side>
                        <div v-if="auth.isAdmin" class="row no-wrap items-center">
                          <q-btn
                            v-if="subItem.apiKey !== undefined"
                            flat
                            dense
                            round
                            icon="vpn_key"
                            @click.stop="openApiKeySettings(subItem)"
                          />
                          <q-btn
                            flat
                            dense
                            round
                            icon="settings"
                            @click.stop="openStorageSettings(subItem)"
                          />
                        </div>
                      </q-item-section>
                    </q-item>
                  </template>
                </q-list>
              </q-menu>
            </q-item>
          </template>
          <template v-else
            ><q-item
              clickable
              v-close-popup
              @click="maps.setBaseMap(item.id, item.style)"
            >
              <q-item-section side>
                <q-icon v-if="isActive(item)" name="check" />
              </q-item-section>
              <q-item-section
                :class="{
                  'bg-primary': isActive(item),
                  'text-white': isActive(item),
                }"
              >{{ item.name }} ({{ formatMapType(item.format) }})</q-item-section>
              <q-item-section side>
                <div v-if="auth.isAdmin" class="row no-wrap items-center">
                  <q-btn
                    v-if="item.apiKey !== undefined"
                    flat
                    dense
                    round
                    icon="vpn_key"
                    @click.stop="openApiKeySettings(item)"
                  />
                  <q-btn
                    flat
                    dense
                    round
                    icon="settings"
                    @click.stop="openStorageSettings(item)"
                  />
                </div>
              </q-item-section>
            </q-item></template
          >
        </template>
      </q-list>
    </q-menu>
  </div>
  <!-- End Main Layer menu list -->
</template>
<script setup lang="ts">
import { useAuthStore } from 'src/stores/auth';
import { useMapsList } from 'src/composables/useMapsList';
import { ModalsList, useDialogs } from 'src/composables/useDialogs';
import request from 'src/API/ajax';
import Alerts from 'src/alerts';
import type { iMapMenuItem } from 'src/interface';
import { formatMapType } from 'src/helpers/formaters';

const maps = useMapsList();
const auth = useAuthStore();
const dialogs = useDialogs();

const isActive = (item: iMapMenuItem) =>
  maps.currentBaseMap.value == item.id &&
  (item.style == null || maps.getActiveStyle(item.id) == item.style);

const openStorageSettings = async (map: iMapMenuItem) => {
  const payload: { mapID: string; mapName: string; currentPath?: string } = {
    mapID: map.id,
    mapName: map.name,
  };

  if (map.storagePath) payload.currentPath = map.storagePath;

  const path = await dialogs(ModalsList.FileTree, payload);

  if (!path) return;

  const isUpdated = await request('core.mapStorage', {
    mapID: map.id,
    path,
  }, 'post');

  if (!isUpdated) {
    Alerts.error('toast.storage.save_failed');
    return;
  }

  Alerts.success('toast.storage.updated');
  await maps.refresh();
};

const openApiKeySettings = async (map: iMapMenuItem) => {
  const key = await dialogs(ModalsList.ApiKey, {
    mapID: map.id,
    mapName: map.name,
    currentKey: map.apiKey,
  });

  if (key === false) return;

  const isUpdated = await request('core.default', {
    apiKeys: { [map.id]: key },
  }, 'post');

  if (!isUpdated) {
    Alerts.error('toast.api_key.save_failed');
    return;
  }

  Alerts.success('toast.api_key.updated');
  await maps.refresh();
};
</script>
