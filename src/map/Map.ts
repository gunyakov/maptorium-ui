//--------------------------------------------------------------------------
//Import stores and composables
//--------------------------------------------------------------------------
import { useSettingsStore } from 'src/stores/settings';

import { layerManipulator } from 'src/map/LayerManipulator';
import { drawer } from 'src/map/Drawer';
import TileGrid from 'src/map/TileGrid';
import CachedMap from 'src/map/CachedMap';
import mapInspector from 'src/map/MapInspector';
import GPSMarker from 'src/map/GPSMarker';
import RouteControl from 'src/map/RouteControl';
import Searoute from 'src/map/Searoute';
import GPS from 'src/API/GPS';
import { setInfoBarCoords, setInfoBarZoom } from 'src/composables/useInfoBar';
//--------------------------------------------------------------------------
//Map class to handle all nessesary functions
//--------------------------------------------------------------------------
class MaptoriumMap {
  private _map: maplibregl.Map | null = null;
  private _mapMoveCount: number = 0;
  private _controlsAdded: boolean = false;

  constructor() {}
  /**
   * Map initialization
   */
  public init(): maplibregl.Map | null {
    //------------------------------------------------------------------------
    // Initialize the map
    //------------------------------------------------------------------------
    if (!this._map) {
      const config = useSettingsStore();
      //Alerts.info(stylePath);
      this._map = new maplibregl.Map({
        container: 'map', // container id
        // An empty start: LayerManipulator sets the real style once the base map is known.
        style: {
          version: 8,
          glyphs: 'json/fonts/{fontstack}/{range}.pbf',
          sources: {},
          layers: [],
        },
        center: [config.lng, config.lat], // starting position [lng, lat]
        zoom: config.zoom, // starting zoom,
        attributionControl: false,

        transformRequest: (url: string, resourceType: string) => {
          if (resourceType == 'Tile') {
            url = `${window.location.protocol}//${window.location.host}/${url}`;
          } else if (
            resourceType == 'Source' ||
            resourceType == 'Glyphs' ||
            resourceType == 'SpriteJSON' ||
            resourceType == 'SpriteImage'
          ) {
            url =
              `${window.location.protocol}//${window.location.host}/` +
              url.replace('http://localhost/', '');
          } else if (resourceType == 'Style') {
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

      this._map.addControl(layerManipulator, 'top-right');
      //---------------------------------------------------------------------------
      //Add layer manipulator control
      //---------------------------------------------------------------------------
      setInfoBarCoords(config.lat, config.lng);
      setInfoBarZoom(config.zoom);

      const syncProjection = () => {
        this.updateProjection();
      };

      const ensureControlsAdded = () => {
        if (!this._map || this._controlsAdded) return;
        const maybeMap = this._map as maplibregl.Map & { isStyleLoaded?: () => boolean };
        if (typeof maybeMap.isStyleLoaded === 'function' && !maybeMap.isStyleLoaded()) {
          return;
        }

        this._map.addControl(drawer, 'top-right');
        this._map.addControl(TileGrid, 'top-right');
        this._map.addControl(CachedMap, 'top-right');
        this._map.addControl(RouteControl, 'top-right');
        this._map.addControl(GPSMarker, 'top-right');
        this._map.addControl(Searoute, 'top-right');
        this._map.addControl(mapInspector.getControl(), 'top-right');
        drawer.restoreSavedDrawings();
        // The server sends the GPS position only when it moves: ask for the current one.
        void GPS.now();

        this._controlsAdded = true;
      };

      // Register projection sync before adding controls because some controls
      // can trigger setStyle() during onAdd and emit style.load immediately.
      this._map.on('style.load', syncProjection);
      this._map.on('styledata', syncProjection);
      this._map.on('load', syncProjection);
      this._map.on('style.load', ensureControlsAdded);
      this._map.on('load', ensureControlsAdded);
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
          config.lat = coords?.lat as number;
          config.lng = coords?.lng as number;
          config.zoom = this._map?.getZoom() as number;
          setInfoBarZoom(config.zoom);
        }
      });

      const updateZoomInfo = () => {
        if (!this._map) return;
        setInfoBarZoom(this._map.getZoom());
      };

      const updateCoordsInfo = (lat: number, lng: number) => {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        setInfoBarCoords(lat, lng);
      };

      this._map.on('mousemove', (e) => {
        // In globe/projection edge cases lngLat can be missing, so keep a fallback.
        if (e.lngLat) {
          updateCoordsInfo(e.lngLat.lat, e.lngLat.lng);
          return;
        }
        if (!this._map) return;
        const lngLat = this._map.unproject(e.point);
        updateCoordsInfo(lngLat.lat, lngLat.lng);
      });

      // Keep zoom indicator in sync for all interaction types.
      this._map.on('zoom', updateZoomInfo);
      this._map.on('zoomend', updateZoomInfo);
      this._map.on('move', updateZoomInfo);
      const maybeMap = this._map as maplibregl.Map & {
        isStyleLoaded?: () => boolean;
      };
      if (typeof maybeMap.isStyleLoaded === 'function' && maybeMap.isStyleLoaded()) {
        syncProjection();
        ensureControlsAdded();
      }

      // Fallback for environments where map mouse events are not emitted reliably.
      const canvas = this._map.getCanvas();
      canvas.addEventListener('mousemove', (event: MouseEvent) => {
        if (!this._map) return;
        const rect = canvas.getBoundingClientRect();
        const point = [event.clientX - rect.left, event.clientY - rect.top] as [number, number];
        const lngLat = this._map.unproject(point);
        updateCoordsInfo(lngLat.lat, lngLat.lng);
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
      safeRemoveControl(Searoute, 'sea route');
      safeRemoveControl(mapInspector.getControl(), 'map inspector');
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
        this._controlsAdded = false;
      }
    }
    this.init();
  }

  /**
   * The map if MapComponent has made it (after login), without making it.
   * Use this to reach the map; only MapComponent calls init().
   */
  public current(): maplibregl.Map | null {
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
