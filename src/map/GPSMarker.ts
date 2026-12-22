import type { Feature, FeatureCollection, GeoJsonProperties, Point } from 'geojson';

const GPS_MARKER_SOURCE_ID = 'gps-marker-source';
const GPS_MARKER_LAYER_ID = 'gps-marker-layer';
const FOLLOW_UNLOCK_DEBOUNCE_MS = 150;

import GPS from 'src/API/GPS';
import { GPSEvents } from 'src/enum';
import { usePOIStore } from 'src/stores/poi';
import { usePrompt } from 'src/composables/usePrompt';

class GPSMarker implements maplibregl.IControl {
  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _styleDataBoundHandler: (() => void) | undefined = undefined;
  private _moveStartBoundHandler: (() => void) | undefined = undefined;
  private _moveEndBoundHandler: (() => void) | undefined = undefined;
  private _lastPoint: [number, number] | null = null;
  private _lastDirection = 0;
  private _lastFollowPoint: [number, number] | null = null;
  private _followOffsetLng = 0;
  private _followOffsetLat = 0;
  private _isMapMoveInterlocked = false;
  private _followUnlockTimer: number | undefined = undefined;

  /**
   * IControl required method - called when control is added to map
   */
  onAdd(map: maplibregl.Map): HTMLElement {
    //console.log('Initializing GPSMarker with map instance', map);
    this._map = map;
    this._container = document.createElement('div');

    this._styleDataBoundHandler = this._styleDataHandler.bind(this);
    this._moveStartBoundHandler = this._moveStartHandler.bind(this);
    this._moveEndBoundHandler = this._moveEndHandler.bind(this);

    this._map.on('styledata', this._styleDataBoundHandler);
    this._map.on('movestart', this._moveStartBoundHandler);
    this._map.on('moveend', this._moveEndBoundHandler);
    if (this._isStyleReady()) {
      this._ensureMarkerLayer();
    }

    return this._container;
  }

  onRemove(): void {
    if (this._map && this._styleDataBoundHandler) {
      this._map.off('styledata', this._styleDataBoundHandler);
      this._styleDataBoundHandler = undefined;
    }

    if (this._map && this._moveStartBoundHandler) {
      this._map.off('movestart', this._moveStartBoundHandler);
      this._moveStartBoundHandler = undefined;
    }

    if (this._map && this._moveEndBoundHandler) {
      this._map.off('moveend', this._moveEndBoundHandler);
      this._moveEndBoundHandler = undefined;
    }

    this._removeMarkerLayer();

    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }

    this._map = undefined;
    this._container = undefined;
    this._isMapMoveInterlocked = false;

    if (this._followUnlockTimer !== undefined) {
      window.clearTimeout(this._followUnlockTimer);
      this._followUnlockTimer = undefined;
    }
  }

  /**
   * Add GPS marker to map
   * @param lat - Latitude
   * @param lng - Longitude
   * @param dir - Direction to rotate marker
   */
  public update(lat: number, lng: number, dir?: number) {
    if (!this._map) return;

    const source = this._ensureMarkerLayer();
    if (!source) return;

    this._lastPoint = [lng, lat];
    this._lastDirection = dir ?? 0;

    source.setData(this._buildMarkerData(this._lastPoint, this._lastDirection));
  }

  /**
   * Move map center to coords
   * @param lat - Latitude
   * @param lng - Longitude
   */
  public mapCenter(lat: number, lng: number, zoom?: number) {
    if (!this._map) return;
    this._map.setCenter([lng, lat]);
    if (zoom) this._map.setZoom(zoom);
  }

  public mapFollow(lat: number, lng: number) {
    if (!this._map) return;

    if (this._lastFollowPoint === null) {
      const center = this._map.getCenter();
      this._followOffsetLng = center.lng - lng;
      this._followOffsetLat = center.lat - lat;
    }

    this._lastFollowPoint = [lng, lat];
    if (this._isMapMoveInterlocked) return;

    this._map.setCenter([lng + this._followOffsetLng, lat + this._followOffsetLat]);
  }

  public async addMarkerOnPosition() {
    const { lat, lng } = GPS.lastCoords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;

    const prompt = usePrompt();
    const pointName = (await prompt(
      'dialog.gps.poi_new_name.title',
      'dialog.gps.poi_new_name.descr',
    )) as false | string;
    if (typeof pointName !== 'string') return;

    const normalizedName = pointName.trim();
    if (!normalizedName) return;

    const poiStore = usePOIStore();
    const feature: Feature<Point, GeoJsonProperties> = {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [lng, lat],
      },
      properties: {
        name: normalizedName,
        folderID: null,
      },
    };

    poiStore.addDrawing(feature);
  }

  private _moveStartHandler() {
    if (this._followUnlockTimer !== undefined) {
      window.clearTimeout(this._followUnlockTimer);
      this._followUnlockTimer = undefined;
    }
    this._isMapMoveInterlocked = true;
  }

  private _ensureMarkerLayer(): maplibregl.GeoJSONSource | null {
    if (!this._map) return null;
    if (!this._isStyleReady()) return null;

    let source = this._map.getSource(GPS_MARKER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;

    if (!source) {
      this._map.addSource(GPS_MARKER_SOURCE_ID, {
        type: 'geojson',
        data: this._emptyCollection(),
      });
      source = this._map.getSource(GPS_MARKER_SOURCE_ID) as maplibregl.GeoJSONSource;
    }

    if (!this._map.getLayer(GPS_MARKER_LAYER_ID)) {
      this._map.addLayer(
        {
          id: GPS_MARKER_LAYER_ID,
          type: 'circle',
          source: GPS_MARKER_SOURCE_ID,
          paint: {
            'circle-radius': 7,
            'circle-color': '#007cbf',
            'circle-stroke-width': 3,
            'circle-stroke-color': '#FFFFFF',
            'circle-opacity': 1,
          },
        },
        this._getFirstSymbolLayerId(),
      );
    }

    return source;
  }

  private _isStyleReady(): boolean {
    if (!this._map) return false;
    const maybeMap = this._map as maplibregl.Map & { isStyleLoaded?: () => boolean };
    if (typeof maybeMap.isStyleLoaded !== 'function') {
      return true;
    }
    return maybeMap.isStyleLoaded();
  }

  private _getFirstSymbolLayerId(): string | undefined {
    if (!this._map) return undefined;
    const layers = this._map.getStyle()?.layers;
    if (!layers) return undefined;
    return layers.find((layer) => layer.type === 'symbol')?.id;
  }

  private _removeMarkerLayer() {
    if (!this._map) return;
    if (this._map.getLayer(GPS_MARKER_LAYER_ID)) {
      this._map.removeLayer(GPS_MARKER_LAYER_ID);
    }
    if (this._map.getSource(GPS_MARKER_SOURCE_ID)) {
      this._map.removeSource(GPS_MARKER_SOURCE_ID);
    }
  }

  private _buildMarkerData(
    coordinates: [number, number],
    direction: number,
  ): FeatureCollection<Point> {
    const feature: Feature<Point> = {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates,
      },
      properties: {
        dir: direction,
      },
    };

    return {
      type: 'FeatureCollection',
      features: [feature],
    };
  }

  private _emptyCollection(): FeatureCollection<Point> {
    return {
      type: 'FeatureCollection',
      features: [],
    };
  }

  private _moveEndHandler() {
    if (!this._map || !this._lastFollowPoint) return;
    const center = this._map.getCenter();
    this._followOffsetLng = center.lng - this._lastFollowPoint[0];
    this._followOffsetLat = center.lat - this._lastFollowPoint[1];

    if (this._followUnlockTimer !== undefined) {
      window.clearTimeout(this._followUnlockTimer);
    }
    this._followUnlockTimer = window.setTimeout(() => {
      this._isMapMoveInterlocked = false;
      this._followUnlockTimer = undefined;
    }, FOLLOW_UNLOCK_DEBOUNCE_MS);
  }

  private _styleDataHandler() {
    const source = this._ensureMarkerLayer();
    if (source && this._lastPoint) {
      source.setData(this._buildMarkerData(this._lastPoint, this._lastDirection));
    }
  }
}

const gpsMarker = new GPSMarker();

GPS.on(GPSEvents.update, (lat: number, lng: number, dir: number) => {
  gpsMarker.update(lat, lng, dir);
});
GPS.on(GPSEvents.center, (lat: number, lng: number, zoom?: number) => {
  gpsMarker.mapCenter(lat, lng, zoom);
});

GPS.on(GPSEvents.follow, (lat: number, lng: number) => {
  gpsMarker.mapFollow(lat, lng);
});

// Export singleton instance
export default gpsMarker;
