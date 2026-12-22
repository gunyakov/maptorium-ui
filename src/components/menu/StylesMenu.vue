<template>
  <!-- Styles of the maps on screen: only maps and layers with more than one style -->
  <div v-if="maps.styledOnMap.value.length" class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.styles') }}
    <q-menu>
      <q-list dense style="min-width: 100px">
        <q-item v-for="item in maps.styledOnMap.value" :key="item.id" clickable>
          <q-item-section>{{ item.name }}</q-item-section>
          <q-item-section side>
            <q-icon name="keyboard_arrow_right" />
          </q-item-section>

          <q-menu anchor="top end" self="top start">
            <q-list dense>
              <q-item
                v-for="style in item.style"
                :key="style"
                clickable
                v-close-popup
                @click="maps.setStyle(item.id, style)"
              >
                <q-item-section side>
                  <q-icon v-if="maps.getActiveStyle(item.id) == style" name="check" />
                </q-item-section>
                <q-item-section>{{ formatStyleLabel(style) }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-item>
      </q-list>
    </q-menu>
  </div>
</template>
<script setup lang="ts">
import { useMapsList } from 'src/composables/useMapsList';
import { formatStyleLabel } from 'src/helpers/formaters';

const maps = useMapsList();
</script>
