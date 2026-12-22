<template>
  <div class="layer-inspector q-pa-sm">
    <div class="text-subtitle2 q-px-sm q-pb-sm">{{ $t('layer_inspector.title') }}</div>

    <div class="q-px-sm q-pb-sm">
      <q-input
        v-model="filterText"
        dense
        outlined
        clearable
        :placeholder="$t('layer_inspector.filter_placeholder')"
      >
        <template #prepend>
          <q-icon name="search" />
        </template>
      </q-input>
    </div>

    <div v-if="auth.isAdmin" class="row items-center q-gutter-xs q-px-sm q-pb-sm">
      <q-btn
        dense
        flat
        no-caps
        icon="save"
        :label="$t('layer_inspector.save')"
        @click="saveStyle()"
      />
    </div>

    <div v-if="filteredLayers.length === 0" class="text-caption text-grey q-px-sm">
      {{ $t('layer_inspector.empty') }}
    </div>

    <q-list v-else bordered separator>
      <q-expansion-item
        v-for="layer in filteredLayers"
        :key="layer.id"
        group="layer-inspector"
        dense-toggle
      >
        <template #header>
          <q-item-section>
            <div class="row items-center no-wrap q-gutter-xs">
              <q-badge outline color="primary">{{ layer.type }}</q-badge>
              <span class="layer-id">{{ layer.id }}</span>
            </div>
          </q-item-section>
        </template>

        <q-card flat>
          <q-card-section class="q-gutter-sm">
            <div class="row items-center justify-between">
              <div>{{ $t('layer_inspector.visible') }}</div>
              <q-toggle
                :model-value="isVisible(layer)"
                dense
                @update:model-value="(value) => setVisibility(layer, value)"
              />
            </div>

            <div v-for="prop in propsForLayer(layer)" :key="prop.key">
              <template v-if="prop.editable">
                <div v-if="prop.input === 'color'" class="row items-center justify-between">
                  <div>{{ $t(`layer_inspector.props.${prop.labelKey}`) }}</div>
                  <input
                    type="color"
                    :value="prop.value"
                    class="color-input"
                    @input="(event) => setProp(layer, prop, (event.target as HTMLInputElement).value)"
                  />
                </div>
                <div v-else>
                  <div class="row items-center justify-between">
                    <div>{{ $t(`layer_inspector.props.${prop.labelKey}`) }}</div>
                    <div class="text-caption text-grey">{{ formatNumber(prop.value) }}</div>
                  </div>
                  <q-slider
                    :model-value="prop.value as number"
                    :min="prop.min ?? 0"
                    :max="prop.max ?? 1"
                    :step="prop.step ?? 0.01"
                    dense
                    @update:model-value="(value) => value !== null && setProp(layer, prop, value)"
                  />
                </div>
              </template>
              <div v-else class="row items-center justify-between text-caption text-grey">
                <div>{{ $t(`layer_inspector.props.${prop.labelKey}`) }}</div>
                <div>expression</div>
              </div>
            </div>
          </q-card-section>
        </q-card>
      </q-expansion-item>
    </q-list>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { getMap } from 'src/map/Map';
import { isChromeLayer } from 'src/map/LayerManipulator';
import { usePrompt } from 'src/composables/usePrompt';
import { useUserStyles } from 'src/composables/useUserStyles';
import { useAuthStore } from 'src/stores/auth';

interface PropDef {
  key: string;
  kind: 'paint' | 'layout';
  input: 'color' | 'slider';
  labelKey: string;
  min?: number;
  max?: number;
  step?: number;
  // MapLibre style-spec default for this property - map.getPaintProperty()/
  // getLayoutProperty() return undefined when a style never declared the
  // property explicitly (very common - most vendored styles only set colors
  // and leave opacity/width/etc at spec default), so this is what a prop
  // resolves to in that case, NOT `min` (which was wrongly showing every
  // untouched opacity slider at 0 instead of its real ~1).
  specDefault: string | number;
  value?: string | number;
  editable: boolean;
}

const PROPS_BY_TYPE: Record<string, Array<Omit<PropDef, 'value' | 'editable'>>> = {
  fill: [
    { key: 'fill-color', kind: 'paint', input: 'color', labelKey: 'fill_color', specDefault: '#000000' },
    { key: 'fill-opacity', kind: 'paint', input: 'slider', labelKey: 'fill_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
    { key: 'fill-outline-color', kind: 'paint', input: 'color', labelKey: 'fill_outline_color', specDefault: '#000000' },
  ],
  line: [
    { key: 'line-color', kind: 'paint', input: 'color', labelKey: 'line_color', specDefault: '#000000' },
    { key: 'line-width', kind: 'paint', input: 'slider', labelKey: 'line_width', min: 0, max: 20, step: 0.5, specDefault: 1 },
    { key: 'line-opacity', kind: 'paint', input: 'slider', labelKey: 'line_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
  ],
  symbol: [
    { key: 'text-color', kind: 'paint', input: 'color', labelKey: 'text_color', specDefault: '#000000' },
    { key: 'text-halo-color', kind: 'paint', input: 'color', labelKey: 'text_halo_color', specDefault: '#000000' },
    { key: 'text-size', kind: 'layout', input: 'slider', labelKey: 'text_size', min: 0, max: 48, step: 1, specDefault: 16 },
  ],
  circle: [
    { key: 'circle-color', kind: 'paint', input: 'color', labelKey: 'circle_color', specDefault: '#000000' },
    { key: 'circle-radius', kind: 'paint', input: 'slider', labelKey: 'circle_radius', min: 0, max: 50, step: 0.5, specDefault: 5 },
    { key: 'circle-opacity', kind: 'paint', input: 'slider', labelKey: 'circle_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
  ],
  background: [
    { key: 'background-color', kind: 'paint', input: 'color', labelKey: 'background_color', specDefault: '#000000' },
    { key: 'background-opacity', kind: 'paint', input: 'slider', labelKey: 'background_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
  ],
  raster: [
    { key: 'raster-opacity', kind: 'paint', input: 'slider', labelKey: 'raster_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
  ],
  hillshade: [
    { key: 'hillshade-exaggeration', kind: 'paint', input: 'slider', labelKey: 'hillshade_exaggeration', min: 0, max: 1, step: 0.05, specDefault: 0.5 },
    { key: 'hillshade-shadow-color', kind: 'paint', input: 'color', labelKey: 'hillshade_shadow_color', specDefault: '#000000' },
    { key: 'hillshade-highlight-color', kind: 'paint', input: 'color', labelKey: 'hillshade_highlight_color', specDefault: '#ffffff' },
  ],
  'fill-extrusion': [
    { key: 'fill-extrusion-color', kind: 'paint', input: 'color', labelKey: 'fill_extrusion_color', specDefault: '#000000' },
    { key: 'fill-extrusion-opacity', kind: 'paint', input: 'slider', labelKey: 'fill_extrusion_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
    { key: 'fill-extrusion-height', kind: 'paint', input: 'slider', labelKey: 'fill_extrusion_height', min: 0, max: 500, step: 1, specDefault: 0 },
  ],
  heatmap: [
    { key: 'heatmap-opacity', kind: 'paint', input: 'slider', labelKey: 'heatmap_opacity', min: 0, max: 1, step: 0.05, specDefault: 1 },
    { key: 'heatmap-intensity', kind: 'paint', input: 'slider', labelKey: 'heatmap_intensity', min: 0, max: 10, step: 0.5, specDefault: 1 },
  ],
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

const prompt = usePrompt();
const userStyles = useUserStyles();
const auth = useAuthStore();
const filterText = ref('');
const layers = ref<Array<maplibregl.LayerSpecification>>([]);

function refreshLayers() {
  const style = getMap().current()?.getStyle();
  layers.value = style?.layers ? style.layers.filter((layer) => !isChromeLayer(layer.id)) : [];
}

function onStyleData() {
  refreshLayers();
}

onMounted(() => {
  refreshLayers();
  getMap().current()?.on('styledata', onStyleData);
});

onBeforeUnmount(() => {
  getMap().current()?.off('styledata', onStyleData);
});

const filteredLayers = computed(() => {
  const needle = filterText.value.trim().toLowerCase();
  if (!needle) return layers.value;
  return layers.value.filter(
    (layer) => layer.id.toLowerCase().includes(needle) || layer.type.toLowerCase().includes(needle),
  );
});

function isVisible(layer: maplibregl.LayerSpecification): boolean {
  const map = getMap().current();
  const visibility = map?.getLayoutProperty(layer.id, 'visibility' as never);
  return visibility !== 'none';
}

function setVisibility(layer: maplibregl.LayerSpecification, value: boolean) {
  const map = getMap().current();
  map?.setLayoutProperty(layer.id, 'visibility' as never, value ? 'visible' : 'none');
}

function toHexColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value) ? value : fallback;
}

function formatNumber(value: unknown): string {
  return typeof value === 'number' ? String(Math.round(value * 100) / 100) : '';
}

function propsForLayer(layer: maplibregl.LayerSpecification): Array<PropDef> {
  const defs = PROPS_BY_TYPE[layer.type] ?? [];
  const map = getMap().current();

  return defs.map((def) => {
    const rawValue =
      def.kind === 'paint'
        ? map?.getPaintProperty(layer.id, def.key as never)
        : map?.getLayoutProperty(layer.id, def.key as never);

    const editable = rawValue === undefined || typeof rawValue === 'string' || typeof rawValue === 'number';

    return {
      ...def,
      editable,
      value:
        def.input === 'color'
          ? toHexColor(rawValue, def.specDefault as string)
          : typeof rawValue === 'number'
            ? rawValue
            : (def.specDefault as number),
    };
  });
}

function setProp(layer: maplibregl.LayerSpecification, prop: PropDef, value: string | number) {
  const map = getMap().current();
  if (!map) return;
  if (prop.kind === 'paint') map.setPaintProperty(layer.id, prop.key as never, value);
  else map.setLayoutProperty(layer.id, prop.key as never, value);
}

async function saveStyle() {
  const name = (await prompt(
    'menu.pro.user_styles.save_title',
    'menu.pro.user_styles.save_prompt',
    { model: '', type: 'text' },
  )) as string | false;

  if (!name) return;
  const trimmed = name.trim();
  if (!trimmed) return;

  await userStyles.save(trimmed);
}
</script>

<style scoped>
.layer-inspector {
  height: 100%;
  overflow-y: auto;
}

.layer-id {
  font-family: monospace;
  font-size: 0.8rem;
  word-break: break-all;
}

.color-input {
  width: 32px;
  height: 24px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
</style>
