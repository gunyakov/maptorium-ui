<template>
  <div class="q-ml-md cursor-pointer non-selectable">
    {{ $t('menu.sea.root') }}
    <q-menu>
      <q-list dense style="min-width: 200px">
        <q-item clickable @click="togglePorts()">
          <q-item-section>{{ $t('menu.sea.show_ports') }}</q-item-section>
          <q-item-section side>
            <q-toggle
              :model-value="Searoute.portsOnMap.value"
              dense
              @update:model-value="setPortsVisible"
              @click.stop
            />
          </q-item-section>
        </q-item>

        <q-item clickable @click="toggleRawMesh()">
          <q-item-section>{{ $t('menu.sea.show_raw_route_mesh') }}</q-item-section>
          <q-item-section side>
            <q-toggle
              :model-value="Searoute.rawMeshOnMap.value"
              dense
              @update:model-value="setRawMeshVisible"
              @click.stop
            />
          </q-item-section>
        </q-item>

        <q-item clickable v-close-popup @click="searchRoute()">
          <q-item-section>{{ $t('menu.sea.search_route') }}...</q-item-section>
        </q-item>
        <q-separator />
        <q-item clickable v-close-popup @click="clearRoute()">
          <q-item-section>{{ $t('menu.sea.clear') }}</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </div>
</template>

<script setup lang="ts">
import { ModalsList, useDialogs } from 'src/composables/useDialogs';
import Searoute from 'src/map/Searoute';
import type { SeaPortOption, SeaRouteConstraint } from 'src/map/Searoute';

interface RouteSearchDialogResult {
  from: SeaPortOption;
  to: SeaPortOption;
  constraints: Array<SeaRouteConstraint>;
}

const dialogs = useDialogs();

function togglePorts() {
  Searoute.togglePorts();
}

function setPortsVisible(value: boolean) {
  Searoute.setPortsVisible(value);
}

function toggleRawMesh() {
  Searoute.toggleRawMesh();
}

function setRawMeshVisible(value: boolean) {
  Searoute.setRawMeshVisible(value);
}

async function searchRoute() {
  const result = (await dialogs(ModalsList.SeaRouteSearch, {
    onPortSelected: (coords: [number, number]) => {
      Searoute.centerOnPoint(coords);
    },
  })) as false | RouteSearchDialogResult;

  if (!result) return;

  Searoute.find(result.from.coordinates, result.to.coordinates, 'nm', result.constraints, {
    from: result.from,
    to: result.to,
  });
}

function clearRoute() {
  Searoute.clear();
}
</script>
