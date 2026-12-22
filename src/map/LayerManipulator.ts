import { requestPath } from 'src/API/ajax';
import { eMapFormat } from 'src/enum';
import type { iMapItem } from 'src/interface';
import { useMapLayersStore } from 'src/stores/layers';
import { useMapsList } from 'src/composables/useMapsList';
import { watch } from 'vue';
import { drawer } from 'src/map/Drawer';
import Alerts from 'src/alerts';

// Layer id prefixes for interactive "chrome" that Drawer.ts (POI rendering,
// hover highlights, the measure tool, the tile-square-download preview) and
// GPSMarker/RouteControl/Searoute (GPS position, routes, sea routes) add on top of the real map style via addLayer()
// after setStyle() - map.getStyle() reports them alongside real style layers,
// but they aren't part of "the map style" a user would want to inspect/theme
// or bake into a saved user style: they're always re-added by their own
// owners (drawer.restoreSavedDrawings() etc.), never sourced from server
// style JSON. Pro mode's Layer Inspector and getCurrentStyle() both need to
// exclude these, so the filter lives here once instead of being duplicated.
const CHROME_LAYER_PREFIXES = [
  'poi-',
  'measure-vertex-',
  'tile-square-preview-',
  'gl-draw-',
  'gps-',
  'sea-',
];

/** A vector or DEM map/layer with its loaded server style: drawn by that style's layers. */
type StyledTarget = {
  item: iMapItem;
  styleID: string;
  style: maplibregl.StyleSpecification;
};

/** Server styles declare no sources: their layers name the source they draw from. */
function sourceIDFromStyle(style: maplibregl.StyleSpecification): string | null {
  for (const layer of style.layers) {
    if ('source' in layer && typeof layer.source === 'string') return layer.source;
  }
  return null;
}

function drawsIcons(style: maplibregl.StyleSpecification): boolean {
  return style.layers.some(
    (layer) => 'layout' in layer && !!layer.layout && 'icon-image' in layer.layout,
  );
}

export function isChromeLayer(layerId: string): boolean {
  return CHROME_LAYER_PREFIXES.some((prefix) => layerId.startsWith(prefix));
}

/**
 * Layer Manipulator Plugin for MapLibre GL
 * Handles dynamic layer management without UI (can be extended later)
 *
 * Which vendored style layers apply to a given base map or overlay is data
 * that comes from the server's own MapInfo (`style` field, a folder name
 * under public_html/json/<style>/style.json) - not hardcoded here. E.g. the
 * ArcGIS World_Basemap_v2 vector base map declares `style: "arcgis"` because
 * its proprietary schema (layers like "Road", "Land", "Urban area"...) needs
 * its own converted style instead of a generic OpenMapTiles gallery style.
 */
class LayerManipulator implements maplibregl.IControl {
  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _layers: Array<iMapItem> = [];
  private _baseMap: iMapItem | null = null;
  private _extendStyleID: string = '';
  private _extendStyle: maplibregl.StyleSpecification | null = null;
  private _overlayStyles: Map<string, maplibregl.StyleSpecification> = new Map();
  private _ignoreWatchChange: boolean = false;
  private _stoppers: Array<() => void> = [];
  // True while a Pro-mode "user style" snapshot is applied as-is. Any path
  // that would normally rebuild the dynamic composited style (see the top of
  // _updateMapStyle) clears this - i.e. toggling any layer/base map, or
  // switching a layer's style variant, silently exits user-style mode and
  // resumes normal dynamic behavior for the new state.
  private _userStyleActive: boolean = false;
  // The last style handed to setStyle: an unchanged rebuild is skipped.
  private _lastAppliedStyleKey: string = '';

  /**
   * IControl required method - called when control is added to map
   */
  onAdd(map: maplibregl.Map): HTMLElement {
    //Save map instance
    this._map = map;
    //Add base layer on map
    const mapLayersStore = useMapLayersStore();
    this.setBaseMap(mapLayersStore.baseLayer).catch((e) => {
      console.error('Failed to set base map:', e);
    });
    //Watch for changes in current base map and update map style accordingly
    const mapsList = useMapsList();
    const stopBaseMapWatch = watch(mapsList.currentBaseMap, (newMapID: string) => {
      //If basemap setted by class events, ignore new value to prevent recurcive loop
      if (this._ignoreWatchChange) {
        this._ignoreWatchChange = false;
        return;
      }
      this.setBaseMap(newMapID).catch((e) => {
        console.error('Failed to set base map:', e);
      });
    });

    const stopLayersWatch = watch(
      () => mapsList.layers.value,
      (newLayers) => {
        //If layers setted by class events, ignore new value to prevent recurcive loop
        if (this._ignoreWatchChange) {
          this._ignoreWatchChange = false;
          return;
        }
        this._layers = [...newLayers];
        this._syncLayerStylesAndUpdate().catch((e) => {
          console.error('Failed to load layer styles:', e);
        });
      },
      { deep: true, immediate: true },
    );
    //Watch for style choice changes (per map/layer id, see stores/layers.ts
    //mapStyles) for an id that's already active - the id itself doesn't
    //change here so the two watchers above won't fire on their own.
    const stopStyleWatch = watch(
      () => mapLayersStore.mapStyles,
      () => {
        if (this._baseMap) {
          this.setBaseMap(this._baseMap.id).catch((e) => {
            console.error('Failed to apply base map style change:', e);
          });
        }
        this._syncLayerStylesAndUpdate().catch((e) => {
          console.error('Failed to apply layer style change:', e);
        });
      },
      { deep: true },
    );
    this._stoppers.push(stopBaseMapWatch, stopLayersWatch, stopStyleWatch);
    // Create a container for the control (can be used for UI elements if needed)
    this._container = document.createElement('div');
    // Empty div for now, can add UI elements later if needed
    return this._container;
  }

  /**
   * IControl required method - called when control is removed from map
   */
  onRemove(): void {
    this._stoppers.forEach((stop) => {
      try {
        stop();
      } catch (error) {
        console.warn('Failed to stop layer manipulator watcher', error);
      }
    });
    this._stoppers = [];
    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }
    this._map = undefined;
    this._lastAppliedStyleKey = '';
  }

  public async setBaseMap(mapID: string) {
    const mapsList = useMapsList();
    const mapInfo = await mapsList.getMapInfo(mapID);
    //console.log(mapsList.rawMapsList.value);
    if (!mapInfo) {
      console.error(`Map with ID ${mapID} does not exist`);
      return;
    }
    let needUpdate = false;
    if (this._baseMap?.id != mapInfo.id) {
      this._baseMap = mapInfo;
      needUpdate = true;
    }
    const mapLayersStore = useMapLayersStore();
    const effectiveStyle = mapLayersStore.getMapStyle(mapID, mapInfo.style) ?? 'bright';
    if (await this._getStyle(effectiveStyle)) needUpdate = true;
    if (needUpdate) this._updateMapStyle();
  }

  public async AddLayer(layerID: string) {
    this._ignoreWatchChange = true;
    const mapsList = useMapsList();
    await mapsList.addLayer(layerID);
    this._layers = [...mapsList.layers.value];
    await this._syncLayerStylesAndUpdate();
  }

  public RemoveLayer(layerID: string) {
    this._ignoreWatchChange = true;
    const mapsList = useMapsList();
    const removed = mapsList.removeLayer(layerID);
    if (removed) {
      this._layers = [...mapsList.layers.value];
      this._updateMapStyle();
    }
  }

  /**
   * Fetch (and cache) the vendored style.json for every active overlay
   * layer that declares one, then rebuild the composited map style.
   */
  private async _syncLayerStylesAndUpdate(): Promise<void> {
    await Promise.all(this._layers.map((item) => this._loadOverlayStyle(item)));
    this._updateMapStyle();
  }

  private _resolveItemStyle(item: iMapItem): string | undefined {
    return useMapLayersStore().getMapStyle(item.id, item.style);
  }

  private async _loadOverlayStyle(item: iMapItem): Promise<void> {
    const styleID = this._resolveItemStyle(item);
    if (!styleID || this._overlayStyles.has(styleID)) return;
    const jsonStyle = await requestPath<maplibregl.StyleSpecification>(
      `json/${styleID}/style.json`,
    );
    if (jsonStyle && typeof jsonStyle === 'object') {
      this._overlayStyles.set(styleID, jsonStyle);
    }
  }

  private async _getStyle(style?: string): Promise<boolean> {
    if (style != undefined && style != this._extendStyleID) {
      this._extendStyleID = style;
      console.log(`Loading style ${style} from server...`);
      const jsonStyle = await requestPath<maplibregl.StyleSpecification>(
        `json/${style}/style.json`,
      );
      console.log(`Style ${style} loaded:`, jsonStyle);
      //If style from server
      if (jsonStyle && typeof jsonStyle === 'object') {
        //Save style
        this._extendStyle = jsonStyle;
      }
      return true;
    }
    return false;
  }
  /**
   * Return the currently-rendered map style (base + active overlays + any
   * live Layer Inspector edits), for saving as a Pro-mode "user style".
   */
  public getCurrentStyle(): maplibregl.StyleSpecification | null {
    const style = this._map?.getStyle();
    if (!style) return null;
    return { ...style, layers: style.layers.filter((layer) => !isChromeLayer(layer.id)) };
  }

  /**
   * Apply a saved "user style" snapshot as-is, replacing the map's style and
   * pausing the normal dynamic base-map/overlay rebuild until the user
   * toggles a layer/base map again (see _userStyleActive).
   */
  public applyUserStyle(style: maplibregl.StyleSpecification): void {
    if (!this._map) return;
    this._userStyleActive = true;
    this._lastAppliedStyleKey = '';
    this._map.setStyle(style, { diff: false });
    this._restoreDrawingsAfterStyleChange();
  }

  public isUserStyleActive(): boolean {
    return this._userStyleActive;
  }

  /** The base map (vector or DEM) and the active overlays that have a loaded server style. */
  private _styledTargets(): { base: StyledTarget | null; overlays: Array<StyledTarget> } {
    const base =
      this._baseMap &&
      this._extendStyle &&
      (this._baseMap.format == eMapFormat.vector || this._baseMap.format == eMapFormat.dem)
        ? { item: this._baseMap, styleID: this._extendStyleID, style: this._extendStyle }
        : null;
    const overlays: Array<StyledTarget> = [];
    for (const item of this._layers) {
      if (item.format != eMapFormat.vector && item.format != eMapFormat.dem) continue;
      const styleID = this._resolveItemStyle(item);
      const style = styleID ? this._overlayStyles.get(styleID) : undefined;
      if (styleID && style) overlays.push({ item, styleID, style });
    }
    return { base, overlays };
  }

  /**
   * The map has one sprite: take it from the first style that draws icons, base map first.
   * Styles without icons (contours, hillshade) have no sprite on the server.
   */
  private _spriteStyleID(targets: Array<StyledTarget>): string {
    return targets.find((target) => drawsIcons(target.style))?.styleID ?? 'bright';
  }

  /** Each map/layer gets its own source, so two layers with one style don't share tiles. */
  private _addTargetSource(
    mainStyle: maplibregl.StyleSpecification,
    target: StyledTarget,
    isBase: boolean,
  ): string {
    const { item } = target;
    const sourceID = `src__${item.id}`;
    if (item.format == eMapFormat.dem) {
      // Elevation tiles (mapterhorn): hillshade and color-relief layers read them.
      mainStyle.sources[sourceID] = {
        type: 'raster-dem',
        encoding: 'terrarium',
        tiles: [`tile/${item.id}/{z}/{x}/{y}`],
        minzoom: 0,
        maxzoom: 15,
        tileSize: item.tileSize,
      };
    } else {
      mainStyle.sources[sourceID] = {
        type: 'vector',
        tiles: [isBase ? `tile/${item.id}/{z}/{x}/{y}.pbf` : `tile/${item.id}/{z}/{x}/{y}`],
        minzoom: 0,
        maxzoom: 14,
        format: 'pbf',
        pixel_scale: isBase ? '256' : '512',
      };
    }
    return sourceID;
  }

  /**
   * Adds the target's source and its style layers. Independently-authored styles
   * can pick the same layer id (e.g. "railway"), and one collision makes the whole
   * style invalid: every layer id is namespaced by the map it came from.
   */
  private _pushTarget(
    mainStyle: maplibregl.StyleSpecification,
    target: StyledTarget,
    isBase: boolean,
  ): void {
    const sourceID = this._addTargetSource(mainStyle, target, isBase);
    const styleSource = sourceIDFromStyle(target.style);
    for (const layer of target.style.layers) {
      const cloned = { ...layer, id: `${target.item.id}__${layer.id}` } as
        maplibregl.LayerSpecification & { source?: string };
      if (styleSource && cloned.source === styleSource) cloned.source = sourceID;
      mainStyle.layers.push(cloned);
    }
  }

  private _restoreDrawingsAfterStyleChange(): void {
    // style.load is the primary event; styledata fallback covers cases where style.load isn't observed.
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      try {
        drawer.restoreSavedDrawings();
      } finally {
        Alerts.hideLoading();
      }
    };
    this._map?.once('style.load', restore);
    this._map?.once('styledata', restore);
  }

  private _updateMapStyle() {
    // Applying a user style is a one-shot snapshot, not part of the dynamic
    // rebuild system - any real rebuild (base map/layer toggle, style
    // variant change) means the user is back to normal dynamic mode.
    this._userStyleActive = false;
    // Guard against the layers watch's immediate:true firing before the
    // initial setBaseMap()'s awaited getMapInfo()/_getStyle() chain has set
    // _baseMap - without this, an early call here built a style with no
    // base-map source, which MapLibre rendered as a blank globe.
    if (!this._map || !this._baseMap) return;
    const { base, overlays } = this._styledTargets();
    const mainStyle: maplibregl.StyleSpecification = {
      version: 8,
      name: 'MAPTORIUM',
      center: [0, 0],
      zoom: 1,
      bearing: 0,
      pitch: 0,
      sources: {},
      sprite: `http://localhost/json/${this._spriteStyleID(base ? [base, ...overlays] : overlays)}/sprite`,
      glyphs: 'json/fonts/{fontstack}/{range}.pbf',
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': '#f8f4f0' },
        },
      ],
      sky: {
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
      },
    };
    if (this._baseMap.format == eMapFormat.raster) {
      mainStyle.sources['raster-source'] = {
        type: 'raster',
        tiles: [`tile/${this._baseMap.id}/{z}/{x}/{y}`],
        minzoom: 0,
        maxzoom: 22,
        tileSize: this._baseMap.tileSize,
      };
      mainStyle.layers.push({
        id: 'raster-base-layer',
        type: 'raster',
        source: 'raster-source',
        layout: { visibility: 'visible' },
      });
    }
    // A DEM base map is an ambient terrain wash: right after background, under every overlay.
    if (base && base.item.format == eMapFormat.dem) this._pushTarget(mainStyle, base, true);
    // Overlays in fixed passes by format, not toggle order: raster bitmaps, then
    // DEM shading, then vector data.
    this._layers
      .filter((item) => item.format == eMapFormat.raster)
      .forEach((item) => {
        mainStyle.sources[`raster-source-${item.id}`] = {
          type: 'raster',
          tiles: [`tile/${item.id}/{z}/{x}/{y}`],
          minzoom: 0,
          maxzoom: 22,
          tileSize: item.tileSize,
        };
        mainStyle.layers.push({
          id: `raster-layer-${item.id}`,
          type: 'raster',
          source: `raster-source-${item.id}`,
          layout: { visibility: 'visible' },
        });
      });
    for (const format of [eMapFormat.dem, eMapFormat.vector]) {
      overlays
        .filter((target) => target.item.format == format)
        .forEach((target) => this._pushTarget(mainStyle, target, false));
    }
    // A vector base map's streets and labels stay on top of the overlays.
    if (base && base.item.format == eMapFormat.vector) this._pushTarget(mainStyle, base, true);

    const styleKey = JSON.stringify(mainStyle);
    if (styleKey === this._lastAppliedStyleKey) return;
    this._lastAppliedStyleKey = styleKey;
    Alerts.showLoading('txt.initializing', false, 2000);
    // diff: false forces a full style replacement: MapLibre's diff path never
    // resolves (no 'style.load', map stuck) whenever a raster-dem source
    // feeding a hillshade/color-relief layer is on either side of the transition.
    this._map.setStyle(mainStyle, { diff: false });
    this._restoreDrawingsAfterStyleChange();
  }
}

// Export singleton instance
export const layerManipulator = new LayerManipulator();

// Also export the class for type checking
export default LayerManipulator;
