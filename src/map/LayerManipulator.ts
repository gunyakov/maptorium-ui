import { requestPath } from 'src/API/ajax';
import { eMapFormat } from 'src/enum';
import type { iMapItem } from 'src/interface';
import { useMapLayersStore } from 'src/stores/layers';
import { useMapsList } from 'src/composables/useMapsList';
import { watch } from 'vue';
import { drawer } from 'src/map/Drawer';

// Layer id prefixes for interactive "chrome" that Drawer.ts (POI rendering,
// hover highlights, the measure tool, the tile-square-download preview) and
// Map.ts (GPS route history) add on top of the real map style via addLayer()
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
  'gps-route-history-',
];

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
  }

  public async setBaseMap(mapID: string, style?: string) {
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
    const effectiveStyle = style ?? mapLayersStore.getMapStyle(mapID, mapInfo.style) ?? 'bright';
    if (style) mapLayersStore.setMapStyle(mapID, style);
    if (await this._getStyle(effectiveStyle)) needUpdate = true;
    if (needUpdate) this._updateMapStyle();
  }

  public async AddLayer(layerID: string, style?: string) {
    this._ignoreWatchChange = true;
    if (style) useMapLayersStore().setMapStyle(layerID, style);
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
   * Switch the active style variant for an id that's already the base map or
   * an active overlay layer, without toggling it on/off. Use AddLayer/setBaseMap
   * to activate an id that isn't active yet.
   */
  public async SetItemStyle(id: string, style: string) {
    useMapLayersStore().setMapStyle(id, style);
    if (this._baseMap?.id === id) {
      await this.setBaseMap(id, style);
      return;
    }
    const item = this._layers.find((layer) => layer.id === id);
    if (item) {
      await this._loadOverlayStyle(item);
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
    this._map.setStyle(style, { diff: false });
    drawer.restoreSavedDrawings();
  }

  public isUserStyleActive(): boolean {
    return this._userStyleActive;
  }

  private _updateMapStyle() {
    // Applying a user style is a one-shot snapshot, not part of the dynamic
    // rebuild system - any real rebuild (base map/layer toggle, style
    // variant change) means the user is back to normal dynamic mode.
    this._userStyleActive = false;
    // Guard against the layers watch's immediate:true firing before the
    // initial setBaseMap()'s awaited getMapInfo()/_getStyle() chain has set
    // _baseMap and _extendStyleID - without this, an early call here built a
    // style with an empty _extendStyleID (malformed "json//sprite" URL) and
    // no base-map source, which MapLibre rendered as a blank globe.
    if (this._map && this._baseMap) {
      let applyExtendStyle = false;
      //If style from server is
      const mainStyle: maplibregl.StyleSpecification = {
        version: 8,
        name: 'MAPTORIUM',
        metadata: {
          'mapbox:autocomposite': false,
          'mapbox:groups': {
            '1444849242106.713': { collapsed: false, name: 'Places' },
            '1444849334699.1902': { collapsed: true, name: 'Bridges' },
            '1444849345966.4436': { collapsed: false, name: 'Roads' },
            '1444849354174.1904': { collapsed: true, name: 'Tunnels' },
            '1444849364238.8171': { collapsed: false, name: 'Buildings' },
            '1444849382550.77': { collapsed: false, name: 'Water' },
            '1444849388993.3071': { collapsed: false, name: 'Land' },
          },
        },
        center: [0, 0],
        zoom: 1,
        bearing: 0,
        pitch: 0,
        sources: {},
        sprite: `http://localhost/json/${this._extendStyleID}/sprite`,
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
        //id: 'MAPTORIUM'
      };
      //If map is raster
      if (this._baseMap?.format == eMapFormat.raster) {
        //Set tile path for base raster layout
        mainStyle.sources['raster-source'] = {
          type: 'raster',
          tiles: [`tile/${this._baseMap.id}/{z}/{x}/{y}`],
          minzoom: 0,
          maxzoom: 22,
          tileSize: this._baseMap.tileSize,
        };
        //Make base raster map visible
        mainStyle.layers.push({
          id: 'raster-base-layer',
          type: 'raster',
          source: 'raster-source',
          layout: {
            visibility: 'visible',
          },
        });
      }
      //Independently-authored vendored styles can (and do - e.g. OpenTopoMap's
      //own style and the generic "bright" OpenMapTiles gallery style both use
      //the layer id "railway") pick the same layer id. Since multiple style
      //fragments now get merged into one style at once, a collision makes
      //the whole style invalid (MapLibre rejects it, map goes blank, easy to
      //miss in the console). Namespacing every layer id by the map/style it
      //came from guarantees no collision regardless of which combination of
      //maps/layers is active together.
      const pushNamespacedLayers = (
        layers: maplibregl.StyleSpecification['layers'],
        namespace: string,
      ) => {
        for (const layer of layers) {
          mainStyle.layers.push({ ...layer, id: `${namespace}__${layer.id}` });
        }
      };
      //If base map is a raster-dem (e.g. hillshade/color-relief terrain maps) -
      //source key comes from the vendored style itself (falls back to the
      //map's own id if that style isn't loaded yet/has no layers).
      if (this._baseMap?.format == eMapFormat.dem) {
        const baseSourceKey = this._extendStyle?.layers[0]?.source || this._baseMap.id;
        mainStyle.sources[baseSourceKey] = {
          type: 'raster-dem',
          encoding: 'terrarium',
          tiles: [`tile/${this._baseMap.id}/{z}/{x}/{y}`],
          minzoom: 0,
          maxzoom: 15,
          tileSize: this._baseMap.tileSize,
        };
        // DEM base maps (hillshade/color-relief) are an ambient terrain wash -
        // push their own layers immediately (right after background) so any
        // overlay (raster, vector, contour...) always renders on top of it.
        // This is unlike a vector base map's own street/label layers, which
        // should stay on top of overlays (handled below, at the end, via the
        // shared extend-style push gated on applyExtendStyle).
        if (this._extendStyle) {
          pushNamespacedLayers(this._extendStyle.layers, this._baseMap.id);
        }
      }
      //Which source key an overlay's tiles should be registered under is
      //data too: read from the first layer of its own vendored style.json
      //(e.g. opentopomap's style references "opentopomapvector", while the
      //shared OpenMapTiles gallery styles like "bright" all reference the
      //long-standing generic "openmaptiles" key) - falls back to the map's
      //own id if it has no style or the style hasn't loaded yet.
      const overlaySourceKey = (item: iMapItem): string => {
        const styleID = this._resolveItemStyle(item);
        const overlayStyle = styleID ? this._overlayStyles.get(styleID) : undefined;
        return overlayStyle?.layers[0]?.source || item.id;
      };
      //Push each overlay layer's own vendored style layers (if any) on top of
      //its own source. Which style applies is data from the server (item.style)
      //plus the user's chosen variant (mapLayersStore), not an id check here -
      //this covers vector and dem overlays identically.
      const pushOverlayStyleLayers = (item: iMapItem) => {
        const styleID = this._resolveItemStyle(item);
        if (!styleID) return;
        const overlayStyle = this._overlayStyles.get(styleID);
        if (!overlayStyle) return;
        pushNamespacedLayers(overlayStyle.layers, item.id);
      };
      //Process overlays in fixed passes by format (rather than toggle order)
      //so terrain shading always sits below vector data/labels regardless of
      //the order layers were turned on: raster bitmaps, then DEM shading,
      //then vector data.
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
            layout: {
              visibility: 'visible',
            },
          });
        });
      this._layers
        .filter((item) => item.format == eMapFormat.dem)
        .forEach((item) => {
          mainStyle.sources[overlaySourceKey(item)] = {
            type: 'raster-dem',
            encoding: 'terrarium',
            tiles: [`tile/${item.id}/{z}/{x}/{y}`],
            minzoom: 0,
            maxzoom: 15,
            tileSize: item.tileSize,
          };
          pushOverlayStyleLayers(item);
        });
      this._layers
        .filter((item) => item.format == eMapFormat.vector)
        .forEach((item) => {
          mainStyle.sources[overlaySourceKey(item)] = {
            type: 'vector',
            tiles: [`tile/${item.id}/{z}/{x}/{y}`],
            minzoom: 0,
            maxzoom: 14,
            format: 'pbf',
            pixel_scale: '512',
          };
          pushOverlayStyleLayers(item);
        });
      //If map is vector
      if (this._baseMap?.format == eMapFormat.vector) {
        const baseSourceKey = this._extendStyle?.layers[0]?.source || 'openmaptiles';
        mainStyle.sources[baseSourceKey] = {
          type: 'vector',
          tiles: [`tile/${this._baseMap.id}/{z}/{x}/{y}.pbf`],
          minzoom: 0,
          maxzoom: 14,
          format: 'pbf',
          pixel_scale: '256',
        };
        applyExtendStyle = true;
      }

      if (this._extendStyle && applyExtendStyle) {
        //Add extend style for vector tiles
        pushNamespacedLayers(this._extendStyle.layers, this._baseMap.id);
      }
      //console.log(mainStyle);
      //Set style for map
      // diff: false forces a full style replacement instead of MapLibre's
      // incremental diff-update path. The diff path never resolves (no
      // 'style.load', map appears stuck) whenever a raster-dem source
      // feeding a hillshade/color-relief layer is involved on either side
      // of the transition - reproduced in isolation with a minimal harness
      // outside this app, in every direction (entering, leaving, between
      // two dem styles), so this isn't specific to any one map/id.
      this._map.setStyle(mainStyle, { diff: false });
      drawer.restoreSavedDrawings();
      console.log('Update map style', mainStyle);
    }
  }
}

// Export singleton instance
export const layerManipulator = new LayerManipulator();

// Also export the class for type checking
export default LayerManipulator;
