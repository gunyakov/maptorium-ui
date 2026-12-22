import type { FeatureCollection, LineString } from 'geojson';

import { useRouteHistoryStore } from 'src/stores/routeHistory';
import { usePOIStore } from 'src/stores/poi';
import { useSettingsStore } from 'src/stores/settings';
import { useRouteHoverMeasure } from 'src/composables/useRouteHoverMeasure';
import Routes from 'src/API/Routes';
import socket from 'src/API/Socket';
import { DistanceUnits } from 'src/enum';
import { ref } from 'vue';
import type { GPSCoords } from 'src/interface';

const ROUTE_HISTORY_SOURCE_ID = 'gps-route-history-source';
const ROUTE_HISTORY_LAYER_MAIN_ID = 'gps-route-history-line-main';
const ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID = 'gps-route-history-line-hover-outline';
const ROUTE_HISTORY_LAYER_HOVER_MAIN_ID = 'gps-route-history-line-hover-main';
const ACTIVE_ROUTE_SOURCE_ID = 'gps-route-active-source';
const ACTIVE_ROUTE_LAYER_OUTLINE_ID = 'gps-route-active-line-outline';
const ACTIVE_ROUTE_LAYER_MAIN_ID = 'gps-route-active-line-main';
const GPS_MARKER_LAYER_ID = 'gps-marker-layer';
const NO_HOVER_ROUTE_ID = -1;
const SHOW_ROUTE_STORAGE_KEY = 'maptorium.showRoute';
const LEGACY_SHOW_ROUTE_STORAGE_KEY = 'showRoute';
const CURRENT_ROUTE_ID = 0;

class RouteControl implements maplibregl.IControl {
  public readonly onMap = ref(false);
  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _routeHistory: ReturnType<typeof useRouteHistoryStore> | undefined = undefined;
  private _poiStore: ReturnType<typeof usePOIStore> | undefined = undefined;
  private _settings: ReturnType<typeof useSettingsStore> | undefined = undefined;
  private _routeHoverMeasure: ReturnType<typeof useRouteHoverMeasure> | undefined = undefined;
  private _hoveredRouteID: number | null = null;
  private _activeRoutePoints: Array<GPSCoords> = [];
  private _styleDataHandler: (() => void) | undefined = undefined;
  private _unsubscribeRouteHistory: (() => void) | undefined = undefined;
  private _mouseMoveHandler: ((event: maplibregl.MapMouseEvent) => void) | undefined = undefined;
  private _mouseOutHandler: (() => void) | undefined = undefined;
  private _syncScheduled = false;

  constructor() {}

  onAdd(map: maplibregl.Map): HTMLElement {
    this._map = map;
    this._container = document.createElement('div');
    this._routeHistory = useRouteHistoryStore();
    this._poiStore = usePOIStore();
    this._settings = useSettingsStore();
    this._routeHoverMeasure = useRouteHoverMeasure();

    const syncRouteLayers = () => {
      try {
        this._ensureActiveRouteLayer();
        this._refreshActiveRouteData();
        this._ensureRouteHistoryLayers();
        this._refreshRouteHistoryData();
      } catch (error) {
        console.warn('Failed to sync GPS route layers', error);
      }
    };

    const scheduleSyncRouteLayers = () => {
      if (this._syncScheduled) return;
      this._syncScheduled = true;
      requestAnimationFrame(() => {
        this._syncScheduled = false;
        syncRouteLayers();
      });
    };

    this._styleDataHandler = scheduleSyncRouteLayers;
    this._map.on('styledata', this._styleDataHandler);

    if (this._routeHistory) {
      this._unsubscribeRouteHistory = this._routeHistory.$subscribe(() => {
        scheduleSyncRouteLayers();
      });
    }

    this._mouseMoveHandler = (event: maplibregl.MapMouseEvent) => {
      if (!this._map) return;
      const features = this._map.queryRenderedFeatures(event.point, {
        layers: [ROUTE_HISTORY_LAYER_MAIN_ID],
      });
      const routeIDValue = features[0]?.properties?.routeID;
      const routeID = typeof routeIDValue === 'number' ? routeIDValue : Number(routeIDValue);
      if (Number.isFinite(routeID)) {
        this._setHoveredRoute(routeID);
      } else {
        this._setHoveredRoute(null);
      }
    };

    this._mouseOutHandler = () => {
      this._setHoveredRoute(null);
    };

    this._map.on('mousemove', this._mouseMoveHandler);
    this._map.on('mouseout', this._mouseOutHandler);
    scheduleSyncRouteLayers();

    this.syncOnMapFromStorage();
    if (this.onMap.value) {
      this.show().catch((error) => {
        console.warn('Failed to load active GPS route on map init', error);
      });
    }

    return this._container;
  }

  onRemove(): void {
    if (this._map && this._styleDataHandler) {
      this._map.off('styledata', this._styleDataHandler);
      this._styleDataHandler = undefined;
    }
    if (this._map && this._mouseMoveHandler) {
      this._map.off('mousemove', this._mouseMoveHandler);
      this._mouseMoveHandler = undefined;
    }
    if (this._map && this._mouseOutHandler) {
      this._map.off('mouseout', this._mouseOutHandler);
      this._mouseOutHandler = undefined;
    }
    if (this._unsubscribeRouteHistory) {
      this._unsubscribeRouteHistory();
      this._unsubscribeRouteHistory = undefined;
    }

    this._removeRouteLayers();
    this._setHoveredRoute(null);
    this._routeHoverMeasure?.clear();

    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }

    this._container = undefined;
    this._map = undefined;
    this._routeHistory = undefined;
    this._poiStore = undefined;
    this._settings = undefined;
    this._routeHoverMeasure = undefined;
    this._syncScheduled = false;
  }

  private _parseStoredBoolean(value: string | null): boolean | null {
    if (value == null) return null;
    const normalized = value.trim().toLowerCase();
    if (
      normalized === '1' ||
      normalized === 'true' ||
      normalized === 'yes' ||
      normalized === 'on'
    ) {
      return true;
    }
    if (
      normalized === '0' ||
      normalized === 'false' ||
      normalized === 'no' ||
      normalized === 'off'
    ) {
      return false;
    }
    return null;
  }

  private _getStoredShowRoute(): boolean {
    if (typeof window === 'undefined') return false;
    const primary = this._parseStoredBoolean(window.localStorage.getItem(SHOW_ROUTE_STORAGE_KEY));
    if (primary !== null) return primary;
    const legacy = this._parseStoredBoolean(
      window.localStorage.getItem(LEGACY_SHOW_ROUTE_STORAGE_KEY),
    );
    return legacy ?? false;
  }

  private _setStoredShowRoute(value: boolean) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SHOW_ROUTE_STORAGE_KEY, value ? '1' : '0');
    window.localStorage.setItem(LEGACY_SHOW_ROUTE_STORAGE_KEY, value ? 'true' : 'false');
  }

  public syncOnMapFromStorage(): boolean {
    this.onMap.value = this._getStoredShowRoute();
    return this.onMap.value;
  }

  public async show() {
    this.onMap.value = true;
    this._setStoredShowRoute(true);

    const points = await Routes.Points(CURRENT_ROUTE_ID);
    if (!points || points.length < 2) {
      this._activeRoutePoints = [];
      this._refreshActiveRouteData();
      return;
    }

    this._activeRoutePoints = points;
    this._refreshActiveRouteData();
    this._fitToRoute(points);
  }

  public addActiveRoutePoint(lat: number, lng: number) {
    if (!this.onMap.value) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    this._activeRoutePoints.push({ lat, lng });
    this._refreshActiveRouteData();
  }

  public hide() {
    this.onMap.value = false;
    this._setStoredShowRoute(false);
    this._activeRoutePoints = [];
    this._removeActiveRouteLayer();
  }

  public toggle() {
    if (this.onMap.value) {
      this.hide();
      return;
    }
    this.show().catch((error) => {
      console.warn('Failed to show active GPS route', error);
    });
  }

  public async toggleHistoryRoute(routeID: number) {
    if (!this._routeHistory) return;

    if (this._routeHistory.isVisible(routeID)) {
      this._routeHistory.removeRoute(routeID);
      return;
    }

    const points = await Routes.Points(routeID);
    if (points && points.length > 1) {
      this._routeHistory.setRoute(routeID, points);
    }
  }

  private _getDistanceUnitLabel(): string {
    const unitKey = this._settings?.units ?? 'nmile';
    if (unitKey === 'kilometer') return 'km';
    if (unitKey === 'mile') return 'mi';
    if (unitKey === 'meter') return 'm';
    if (unitKey === 'foot') return 'ft';
    if (unitKey === 'yard') return 'yd';
    return 'nmi';
  }

  private _formatDistanceMeters(distanceMeters: number): string {
    const unitKey = this._settings?.units ?? 'nmile';
    const distanceUnitFactor = DistanceUnits[unitKey] ?? DistanceUnits.nmile;
    const value = distanceMeters / distanceUnitFactor;
    const digits = value >= 100 ? 1 : 2;
    return `${value.toFixed(digits)} ${this._getDistanceUnitLabel()}`;
  }

  private _getRouteName(routeID: number): string {
    const route = Routes.routes.value.find((item) => item.ID === routeID);
    return route?.name ?? `Route ${routeID}`;
  }

  private _setRouteHoverFilters(routeID: number | null) {
    if (!this._map) return;
    const activeRouteID = routeID ?? NO_HOVER_ROUTE_ID;
    if (this._map.getLayer(ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID)) {
      this._map.setFilter(ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID, ['==', 'routeID', activeRouteID]);
    }
    if (this._map.getLayer(ROUTE_HISTORY_LAYER_HOVER_MAIN_ID)) {
      this._map.setFilter(ROUTE_HISTORY_LAYER_HOVER_MAIN_ID, ['==', 'routeID', activeRouteID]);
    }
  }

  private _setHoveredRoute(routeID: number | null) {
    if (!this._map) return;
    if (this._hoveredRouteID === routeID) return;

    this._hoveredRouteID = routeID;
    this._setRouteHoverFilters(routeID);

    if (routeID == null) {
      this._routeHoverMeasure?.clear();
      this._map.getCanvas().style.cursor = '';
      return;
    }

    const routeData = this._routeHistory?.byID(routeID);
    if (!routeData) {
      this._routeHoverMeasure?.clear();
      this._map.getCanvas().style.cursor = '';
      return;
    }

    this._routeHoverMeasure?.set({
      name: this._getRouteName(routeID),
      total: this._formatDistanceMeters(routeData.lengthMeters),
    });
    this._map.getCanvas().style.cursor = 'pointer';
  }

  private _ensureRouteHistoryLayers() {
    if (!this._map || !this._routeHistory) return;
    const beforeId = this._getRouteBeforeLayerId();

    if (!this._map.getSource(ROUTE_HISTORY_SOURCE_ID)) {
      this._map.addSource(ROUTE_HISTORY_SOURCE_ID, {
        type: 'geojson',
        data: this._routeHistory.featureCollection,
      });
    }

    if (!this._map.getLayer(ROUTE_HISTORY_LAYER_MAIN_ID)) {
      this._map.addLayer(
        {
          id: ROUTE_HISTORY_LAYER_MAIN_ID,
          type: 'line',
          source: ROUTE_HISTORY_SOURCE_ID,
          paint: {
            'line-color': [
              'case',
              ['==', ['get', 'routeID'], 0],
              '#ff3b30',
              this._poiStore?.style.polygonColor || '#3bb2d0',
            ],
            'line-width': ['case', ['==', ['get', 'routeID'], 0], 4, 2],
            'line-opacity': 1,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        },
        beforeId,
      );
    }

    if (!this._map.getLayer(ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID)) {
      this._map.addLayer(
        {
          id: ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID,
          type: 'line',
          source: ROUTE_HISTORY_SOURCE_ID,
          filter: ['==', 'routeID', NO_HOVER_ROUTE_ID],
          paint: {
            'line-color': '#ffffff',
            'line-width': 6,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        },
        beforeId,
      );
    }

    if (!this._map.getLayer(ROUTE_HISTORY_LAYER_HOVER_MAIN_ID)) {
      this._map.addLayer(
        {
          id: ROUTE_HISTORY_LAYER_HOVER_MAIN_ID,
          type: 'line',
          source: ROUTE_HISTORY_SOURCE_ID,
          filter: ['==', 'routeID', NO_HOVER_ROUTE_ID],
          paint: {
            'line-color': this._poiStore?.style.polygonColor || '#3bb2d0',
            'line-width': 4,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        },
        beforeId,
      );
    }

    this._setRouteHoverFilters(this._hoveredRouteID);
  }

  private _ensureActiveRouteLayer() {
    if (!this._map) return;
    const beforeId = this._getRouteBeforeLayerId();

    if (!this._map.getSource(ACTIVE_ROUTE_SOURCE_ID)) {
      this._map.addSource(ACTIVE_ROUTE_SOURCE_ID, {
        type: 'geojson',
        data: this._buildActiveRouteFeatureCollection(),
      });
    }

    if (!this._map.getLayer(ACTIVE_ROUTE_LAYER_OUTLINE_ID)) {
      this._map.addLayer(
        {
          id: ACTIVE_ROUTE_LAYER_OUTLINE_ID,
          type: 'line',
          source: ACTIVE_ROUTE_SOURCE_ID,
          paint: {
            'line-color': '#ffffff',
            'line-width': 8,
            'line-opacity': 0.95,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        },
        beforeId,
      );
    }

    if (!this._map.getLayer(ACTIVE_ROUTE_LAYER_MAIN_ID)) {
      this._map.addLayer(
        {
          id: ACTIVE_ROUTE_LAYER_MAIN_ID,
          type: 'line',
          source: ACTIVE_ROUTE_SOURCE_ID,
          paint: {
            'line-color': '#ff3b30',
            'line-width': 4,
            'line-opacity': 1,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        },
        beforeId,
      );
    }
  }

  private _getFirstSymbolLayerId(): string | undefined {
    if (!this._map) return undefined;
    const layers = this._map.getStyle()?.layers;
    if (!layers) return undefined;
    return layers.find((layer) => layer.type === 'symbol')?.id;
  }

  private _getRouteBeforeLayerId(): string | undefined {
    if (!this._map) return undefined;
    if (this._map.getLayer(GPS_MARKER_LAYER_ID)) {
      return GPS_MARKER_LAYER_ID;
    }
    return this._getFirstSymbolLayerId();
  }

  private _refreshRouteHistoryData() {
    if (!this._map || !this._routeHistory) return;
    const source = this._map.getSource(ROUTE_HISTORY_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;
    source.setData(this._routeHistory.featureCollection);
  }

  private _refreshActiveRouteData() {
    if (!this._map) return;
    this._ensureActiveRouteLayer();
    const source = this._map.getSource(ACTIVE_ROUTE_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;
    source.setData(this._buildActiveRouteFeatureCollection());
  }

  private _removeActiveRouteLayer() {
    if (!this._map) return;
    if (this._map.getLayer(ACTIVE_ROUTE_LAYER_MAIN_ID)) {
      this._map.removeLayer(ACTIVE_ROUTE_LAYER_MAIN_ID);
    }
    if (this._map.getLayer(ACTIVE_ROUTE_LAYER_OUTLINE_ID)) {
      this._map.removeLayer(ACTIVE_ROUTE_LAYER_OUTLINE_ID);
    }
    if (this._map.getSource(ACTIVE_ROUTE_SOURCE_ID)) {
      this._map.removeSource(ACTIVE_ROUTE_SOURCE_ID);
    }
  }

  private _buildActiveRouteFeatureCollection(): FeatureCollection<LineString> {
    if (this._activeRoutePoints.length < 2) {
      return {
        type: 'FeatureCollection',
        features: [],
      };
    }

    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            routeID: 0,
          },
          geometry: {
            type: 'LineString',
            coordinates: this._activeRoutePoints.map((point) => [point.lng, point.lat]),
          },
        },
      ],
    };
  }

  private _removeRouteLayers() {
    if (!this._map) return;

    const removeLayer = (id: string) => {
      if (this._map && this._map.getLayer(id)) {
        this._map.removeLayer(id);
      }
    };
    const removeSource = (id: string) => {
      if (this._map && this._map.getSource(id)) {
        this._map.removeSource(id);
      }
    };

    removeLayer(ROUTE_HISTORY_LAYER_HOVER_MAIN_ID);
    removeLayer(ROUTE_HISTORY_LAYER_HOVER_OUTLINE_ID);
    removeLayer(ROUTE_HISTORY_LAYER_MAIN_ID);
    removeLayer(ACTIVE_ROUTE_LAYER_MAIN_ID);
    removeLayer(ACTIVE_ROUTE_LAYER_OUTLINE_ID);
    removeSource(ROUTE_HISTORY_SOURCE_ID);
    removeSource(ACTIVE_ROUTE_SOURCE_ID);
  }

  private _fitToRoute(points: Array<GPSCoords>) {
    if (!this._map || points.length < 2) return;

    const bounds = new maplibregl.LngLatBounds(
      [points[0]?.lng ?? 0, points[0]?.lat ?? 0],
      [points[0]?.lng ?? 0, points[0]?.lat ?? 0],
    );

    for (const point of points) {
      bounds.extend(new maplibregl.LngLat(point.lng, point.lat));
    }

    this._map.fitBounds(bounds, {
      padding: 60,
      maxZoom: 17,
      duration: 300,
    });
  }
}

const routeControl = new RouteControl();

socket.on('gps.routepoint', (data: { lat: number; lng: number }) => {
  routeControl.addActiveRoutePoint(data.lat, data.lng);
});

export default routeControl;
