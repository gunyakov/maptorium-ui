import { useSettingsStore } from 'src/stores/settings';
import { drawer } from 'src/map/Drawer';
import { getMap } from 'src/map/Map';

/**
 * Derive { sourceId: vectorLayerIds[] } from the currently-applied style,
 * grouping every layer's own `source-layer` under its `source`. MapLibre
 * Inspect's automatic source detection only works for vector sources
 * declared with a TileJSON `url` (it fetches that URL for `vector_layers`);
 * this app's composited style always uses a raw `tiles` array instead (see
 * LayerManipulator.ts), so auto-detection silently finds nothing and the
 * inspect coloring style ends up with nothing to draw for any vector base
 * map/overlay - a blank/white map, indistinguishable from the schema-
 * mismatch bug this project has hit before. Passing this in directly
 * sidesteps the broken auto-detection instead of trying to fix it.
 */
function getSourceLayersFromStyle(
  style: maplibregl.StyleSpecification | null | undefined,
): Record<string, Array<string>> {
  const sources: Record<string, Array<string>> = {};
  if (!style) return sources;

  for (const layer of style.layers) {
    if (!('source' in layer) || !('source-layer' in layer)) continue;
    const sourceId = layer.source;
    const sourceLayer = layer['source-layer'];
    if (!sourceId || !sourceLayer) continue;
    if (!sources[sourceId]) sources[sourceId] = [];
    if (!sources[sourceId].includes(sourceLayer)) sources[sourceId].push(sourceLayer);
  }

  return sources;
}

/**
 * Thin wrapper around the vendored MapLibre Inspect plugin (Pro mode ->
 * "Inspect Map"). The plugin's own toggle button is hidden - visibility is
 * driven entirely by settings.inspectMode (a single persistent control added
 * once, like layerManipulator/drawer/TileGrid, not added/removed per toggle).
 */
class MapInspector {
  private _control: MaplibreInspectInstance | null = null;

  getControl(): MaplibreInspectInstance {
    if (!this._control) {
      this._control = new window.MaplibreInspect({
        showInspectButton: false,
        showInspectMap: useSettingsStore().inspectMode,
        showMapPopup: true,
        showMapPopupOnHover: false,
        showInspectMapPopupOnHover: false,
        popup: new maplibregl.Popup({
          closeButton: false,
          closeOnClick: false,
        }),
        toggleCallback: (showInspectMap: boolean) => {
          useSettingsStore().set_inspectMode(showInspectMap);
        },
      });
    }
    return this._control;
  }

  setActive(active: boolean): void {
    const control = this.getControl();
    if (control._showInspectMap === active) return;

    // Drawer keeps its own poi-*/measure-vertex-*/tile-square-preview- circle
    // layers in sync on every 'styledata' event. MapLibre Inspect's own
    // internal setStyle() (for its synthesized coloring style, and back)
    // fires those same events - Drawer re-adding those layers mid-transition
    // raced MapLibre's painter and crashed the render loop (blank map). Pause
    // Drawer's re-sync for the transition into inspect mode; resume it
    // immediately when leaving, which re-applies it against the restored
    // real style right away instead of waiting on a future event.
    if (active) {
      drawer.setStyleSyncPaused(true);
      // Refresh right before entering - the active base map/overlays (and
      // therefore which sources exist and what their source-layers are
      // named) can have changed since this control was constructed.
      control.sources = getSourceLayersFromStyle(getMap().current()?.getStyle());
    }
    control.toggleInspector();
    if (!active) drawer.setStyleSyncPaused(false);
  }
}

export default new MapInspector();
