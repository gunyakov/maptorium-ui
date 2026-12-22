<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="q-dialog-plugin sea-route-dialog">
      <q-card-section class="text-h6">{{ dialogTitle }}</q-card-section>

      <q-card-section class="q-gutter-md">
        <q-select
          v-model="fromPort"
          :options="fromOptions"
          option-label="label"
          use-input
          fill-input
          hide-selected
          input-debounce="0"
          outlined
          dense
          :label="t('dialog.sea.route_search.from')"
          @filter="(value, update) => filterPorts(value, update, 'from')"
          @update:model-value="onFromSelected"
        />

        <q-select
          v-model="channel1"
          :options="channel1Options"
          option-label="label"
          option-value="value"
          emit-value
          map-options
          outlined
          dense
          :label="t('dialog.sea.route_search.channel_1')"
          @update:model-value="onChannel1Selected"
        />

        <q-btn-toggle
          v-model="channelMode1"
          spread
          no-caps
          unelevated
          toggle-color="primary"
          :disable="channel1 === 'none'"
          :options="channelModeOptions"
        />

        <q-select
          v-model="channel2"
          :options="channel2Options"
          option-label="label"
          option-value="value"
          emit-value
          map-options
          outlined
          dense
          :label="t('dialog.sea.route_search.channel_2')"
          @update:model-value="onChannel2Selected"
        />

        <q-btn-toggle
          v-model="channelMode2"
          spread
          no-caps
          unelevated
          toggle-color="primary"
          :disable="channel2 === 'none'"
          :options="channelModeOptions"
        />

        <q-select
          v-model="toPort"
          :options="toOptions"
          option-label="label"
          use-input
          fill-input
          hide-selected
          input-debounce="0"
          outlined
          dense
          :label="t('dialog.sea.route_search.to')"
          @filter="(value, update) => filterPorts(value, update, 'to')"
          @update:model-value="onToSelected"
        />
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          color="primary"
          :label="t('dialog.actions.ok')"
          :disable="okDisabled"
          @click="onOKClick"
        />
        <q-btn color="primary" :label="t('dialog.actions.cancel')" @click="onDialogCancel" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, type Ref } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import { useI18n } from 'vue-i18n';
import type { ModalsList } from 'src/composables/useDialogs';
import type {
  SeaPortOption,
  SeaRouteChannelMode,
  SeaRouteConstraint,
  SeaRouteVia,
} from 'src/map/Searoute';
import Searoute from 'src/map/Searoute';

type FilterField = 'from' | 'to';

interface RouteSearchDialogResult {
  from: SeaPortOption;
  to: SeaPortOption;
  constraints: Array<SeaRouteConstraint>;
}

const { t } = useI18n();

const props = defineProps<{
  modalName: ModalsList;
  onPortSelected?: (coords: [number, number]) => void;
}>();

defineEmits([...useDialogPluginComponent.emits]);
const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

const allPorts = Searoute.getPorts();
const fromOptions: Ref<Array<SeaPortOption>> = ref(allPorts);
const toOptions: Ref<Array<SeaPortOption>> = ref(allPorts);

const fromPort: Ref<SeaPortOption | null> = ref(null);
const toPort: Ref<SeaPortOption | null> = ref(null);
const channel1: Ref<SeaRouteVia> = ref('none');
const channelMode1: Ref<SeaRouteChannelMode> = ref('force_use');
const channel2: Ref<SeaRouteVia> = ref('none');
const channelMode2: Ref<SeaRouteChannelMode> = ref('force_use');

const dialogTitle = computed(() => t(`dialog.${props.modalName}.title`));

const channelOptions = computed(() => [
  { label: t('dialog.sea.route_search.via_options.none'), value: 'none' as SeaRouteVia },
  {
    label: t('dialog.sea.route_search.via_options.cape_town'),
    value: 'cape_town' as SeaRouteVia,
  },
  {
    label: t('dialog.sea.route_search.via_options.panama_canal'),
    value: 'panama_canal' as SeaRouteVia,
  },
  {
    label: t('dialog.sea.route_search.via_options.suez_canal'),
    value: 'suez_canal' as SeaRouteVia,
  },
  {
    label: t('dialog.sea.route_search.via_options.magellan_channel'),
    value: 'magellan_channel' as SeaRouteVia,
  },
  {
    label: t('dialog.sea.route_search.via_options.malaka_strait'),
    value: 'malaka_strait' as SeaRouteVia,
  },
]);

const channel1Options = computed(() => {
  return channelOptions.value.filter(
    (item) => item.value === 'none' || item.value !== channel2.value,
  );
});

const channel2Options = computed(() => {
  return channelOptions.value.filter(
    (item) => item.value === 'none' || item.value !== channel1.value,
  );
});

const channelModeOptions = computed(() => [
  {
    label: t('dialog.sea.route_search.channel_mode.force_use'),
    value: 'force_use' as SeaRouteChannelMode,
  },
  {
    label: t('dialog.sea.route_search.channel_mode.force_except'),
    value: 'force_except' as SeaRouteChannelMode,
  },
]);

const okDisabled = computed(() => !fromPort.value || !toPort.value);

function filterPorts(value: string, update: (fn: () => void) => void, field: FilterField) {
  update(() => {
    const needle = value.trim().toLowerCase();
    const filtered =
      needle.length === 0
        ? allPorts
        : allPorts.filter((port) => {
            return (
              port.label.toLowerCase().includes(needle) ||
              port.value.toLowerCase().includes(needle) ||
              port.country.toLowerCase().includes(needle)
            );
          });

    if (field === 'from') {
      fromOptions.value = filtered;
      return;
    }
    toOptions.value = filtered;
  });
}

function onFromSelected(port: SeaPortOption | null) {
  if (!port) return;
  props.onPortSelected?.(port.coordinates);
}

function onToSelected(port: SeaPortOption | null) {
  if (!port) return;
  props.onPortSelected?.(port.coordinates);
}

function onChannel1Selected(value: SeaRouteVia) {
  if (value !== 'none' && value === channel2.value) {
    channel2.value = 'none';
    channelMode2.value = 'force_use';
  }
}

function onChannel2Selected(value: SeaRouteVia) {
  if (value !== 'none' && value === channel1.value) {
    channel1.value = 'none';
    channelMode1.value = 'force_use';
  }
}

function onOKClick() {
  if (!fromPort.value || !toPort.value) return;
  const constraints: Array<SeaRouteConstraint> = [];
  const selected = new Set<SeaRouteVia>();
  if (channel1.value !== 'none') {
    constraints.push({ via: channel1.value, mode: channelMode1.value });
    selected.add(channel1.value);
  }
  if (channel2.value !== 'none' && !selected.has(channel2.value)) {
    constraints.push({ via: channel2.value, mode: channelMode2.value });
  }

  const payload: RouteSearchDialogResult = {
    from: fromPort.value,
    to: toPort.value,
    constraints,
  };
  onDialogOK({ data: payload });
}
</script>

<style scoped>
.sea-route-dialog {
  width: min(640px, 95vw);
}
</style>
