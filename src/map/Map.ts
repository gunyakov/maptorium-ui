//--------------------------------------------------------------------------
//Import stores and composables
//--------------------------------------------------------------------------
import { type SettingsStore, useSettingsStore } from 'src/stores/settings';

import { layerManipulator } from 'src/map/LayerManipulator';
import { drawer } from 'src/map/Drawer';
import TileGrid from 'src/map/TileGrid';
import CachedMap from 'src/map/CachedMap';
import GPSMarker from 'src/map/GPSMarker';
import RouteControl from 'src/map/RouteControl';
import { setInfoBarCoords, setInfoBarZoom } from 'src/composables/useInfoBar';
//--------------------------------------------------------------------------
//Map class to handle all nessesary functions
//--------------------------------------------------------------------------
class MaptoriumMap {
  private _map: maplibregl.Map | null = null;
  private _mapMoveCount: number = 0;
  private _config: SettingsStore;

  constructor() {
    this._config = useSettingsStore();
  }
  /**
   * Map initialization
   */
  public init(): maplibregl.Map | null {
    //------------------------------------------------------------------------
    // Initialize the map
    //------------------------------------------------------------------------
    if (!this._map) {
      //Alerts.info(stylePath);
      this._map = new maplibregl.Map({
        container: 'map', // container id
        style: 'json/style.json',
        center: [this._config.lng, this._config.lat], // starting position [lng, lat]
        zoom: this._config.zoom, // starting zoom,
        attributionControl: false,

        transformRequest: (url: string, resourceType: string) => {
          if (resourceType == 'Tile') {
            url = `${window.location.protocol}//${window.location.host}/${url}`;
          } else if (
            resourceType == 'Source' ||
            resourceType == 'Glyphs' ||
            resourceType == 'SpriteJSON'
          ) {
            url =
              `${window.location.protocol}//${window.location.host}/` +
              url.replace('http://localhost/', '');
          } else if (resourceType == 'SpriteImage')
            url = `${window.location.protocol}//${window.location.host}/json/sprite/sprite.png`;
          else if (resourceType == 'Style') {
            url = `${window.location.protocol}//${window.location.host}/${url}`;
          } else {
            console.log(resourceType, url);
          }
          return {
            url: url,
            resourceType: resourceType,
            credentials: 'include',
          };
        },
      });

      //---------------------------------------------------------------------------
      //Add layer manipulator control
      //---------------------------------------------------------------------------
      setInfoBarCoords(this._config.lat, this._config.lng);
      setInfoBarZoom(this._config.zoom);

      const syncProjection = () => {
        this.updateProjection();
      };

      // Register projection sync before adding controls because some controls
      // can trigger setStyle() during onAdd and emit style.load immediately.
      this._map.on('style.load', syncProjection);
      this._map.on('styledata', syncProjection);
      this._map.on('load', syncProjection);
      const maybeMap = this._map as maplibregl.Map & {
        isStyleLoaded?: () => boolean;
      };
      if (typeof maybeMap.isStyleLoaded === 'function' && maybeMap.isStyleLoaded()) {
        syncProjection();
      }

      this._map.addControl(layerManipulator, 'top-right');
      this._map.addControl(drawer, 'top-right');
      this._map.addControl(TileGrid, 'top-right');
      this._map.addControl(CachedMap, 'top-right');
      this._map.addControl(RouteControl, 'top-right');
      this._map.addControl(GPSMarker, 'top-right');

      drawer.restoreSavedDrawings();

      this._map.on('error', (e) => {
        console.log(e);
      });

      //------------------------------------------------------------------------
      //Save current map center+zoom, to restore after loading
      //------------------------------------------------------------------------
      this._map.on('moveend', () => {
        this._mapMoveCount++;
        if (this._mapMoveCount > 2) {
          const coords = this._map?.getCenter();
          this._config.lat = coords?.lat as number;
          this._config.lng = coords?.lng as number;
          this._config.zoom = this._map?.getZoom() as number;
          setInfoBarZoom(this._config.zoom);
        }
      });
      this._map.on('mousemove', (e) => {
        setInfoBarCoords(e.lngLat.lat, e.lngLat.lng);
      });

      this._map.on('zoom', () => {
        setInfoBarZoom(this._map?.getZoom() as number);
      });

      //
    }
    return this._map;
  }

  /**
   * Force maplibre instance to reinitialize.
   */
  public forceReload() {
    if (this._map) {
      const currentMap = this._map;
      const container = currentMap.getContainer();
      const safeRemoveControl = (control: maplibregl.IControl, label: string) => {
        try {
          currentMap.removeControl(control);
        } catch (error) {
          console.warn(`Failed to remove ${label} control`, error);
        }
      };
      safeRemoveControl(layerManipulator, 'layer manipulator');
      safeRemoveControl(drawer, 'drawer');
      safeRemoveControl(TileGrid, 'tile grid');
      safeRemoveControl(CachedMap, 'cached map');
      safeRemoveControl(GPSMarker, 'gps marker');
      safeRemoveControl(RouteControl, 'route');
      try {
        currentMap.remove();
      } catch (error) {
        console.warn('Failed to remove map instance cleanly', error);
        if (container) {
          while (container.firstChild) {
            container.removeChild(container.firstChild);
          }
        }
      } finally {
        this._map = null;
        this._mapMoveCount = 0;
      }
    }
    this.init();
  }

  public getInstance(): maplibregl.Map | null {
    return this._map;
  }

  public updateProjection() {
    console.log('Updating map projection');
    if (!this._map) return;
    const settings = useSettingsStore();
    const desiredProjection = settings.globe ? 'globe' : 'mercator';
    const maybeMap = this._map as maplibregl.Map & {
      getProjection?: () => { type?: string };
      setProjection: (projection: { type: 'globe' | 'mercator' }) => void;
    };

    const currentProjection =
      typeof maybeMap.getProjection === 'function' ? maybeMap.getProjection()?.type : undefined;
    if (currentProjection === desiredProjection) {
      return;
    }

    try {
      maybeMap.setProjection({
        type: desiredProjection,
      });
    } catch (error) {
      console.warn('Failed to update map projection', error);
    }
  }
}

//--------------------------------------------------------------------------
//Map instance
//--------------------------------------------------------------------------
let MapInstance: MaptoriumMap | null = null;
//--------------------------------------------------------------------------
//Map instance creation function
//--------------------------------------------------------------------------
export function createMap() {
  if (!MapInstance) {
    MapInstance = new MaptoriumMap();
  }
  return MapInstance;
}
//--------------------------------------------------------------------------
//Map instance exporting function
//--------------------------------------------------------------------------
export function getMap(): MaptoriumMap {
  if (!MapInstance) {
    throw new Error('Map not initialized! Call createMap() in boot file after app.use(pinia)');
  }
  return MapInstance;
}
