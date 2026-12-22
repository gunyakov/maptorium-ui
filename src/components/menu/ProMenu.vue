<template>
  <div class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.pro.root') }}
    <q-menu @show="userStyles.refresh()">
      <q-list dense style="min-width: 180px">
        <q-item clickable @click="toggleInspectMode()">
          <q-item-section>{{ $t('menu.pro.inspect_map') }}</q-item-section>
          <q-item-section side>
            <q-toggle
              :model-value="settings.inspectMode"
              dense
              @update:model-value="setInspectMode"
              @click.stop
            />
          </q-item-section>
        </q-item>
        <q-item clickable v-close-popup @click="toggleLayerInspector()">
          <q-item-section>{{ $t('menu.pro.layer_inspector') }}</q-item-section>
          <q-item-section side>
            <q-icon v-if="settings.layerInspector" name="check" />
          </q-item-section>
        </q-item>
        <q-separator />
        <q-item clickable>
          <q-item-section>{{ $t('menu.pro.user_styles.root') }}</q-item-section>
          <q-item-section side>
            <q-icon name="keyboard_arrow_right" />
          </q-item-section>

          <q-menu anchor="top end" self="top start">
            <q-list style="min-width: 220px">
              <q-item v-if="userStyles.list.value.length === 0">
                <q-item-section class="text-grey">{{ $t('menu.pro.user_styles.empty') }}</q-item-section>
              </q-item>
              <q-item
                v-for="item in userStyles.list.value"
                :key="item.ID"
                clickable
                v-close-popup
                @click="applyStyle(item.ID)"
              >
                <q-item-section>{{ item.name }}</q-item-section>
                <q-item-section side>
                  <q-btn
                    v-if="auth.isAdmin"
                    dense
                    flat
                    round
                    size="sm"
                    icon="delete"
                    @click.stop="deleteStyle(item.ID, item.name)"
                  />
                </q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-item>
      </q-list>
    </q-menu>
  </div>
</template>

<script setup lang="ts">
import { useSettingsStore } from 'src/stores/settings';
import { useUserStyles } from 'src/composables/useUserStyles';
import { useAuthStore } from 'src/stores/auth';
import mapInspector from 'src/map/MapInspector';
import Alerts from 'src/alerts';

const settings = useSettingsStore();
const userStyles = useUserStyles();
const auth = useAuthStore();

function toggleInspectMode() {
  setInspectMode(!settings.inspectMode);
}

function setInspectMode(value: boolean) {
  settings.set_inspectMode(value);
  mapInspector.setActive(value);
}

function toggleLayerInspector() {
  settings.set_layerInspector(!settings.layerInspector);
}

async function applyStyle(id: number) {
  await userStyles.apply(id);
}

async function deleteStyle(id: number, name: string) {
  const confirmed = await Alerts.confirm(
    'menu.pro.user_styles.delete_title',
    'menu.pro.user_styles.delete_confirm',
    { name },
  );
  if (!confirmed) return;
  await userStyles.remove(id);
}
</script>
