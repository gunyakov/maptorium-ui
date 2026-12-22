import { requestPath } from 'src/API/ajax';
import { eMapFormat, eMapType } from 'src/enum';
import type { iMapItem } from 'src/interface';
import { useMapLayersStore } from 'src/stores/layers';
import { useMapsList } from 'src/composables/useMapsList';
import { watch } from 'vue';
import { drawer } from 'src/map/Drawer';
import Alerts from 'src/alerts';

/** A vector or DEM map/layer: drawn by the layers of its server style. */
type StyledTarget = {
  key: string;
  item: iMapItem;
  styles: Array<string>;
  sourceID: string;
};

/**
 * Layer Manipulator Plugin for MapLibre GL
 * Handles dynamic layer management without UI (can be extended later)
 */
class LayerManipulator implements maplibregl.IControl {
  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _layers: Array<iMapItem> = [];
  private _baseMap: iMapItem | null = null;
  private _lastAppliedStyleKey: string = '';
  private _ignoreWatchChange: boolean = false;
  private _stoppers: Array<() => void> = [];
  private _styleControl: HTMLDivElement | undefined = undefined;
  private _styleControlsKey: string = '';
  private _styledTargets: Array<StyledTarget> = [];
  private _selectedStylesByTarget: Record<string, string> = {};
  private _styleCache: Record<string, maplibregl.StyleSpecification> = {};

  private _onStyleSelectionChange = (event: Event) => {
    const select = event.target as HTMLSelectElement;
    if (!select || select.tagName !== 'SELECT') return;
    const targetKey = select.dataset.targetKey;
    if (!targetKey) return;
    this._selectedStylesByTarget[targetKey] = select.value;
    this._loadStylesForTargets()
      .then(() => {
        this._syncStyleControls();
        this._updateMapStyle();
      })
      .catch((error) => {
        console.error('Failed to apply selected style:', error);
      });
  };

  private _getTargetKey(item: iMapItem): string {
    return `${item.type}:${item.id}`;
  }

  private _toSourceID(item: iMapItem): string {
    const key = this._getTargetKey(item).replace(/[^a-zA-Z0-9_-]/g, '_');
    return `openmaptiles_${key}`;
  }

  private _styleCacheKey(item: iMapItem, styleID: string): string {
    return `${item.type}:${item.id}:${styleID}`;
  }

  private _sanitizeStyles(item: iMapItem): Array<string> {
    const nextStyles: Array<string> = [];
    if (!Array.isArray(item.style)) return nextStyles;
    item.style.forEach((styleID) => {
      if (typeof styleID !== 'string') return;
      const normalizedStyle = styleID.trim();
      if (!normalizedStyle) return;
      if (!nextStyles.includes(normalizedStyle)) {
        nextStyles.push(normalizedStyle);
      }
    });
    return nextStyles;
  }

  private _collectStyledTargets(): Array<StyledTarget> {
    const targets: Array<StyledTarget> = [];
    const knownKeys = new Set<string>();
    const addTarget = (item: iMapItem | null | undefined) => {
      if (!item) return;
      const styles = this._sanitizeStyles(item);
      const isDem = item.format === eMapFormat.dem;
      if (!(item.format === eMapFormat.vector || (isDem && styles.length > 0))) return;
      const key = this._getTargetKey(item);
      if (knownKeys.has(key)) return;
      knownKeys.add(key);
      targets.push({
        key,
        item,
        styles,
        sourceID: this._toSourceID(item),
      });
    };

    addTarget(this._baseMap);
    this._layers.forEach((layer) => {
      addTarget(layer);
    });
    // Terrain shading under vector data, whichever was turned on first.
    const isDem = (target: StyledTarget) => target.item.format === eMapFormat.dem;
    return [...targets.filter(isDem), ...targets.filter((target) => !isDem(target))];
  }

  private _resolveStyles(preferredBaseStyle?: string): void {
    this._styledTargets = this._collectStyledTargets();
    const activeKeys = new Set(this._styledTargets.map((target) => target.key));

    Object.keys(this._selectedStylesByTarget).forEach((key) => {
      if (!activeKeys.has(key)) {
        delete this._selectedStylesByTarget[key];
      }
    });

    this._styledTargets.forEach((target) => {
      const styles = target.styles.length > 0 ? target.styles : ['bright'];
      const existingStyle = this._selectedStylesByTarget[target.key];
      const isBaseTarget = this._baseMap && target.key === this._getTargetKey(this._baseMap);

      if (isBaseTarget && preferredBaseStyle && styles.includes(preferredBaseStyle)) {
        this._selectedStylesByTarget[target.key] = preferredBaseStyle;
        return;
      }

      if (existingStyle && styles.includes(existingStyle)) {
        this._selectedStylesByTarget[target.key] = existingStyle;
        return;
      }

      this._selectedStylesByTarget[target.key] = styles[0] as string;
    });
  }

  /** Server styles declare no sources: their layers name the source they draw from. */
  private _sourceIDFromStyle(styleSpec: maplibregl.StyleSpecification): string | null {
    for (const layer of styleSpec.layers) {
      if ('source' in layer && typeof layer.source === 'string') return layer.source;
    }
    return null;
  }

  private _styleLayerPrefix(targetKey: string): string {
    return `${targetKey.replace(/[^a-zA-Z0-9_-]/g, '_')}__`;
  }

  /**
   * The map has one sprite: take it from the first style that draws icons, base map first.
   * Styles without icons (contours, hillshade) have no sprite on the server.
   */
  private _selectedSpriteStyleID(): string {
    const baseKey = this._baseMap ? this._getTargetKey(this._baseMap) : '';
    const candidates = [...this._styledTargets].sort(
      (a, b) => Number(b.key === baseKey) - Number(a.key === baseKey),
    );
    for (const target of candidates) {
      const styleID = this._selectedStylesByTarget[target.key];
      const style = styleID
        ? this._styleCache[this._styleCacheKey(target.item, styleID)]
        : undefined;
      const drawsIcons = style?.layers.some(
        (layer) => 'layout' in layer && layer.layout && 'icon-image' in layer.layout,
      );
      if (styleID && drawsIcons) return styleID;
    }
    return 'bright';
  }

  private async _loadStyleForTarget(
    target: StyledTarget,
    styleID: string,
  ): Promise<maplibregl.StyleSpecification | null> {
    const path = `json/${styleID}/style.json`;
    try {
      const style = await requestPath<maplibregl.StyleSpecification>(`${path}?v=${Date.now()}`);
      if (style && typeof style === 'object') return style;
    } catch (error) {
      console.error(`Failed to load style ${styleID} for ${target.key} from ${path}`, error);
    }
    return null;
  }

  private async _loadStylesForTargets(): Promise<void> {
    const requests = this._styledTargets.map(async (target) => {
      const styleID = this._selectedStylesByTarget[target.key] ?? 'bright';
      const cacheKey = this._styleCacheKey(target.item, styleID);

      const jsonStyle = await this._loadStyleForTarget(target, styleID);
      if (jsonStyle) {
        this._styleCache[cacheKey] = jsonStyle;
        return;
      }

      console.warn(`Style ${styleID} for ${target.key} is not available and will be skipped`);
    });
    await Promise.all(requests);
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

  /**
   * IControl required method - called when control is added to map
   */
  onAdd(map: maplibregl.Map): HTMLElement {
    //Save map instance
    this._map = map;
    this._lastAppliedStyleKey = '';
    this._container = document.createElement('div');
    this._container.className = 'maptorium-layer-manipulator';

    this._styleControl = document.createElement('div');
    this._styleControl.className = 'maplibregl-ctrl maplibregl-ctrl-group maptorium-style-control';
    this._styleControl.addEventListener('change', this._onStyleSelectionChange);
    this._container.appendChild(this._styleControl);

    const mapsList = useMapsList();
    this._layers = [...mapsList.layers.value];
    //Add base layer on map
    const mapLayersStore = useMapLayersStore();
    this.setBaseMap(mapLayersStore.baseLayer).catch((e) => {
      console.error('Failed to set base map:', e);
    });
    //Watch for changes in current base map and update map style accordingly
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
      async (newLayers) => {
        //If layers setted by class events, ignore new value to prevent recurcive loop
        if (this._ignoreWatchChange) {
          this._ignoreWatchChange = false;
          return;
        }
        this._layers = [...newLayers];
        try {
          this._resolveStyles();
          await this._loadStylesForTargets();
          this._syncStyleControls();
        } catch (error) {
          console.error('Failed to refresh style after layers update:', error);
        }
        this._updateMapStyle();
      },
      { deep: true },
    );
    this._stoppers.push(stopBaseMapWatch, stopLayersWatch);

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
    if (this._styleControl) {
      this._styleControl.removeEventListener('change', this._onStyleSelectionChange);
    }
    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }
    this._styleControl = undefined;
    this._styleControlsKey = '';
    this._styledTargets = [];
    this._selectedStylesByTarget = {};
    this._lastAppliedStyleKey = '';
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
      // Force re-apply when base map changes to avoid stale style artifacts.
      this._lastAppliedStyleKey = '';
      needUpdate = true;
    }
    // Always sync active overlay snapshot before resolving vector targets.
    this._layers = [...mapsList.layers.value];
    this._resolveStyles(style);
    try {
      await this._loadStylesForTargets();
    } catch (error) {
      console.error('Failed loading vector styles during base map switch:', error);
    }
    this._syncStyleControls();
    if (needUpdate) {
      this._updateMapStyle();
      return;
    }
    this._updateMapStyle();
  }

  public async AddLayer(layerID: string, style?: string) {
    this._ignoreWatchChange = true;
    const mapsList = useMapsList();
    await mapsList.addLayer(layerID);
    this._layers = [...mapsList.layers.value];
    this._resolveStyles(style);
    try {
      await this._loadStylesForTargets();
    } catch (error) {
      console.error('Failed loading vector styles after layer add:', error);
    }
    this._syncStyleControls();
    this._updateMapStyle();
  }

  public RemoveLayer(layerID: string) {
    this._ignoreWatchChange = true;
    const mapsList = useMapsList();
    const removed = mapsList.removeLayer(layerID);
    if (removed) {
      this._layers = [...mapsList.layers.value];
      this._resolveStyles();
      this._loadStylesForTargets()
        .then(() => {
          this._syncStyleControls();
          this._updateMapStyle();
        })
        .catch((error) => {
          console.error('Failed to update style after removing layer:', error);
          this._updateMapStyle();
        });
    }
  }

  private _syncStyleControls(): void {
    if (!this._styleControl) return;

    const dropdownTargets = this._styledTargets.filter((target) => target.styles.length > 1);
    const controlsKey = dropdownTargets
      .map((target) => {
        const selected = this._selectedStylesByTarget[target.key] ?? '';
        return `${target.key}:${target.styles.join(',')}:${selected}`;
      })
      .join('|');

    if (controlsKey === this._styleControlsKey) return;
    this._styleControlsKey = controlsKey;
    this._styleControl.innerHTML = '';

    if (dropdownTargets.length === 0) {
      this._styleControl.style.display = 'none';
      return;
    }

    this._styleControl.style.display = '';
    dropdownTargets.forEach((target) => {
      const row = document.createElement('div');
      row.className = 'maptorium-style-row';
      const targetTypeLabel = target.item.type === eMapType.map ? 'Map' : 'Layer';

      const label = document.createElement('label');
      label.className = 'maptorium-style-label';
      label.textContent = `${targetTypeLabel}: ${target.item.name}`;

      const select = document.createElement('select');
      select.className = 'maptorium-style-select';
      select.dataset.targetKey = target.key;
      select.setAttribute('aria-label', `${targetTypeLabel} ${target.item.name} style`);
      target.styles.forEach((styleID) => {
        const option = document.createElement('option');
        option.value = styleID;
        option.text = styleID;
        select.appendChild(option);
      });
      select.value = this._selectedStylesByTarget[target.key] ?? target.styles[0] ?? 'bright';

      row.appendChild(label);
      row.appendChild(select);
      this._styleControl?.appendChild(row);
    });
  }

  private _updateMapStyle() {
    if (this._map) {
      if (!this._baseMap) return;
      const spriteStyleID = this._selectedSpriteStyleID();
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
        sprite: `http://localhost/json/${spriteStyleID}/sprite`,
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
      //const mapLayersStore = useMapLayersStore();
      //const hideWater = mapLayersStore.hideWaterPolygons;
      this._layers.forEach((item) => {
        if (item.format == eMapFormat.raster) {
          //Set tile path for base raster layout
          mainStyle.sources[`raster-source-${item.id}`] = {
            type: 'raster',
            tiles: [`tile/${item.id}/{z}/{x}/{y}`],
            minzoom: 0,
            maxzoom: 22,
            tileSize: item.tileSize,
          };
          //Make base raster map visible
          mainStyle.layers.push({
            id: `raster-layer-${item.id}`,
            type: 'raster',
            source: `raster-source-${item.id}`,
            layout: {
              visibility: 'visible',
            },
          });
        }
      });

      this._styledTargets.forEach((target) => {
        if (target.item.format === eMapFormat.dem) {
          // Elevation tiles (mapterhorn): hillshade and color-relief layers read them.
          mainStyle.sources[target.sourceID] = {
            type: 'raster-dem',
            encoding: 'terrarium',
            tiles: [`tile/${target.item.id}/{z}/{x}/{y}`],
            minzoom: 0,
            maxzoom: 15,
            tileSize: target.item.tileSize,
          };
        } else if (target.item.type === eMapType.map) {
          mainStyle.sources[target.sourceID] = {
            type: 'vector',
            tiles: [`tile/${target.item.id}/{z}/{x}/{y}.pbf`],
            minzoom: 0,
            maxzoom: 14,
            format: 'pbf',
            pixel_scale: '256',
          };
        } else {
          mainStyle.sources[target.sourceID] = {
            type: 'vector',
            tiles: [`tile/${target.item.id}/{z}/{x}/{y}`],
            minzoom: 0,
            maxzoom: 14,
            format: 'pbf',
            pixel_scale: '512',
          };
        }
      });

      this._styledTargets.forEach((target) => {
        const selectedStyle = this._selectedStylesByTarget[target.key] ?? 'bright';
        const cacheKey = this._styleCacheKey(target.item, selectedStyle);
        const styleSpec = this._styleCache[cacheKey];
        if (!styleSpec) return;

        const sourceInStyle = this._sourceIDFromStyle(styleSpec);
        const layerPrefix = this._styleLayerPrefix(target.key);

        for (let cL = 0; cL < styleSpec.layers.length; cL++) {
          const layerItem = styleSpec.layers[cL];
          if (!layerItem) continue;
          const clonedLayer = {
            ...layerItem,
            id: `${layerPrefix}${layerItem.id}`,
          } as maplibregl.LayerSpecification & { source?: string; ref?: string };

          if (typeof clonedLayer.ref === 'string') {
            clonedLayer.ref = `${layerPrefix}${clonedLayer.ref}`;
          }

          if (
            sourceInStyle &&
            typeof clonedLayer.source === 'string' &&
            clonedLayer.source === sourceInStyle
          ) {
            clonedLayer.source = target.sourceID;
          }

          mainStyle.layers.push(clonedLayer);
        }
      });
      // mainStyle.layers.forEach((value, index) => {
      //   if (value['source-layer'] == 'water' && hideWater == true) {
      //     //@ts-expect-error no error mistmatc
      //     mainStyle.layers[index].layout.visibility = 'none';
      //   }
      // });
      //console.log(mainStyle);
      const styleKey = JSON.stringify(mainStyle);
      if (styleKey === this._lastAppliedStyleKey) return;
      this._lastAppliedStyleKey = styleKey;
      Alerts.showLoading('txt.initializing', false, 2000);
      //Set style for map
      // No diff: MapLibre's diff path never finishes when a raster-dem source is involved.
      this._map.setStyle(mainStyle, { diff: false });
      this._restoreDrawingsAfterStyleChange();
      console.log('Update map style', mainStyle);
    }
  }
}

// Export singleton instance
export const layerManipulator = new LayerManipulator();

// Also export the class for type checking
export default LayerManipulator;
