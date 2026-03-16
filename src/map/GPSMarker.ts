
import type { Feature, FeatureCollection, Point } from 'geojson';

const GPS_MARKER_SOURCE_ID = 'gps-marker-source';
const GPS_MARKER_LAYER_ID = 'gps-marker-layer';

import GPS from 'src/API/GPS';
import { GPSEvents } from 'src/enum';

class GPSMarker implements maplibregl.IControl {
  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _styleDataHandler: (() => void) | undefined = undefined;
  private _lastPoint: [number, number] | null = null;
  private _lastDirection = 0;

  /**
   * IControl required method - called when control is added to map
   */
  onAdd(map: maplibregl.Map): HTMLElement {
    //console.log('Initializing GPSMarker with map instance', map);
    this._map = map;
    this._container = document.createElement('div');

    this._styleDataHandler = () => {
      const source = this._ensureMarkerLayer();
      if (source && this._lastPoint) {
        source.setData(this._buildMarkerData(this._lastPoint, this._lastDirection));
      }
    };

    this._map.on('styledata', this._styleDataHandler);
    this._ensureMarkerLayer();

    return this._container;
  }

  onRemove(): void {
    if (this._map && this._styleDataHandler) {
      this._map.off('styledata', this._styleDataHandler);
      this._styleDataHandler = undefined;
    }

    this._removeMarkerLayer();

    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }

    this._map = undefined;
    this._container = undefined;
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

  private _ensureMarkerLayer(): maplibregl.GeoJSONSource | null {
    if (!this._map) return null;

    let source = this._map.getSource(GPS_MARKER_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;

    if (!source) {
      this._map.addSource(GPS_MARKER_SOURCE_ID, {
        type: 'geojson',
        data: this._emptyCollection(),
      });
      source = this._map.getSource(GPS_MARKER_SOURCE_ID) as maplibregl.GeoJSONSource;
    }

    if (!this._map.getLayer(GPS_MARKER_LAYER_ID)) {
      this._map.addLayer({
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
      }, this._getFirstSymbolLayerId());
    }

    return source;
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
}

const gpsMarker = new GPSMarker();
GPS.on(GPSEvents.update, (lat:number, lng:number, dir:number) => {
  gpsMarker.update(lat, lng, dir);
});
GPS.on(GPSEvents.center, (lat:number, lng:number, zoom?:number) => {
  gpsMarker.mapCenter(lat, lng, zoom);
});

// Export singleton instance
export default gpsMarker;
