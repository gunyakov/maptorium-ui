import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
  LineString,
  Point,
} from 'geojson';
import { ref } from 'vue';
import RouteFinder from 'geojson-path-finder';
import { coordEach, featureEach } from '@turf/meta';
import { lineString, point } from '@turf/helpers';
import turfLength from '@turf/length';
import rhumbDistance from '@turf/rhumb-distance';
import pointToLineDistance from '@turf/point-to-line-distance';
import Alerts from 'src/alerts';
import { useSettingsStore } from 'src/stores/settings';
import { DistanceUnits } from 'src/enum';
import { useSeaRouteHover } from 'src/composables/useSeaRouteHover';

import marnetRaw from 'src/data/marnet_searoute.geojson?raw';
import portsRaw from 'src/data/ports.geojson?raw';

type LngLatCoords = [number, number];
type SeaRouteUnits = 'nm' | 'kilometers' | 'miles';
type SeaRouteVia =
  | 'none'
  | 'cape_town'
  | 'panama_canal'
  | 'suez_canal'
  | 'magellan_channel'
  | 'malaka_strait';
type SeaRouteChannelMode = 'force_use' | 'force_except';
type SeaRouteBlockedChannel = Extract<
  SeaRouteVia,
  'panama_canal' | 'suez_canal' | 'magellan_channel' | 'malaka_strait'
>;

interface SeaRouteConstraint {
  via: SeaRouteVia;
  mode: SeaRouteChannelMode;
}

interface PortProperties {
  cty?: string;
  name?: string;
  port?: string;
}

interface SeaRouteResult {
  path: Array<[number, number, ...number[]]>;
}

interface SeaPortOption {
  label: string;
  value: string;
  coordinates: LngLatCoords;
  country: string;
  name: string;
  code: string;
}

interface RouteEndpointsProperties extends PortProperties {
  role: 'dep' | 'arr';
}

interface SeaRouteMeta {
  from: SeaPortOption;
  to: SeaPortOption;
  lengthMeters: number;
}

const SEA_ROUTE_SOURCE_ID = 'sea-route-source';
const SEA_ROUTE_LAYER_OUTLINE_ID = 'sea-route-line-outline';
const SEA_ROUTE_LAYER_MAIN_ID = 'sea-route-line-main';
const SEA_ROUTE_ENDPOINTS_SOURCE_ID = 'sea-route-endpoints-source';
const SEA_ROUTE_ENDPOINTS_LAYER_ID = 'sea-route-endpoints-layer';
const SEA_PORTS_SOURCE_ID = 'sea-ports-source';
const SEA_PORTS_LAYER_ID = 'sea-ports-layer';
const SEA_RAW_MESH_SOURCE_ID = 'sea-raw-mesh-source';
const SEA_RAW_MESH_LAYER_ID = 'sea-raw-mesh-layer';

const VIA_POINTS: Record<Exclude<SeaRouteVia, 'none'>, LngLatCoords> = {
  cape_town: [18.4241, -33.9249],
  panama_canal: [-79.58, 9.08],
  suez_canal: [32.55, 30.2],
  magellan_channel: [-71.2, -52.75],
  malaka_strait: [100.9, 3.1],
};

const CHANNEL_PENALTY_MILES = 10000;
const CHANNEL_PROXIMITY_DEGREES = 1.5;

class SearouteControl implements maplibregl.IControl {
  public readonly portsOnMap = ref(false);
  public readonly rawMeshOnMap = ref(false);
  public readonly routeOnMap = ref(false);

  private _map: maplibregl.Map | undefined = undefined;
  private _container: HTMLDivElement | undefined = undefined;
  private _styleDataHandler: (() => void) | undefined = undefined;
  private _portsHoverHandler: ((event: maplibregl.MapMouseEvent) => void) | undefined = undefined;
  private _portsMouseMoveHandler: ((event: maplibregl.MapMouseEvent) => void) | undefined =
    undefined;
  private _portsEventsBound = false;
  private _portsPopup: maplibregl.Popup | undefined = undefined;
  private _routeHoverHandler: ((event: maplibregl.MapMouseEvent) => void) | undefined = undefined;
  private _routeHoverEventsBound = false;
  private _routeRenderRetryScheduled = false;
  private _routeMeta: SeaRouteMeta | null = null;
  private _hover = useSeaRouteHover();
  private _routeEndpointsFeatureCollection: FeatureCollection<
    Point,
    RouteEndpointsProperties
  > | null = null;

  private readonly _marnet: FeatureCollection<LineString> = this._normalizeMarnet(
    JSON.parse(marnetRaw) as FeatureCollection<Geometry>,
  );
  private readonly _portsData: FeatureCollection<Point, PortProperties> = this._normalizePorts(
    JSON.parse(portsRaw) as { type?: string; features?: Array<Feature<Point, PortProperties>> },
  );
  private readonly _routeFinder = new RouteFinder(this._marnet);
  private _routeFeature: Feature<LineString, GeoJsonProperties> | null = null;

  onAdd(map: maplibregl.Map): HTMLElement {
    this._map = map;
    this._container = document.createElement('div');

    const syncLayers = () => {
      if (this.portsOnMap.value) {
        this._ensurePortsLayer();
      } else {
        this._removePortsLayer();
      }

      if (this.rawMeshOnMap.value) {
        this._ensureRawMeshLayer();
      } else {
        this._removeRawMeshLayer();
      }

      if (this.routeOnMap.value && this._routeFeature) {
        this._ensureRouteLayer();
        this._setRouteData(this._routeFeature);
        this._ensureRouteEndpointsLayer();
        this._setRouteEndpointsData();
      } else {
        this._removeRouteLayer();
        this._removeRouteEndpointsLayer();
      }
    };

    this._styleDataHandler = syncLayers;
    this._map.on('styledata', this._styleDataHandler);
    syncLayers();

    return this._container;
  }

  onRemove(): void {
    if (this._map && this._styleDataHandler) {
      this._map.off('styledata', this._styleDataHandler);
      this._styleDataHandler = undefined;
    }

    this._removePortsLayer();
    this._removeRawMeshLayer();
    this._removeRouteLayer();
    this._removeRouteEndpointsLayer();
    this._unbindRouteHoverEvents();
    this._hover.clear();

    if (this._portsPopup) {
      this._portsPopup.remove();
      this._portsPopup = undefined;
    }

    if (this._container && this._container.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }

    this._container = undefined;
    this._map = undefined;
  }

  public getPorts(): Array<SeaPortOption> {
    return this._portsData.features
      .filter((feature): feature is Feature<Point, PortProperties> => {
        return (
          feature.geometry?.type === 'Point' &&
          Array.isArray(feature.geometry.coordinates) &&
          typeof feature.geometry.coordinates[0] === 'number' &&
          typeof feature.geometry.coordinates[1] === 'number' &&
          Boolean(feature.properties?.port) &&
          Boolean(feature.properties?.name)
        );
      })
      .map((feature) => {
        const lng = feature.geometry.coordinates[0];
        const lat = feature.geometry.coordinates[1];
        if (typeof lng !== 'number' || typeof lat !== 'number') {
          return null;
        }
        const country = feature.properties.cty || '';
        const name = feature.properties.name || feature.properties.port || 'Unknown';
        const code = feature.properties.port || name;
        return {
          label: `${name} (${code})${country ? `, ${country}` : ''}`,
          value: code,
          coordinates: [lng, lat],
          country,
          name,
          code,
        };
      })
      .filter((item): item is SeaPortOption => item !== null);
  }

  public togglePorts() {
    this.portsOnMap.value = !this.portsOnMap.value;
    if (this.portsOnMap.value) {
      this._ensurePortsLayer();
      return;
    }
    this._removePortsLayer();
  }

  public setPortsVisible(value: boolean) {
    this.portsOnMap.value = value;
    if (value) {
      this._ensurePortsLayer();
      return;
    }
    this._removePortsLayer();
  }

  public toggleRawMesh() {
    this.rawMeshOnMap.value = !this.rawMeshOnMap.value;
    if (this.rawMeshOnMap.value) {
      this._ensureRawMeshLayer();
      return;
    }
    this._removeRawMeshLayer();
  }

  public setRawMeshVisible(value: boolean) {
    this.rawMeshOnMap.value = value;
    if (value) {
      this._ensureRawMeshLayer();
      return;
    }
    this._removeRawMeshLayer();
  }

  public clear() {
    this.routeOnMap.value = false;
    this._routeFeature = null;
    this._routeMeta = null;
    this._routeEndpointsFeatureCollection = null;
    this._hover.clear();
    this._removeRouteLayer();
    this._removeRouteEndpointsLayer();
  }

  public centerOnPoint(coords: LngLatCoords) {
    if (!this._map) return;
    this._map.flyTo({
      center: coords,
      zoom: Math.max(this._map.getZoom(), 6),
      duration: 300,
    });
  }

  public find(
    origin: LngLatCoords,
    destination: LngLatCoords,
    units: SeaRouteUnits = 'nm',
    constraints: Array<SeaRouteConstraint> = [],
    ports?: { from: SeaPortOption; to: SeaPortOption },
  ): Feature<LineString, GeoJsonProperties> | null {
    const originPoint = point(origin);
    const destinationPoint = point(destination);
    const normalizedConstraints = this._normalizeConstraints(constraints);
    const useChannels = normalizedConstraints
      .filter((item) => item.mode === 'force_use')
      .map((item) => item.via)
      .filter((via): via is Exclude<SeaRouteVia, 'none'> => via !== 'none');
    const exceptChannels = normalizedConstraints
      .filter((item) => item.mode === 'force_except' && this._isBlockedChannel(item.via))
      .map((item) => item.via) as Array<SeaRouteBlockedChannel>;

    let route: Feature<LineString, GeoJsonProperties> | null = null;

    if (useChannels.length >= 2) {
      const use1 = point(VIA_POINTS[useChannels[0] as Exclude<SeaRouteVia, 'none'>]);
      const use2 = point(VIA_POINTS[useChannels[1] as Exclude<SeaRouteVia, 'none'>]);
      const first = this._findSegment(originPoint, use1, units, exceptChannels);
      const second = this._findSegment(use1, use2, units, exceptChannels);
      const third = this._findSegment(use2, destinationPoint, units, exceptChannels);
      if (first && second && third) {
        const mergedCoords = this._mergeMultipleLineCoordinates([
          first.geometry.coordinates as Array<LngLatCoords>,
          second.geometry.coordinates as Array<LngLatCoords>,
          third.geometry.coordinates as Array<LngLatCoords>,
        ]);
        route = this._buildRouteLine(mergedCoords, units);
      }
    } else if (useChannels.length === 1) {
      const use = point(VIA_POINTS[useChannels[0] as Exclude<SeaRouteVia, 'none'>]);
      const first = this._findSegment(originPoint, use, units, exceptChannels);
      const second = this._findSegment(use, destinationPoint, units, exceptChannels);
      if (first && second) {
        const mergedCoords = this._mergeLineCoordinates(
          first.geometry.coordinates as Array<LngLatCoords>,
          second.geometry.coordinates as Array<LngLatCoords>,
        );
        route = this._buildRouteLine(mergedCoords, units);
      }
    } else {
      route = this._findSegment(originPoint, destinationPoint, units, exceptChannels);
    }

    if (!route) {
      Alerts.warning('dialog.sea.route_search.errors.not_found');
      return null;
    }

    this.routeOnMap.value = true;
    this._routeFeature = route;
    const lengthMeters = turfLength(route, { units: 'kilometers' }) * 1000;
    if (ports) {
      this._routeMeta = {
        from: ports.from,
        to: ports.to,
        lengthMeters,
      };
      this._routeEndpointsFeatureCollection = this._buildRouteEndpoints(ports.from, ports.to);
    } else {
      this._routeMeta = null;
      this._routeEndpointsFeatureCollection = null;
    }
    this._renderRouteWhenReady(route);
    this._fitToRoute(route.geometry.coordinates as Array<LngLatCoords>);
    return route;
  }

  private _findSegment(
    originPoint: Feature<Point>,
    destinationPoint: Feature<Point>,
    units: SeaRouteUnits,
    exceptChannels: Array<SeaRouteBlockedChannel> = [],
  ): Feature<LineString, GeoJsonProperties> | null {
    const snappedOrigin = this._snapToNetwork(originPoint);
    const snappedDestination = this._snapToNetwork(destinationPoint);
    const routeFinder = this._getRouteFinder(exceptChannels);
    const route = routeFinder.findPath(
      snappedOrigin,
      snappedDestination,
    ) as unknown as SeaRouteResult | null;

    if (route == null || !route.path || route.path.length < 2) {
      return null;
    }

    const routePath: Array<LngLatCoords> = route.path
      .map((coords) => {
        const lng = coords[0];
        const lat = coords[1];
        if (typeof lng !== 'number' || typeof lat !== 'number') {
          return null;
        }
        return [lng, lat] as LngLatCoords;
      })
      .filter((coords): coords is LngLatCoords => coords !== null);

    if (routePath.length < 2) {
      return null;
    }

    return this._buildRouteLine(routePath, units);
  }

  private _buildRouteLine(
    coords: Array<LngLatCoords>,
    units: SeaRouteUnits,
  ): Feature<LineString, GeoJsonProperties> {
    return lineString(coords, {
      units,
      length:
        units === 'nm'
          ? turfLength(lineString(coords), { units: 'miles' }) * 1.15078
          : turfLength(lineString(coords), { units }),
    });
  }

  private _getRouteFinder(
    exceptChannels: Array<SeaRouteBlockedChannel>,
  ): RouteFinder<unknown, GeoJsonProperties> {
    if (exceptChannels.length === 0) {
      return this._routeFinder;
    }

    return new RouteFinder(this._marnet, {
      weight: (a, b) => {
        const ax = a[0];
        const ay = a[1];
        const bx = b[0];
        const by = b[1];
        if (
          typeof ax !== 'number' ||
          typeof ay !== 'number' ||
          typeof bx !== 'number' ||
          typeof by !== 'number'
        ) {
          return undefined;
        }

        const dx = ax - bx;
        const dy = ay - by;
        let weight = Math.sqrt(dx * dx + dy * dy);

        for (const channel of exceptChannels) {
          const channelPoint = VIA_POINTS[channel];
          if (this._isSegmentNearChannel([ax, ay], [bx, by], channelPoint)) {
            weight += CHANNEL_PENALTY_MILES;
          }
        }

        return weight;
      },
    });
  }

  private _isBlockedChannel(via: SeaRouteVia): via is SeaRouteBlockedChannel {
    return (
      via === 'panama_canal' ||
      via === 'suez_canal' ||
      via === 'magellan_channel' ||
      via === 'malaka_strait'
    );
  }

  private _normalizeConstraints(constraints: Array<SeaRouteConstraint>): Array<SeaRouteConstraint> {
    const unique = new Map<string, SeaRouteConstraint>();

    for (const item of constraints) {
      if (!item || item.via === 'none') continue;
      const key = `${item.via}:${item.mode}`;
      if (!unique.has(key)) {
        unique.set(key, item);
      }
      if (unique.size >= 2) break;
    }

    return Array.from(unique.values());
  }

  private _isSegmentNearChannel(
    a: LngLatCoords,
    b: LngLatCoords,
    channelPoint: LngLatCoords,
  ): boolean {
    const mid: LngLatCoords = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return (
      this._distanceDegrees(a, channelPoint) <= CHANNEL_PROXIMITY_DEGREES ||
      this._distanceDegrees(b, channelPoint) <= CHANNEL_PROXIMITY_DEGREES ||
      this._distanceDegrees(mid, channelPoint) <= CHANNEL_PROXIMITY_DEGREES
    );
  }

  private _distanceDegrees(a: LngLatCoords, b: LngLatCoords): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
  }

  private _snapToNetwork(targetPoint: Feature<Point>): Feature<Point> {
    let nearestLineIndex = 0;
    let minDistanceKm = Number.POSITIVE_INFINITY;

    featureEach(this._marnet, (feature, featureIndex) => {
      const lineFeature = feature;
      const dist = pointToLineDistance(targetPoint, lineFeature, { units: 'kilometers' });
      if (dist < minDistanceKm) {
        minDistanceKm = dist;
        nearestLineIndex = featureIndex;
      }
    });

    let nearestVertexDistance: number | null = null;
    let nearestCoord: LngLatCoords | null = null;

    const nearestFeature = this._marnet.features[nearestLineIndex];
    if (!nearestFeature) {
      return targetPoint;
    }

    coordEach(nearestFeature, (currentCoord) => {
      if (typeof currentCoord[0] !== 'number' || typeof currentCoord[1] !== 'number') {
        return;
      }

      const distToVertex = rhumbDistance(targetPoint, currentCoord as LngLatCoords);
      if (nearestVertexDistance === null || distToVertex < nearestVertexDistance) {
        nearestVertexDistance = distToVertex;
        nearestCoord = [currentCoord[0], currentCoord[1]];
      }
    });

    if (!nearestCoord) {
      return targetPoint;
    }

    return point(nearestCoord);
  }

  private _mergeLineCoordinates(
    firstLine: Array<LngLatCoords>,
    secondLine: Array<LngLatCoords>,
  ): Array<LngLatCoords> {
    if (firstLine.length === 0) return secondLine;
    if (secondLine.length === 0) return firstLine;

    const firstLast = firstLine[firstLine.length - 1] as LngLatCoords;
    const secondFirst = secondLine[0] as LngLatCoords;
    const sameJoinPoint = firstLast[0] === secondFirst[0] && firstLast[1] === secondFirst[1];

    if (sameJoinPoint) {
      return [...firstLine, ...secondLine.slice(1)];
    }

    return [...firstLine, ...secondLine];
  }

  private _mergeMultipleLineCoordinates(lines: Array<Array<LngLatCoords>>): Array<LngLatCoords> {
    if (lines.length === 0) return [];
    return lines.reduce((acc, line, index) => {
      if (index === 0) return line;
      return this._mergeLineCoordinates(acc, line);
    }, [] as Array<LngLatCoords>);
  }

  private _ensurePortsLayer() {
    if (!this._map) return;
    if (!this._isStyleReady()) return;

    if (!this._map.getSource(SEA_PORTS_SOURCE_ID)) {
      this._map.addSource(SEA_PORTS_SOURCE_ID, {
        type: 'geojson',
        data: this._portsData,
      });
    }

    if (!this._map.getLayer(SEA_PORTS_LAYER_ID)) {
      this._map.addLayer({
        id: SEA_PORTS_LAYER_ID,
        type: 'circle',
        source: SEA_PORTS_SOURCE_ID,
        paint: {
          'circle-radius': 4,
          'circle-color': '#0f766e',
          'circle-stroke-width': 1,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    this._bindPortsPopupEvents();
  }

  private _ensureRawMeshLayer() {
    if (!this._map) return;
    if (!this._isStyleReady()) return;

    if (!this._map.getSource(SEA_RAW_MESH_SOURCE_ID)) {
      this._map.addSource(SEA_RAW_MESH_SOURCE_ID, {
        type: 'geojson',
        data: this._marnet,
      });
    }

    if (!this._map.getLayer(SEA_RAW_MESH_LAYER_ID)) {
      this._map.addLayer({
        id: SEA_RAW_MESH_LAYER_ID,
        type: 'line',
        source: SEA_RAW_MESH_SOURCE_ID,
        paint: {
          'line-color': '#64748b',
          'line-width': 1,
          'line-opacity': 0.45,
        },
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
      });
    }
  }

  private _ensureRouteLayer() {
    if (!this._map) return;
    try {
      if (!this._map.getSource(SEA_ROUTE_SOURCE_ID)) {
        this._map.addSource(SEA_ROUTE_SOURCE_ID, {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [],
          },
        });
      }

      if (!this._map.getLayer(SEA_ROUTE_LAYER_OUTLINE_ID)) {
        this._map.addLayer({
          id: SEA_ROUTE_LAYER_OUTLINE_ID,
          type: 'line',
          source: SEA_ROUTE_SOURCE_ID,
          paint: {
            'line-color': '#ffffff',
            'line-width': 6,
            'line-opacity': 0.95,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        });
      }

      if (!this._map.getLayer(SEA_ROUTE_LAYER_MAIN_ID)) {
        this._map.addLayer({
          id: SEA_ROUTE_LAYER_MAIN_ID,
          type: 'line',
          source: SEA_ROUTE_SOURCE_ID,
          paint: {
            'line-color': '#0ea5e9',
            'line-width': 3,
            'line-opacity': 1,
          },
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
        });
      }

      this._bindRouteHoverEvents();
    } catch {
      this._scheduleRouteRenderRetry();
    }
  }

  private _ensureRouteEndpointsLayer() {
    if (!this._map) return;

    try {
      if (!this._map.getSource(SEA_ROUTE_ENDPOINTS_SOURCE_ID)) {
        this._map.addSource(SEA_ROUTE_ENDPOINTS_SOURCE_ID, {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [],
          },
        });
      }

      if (!this._map.getLayer(SEA_ROUTE_ENDPOINTS_LAYER_ID)) {
        this._map.addLayer({
          id: SEA_ROUTE_ENDPOINTS_LAYER_ID,
          type: 'circle',
          source: SEA_ROUTE_ENDPOINTS_SOURCE_ID,
          paint: {
            'circle-radius': 8,
            'circle-color': '#ef4444',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
    } catch {
      this._scheduleRouteRenderRetry();
    }
  }

  private _setRouteData(feature: Feature<LineString, GeoJsonProperties>) {
    if (!this._map) return;
    try {
      let source = this._map.getSource(SEA_ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) {
        this._ensureRouteLayer();
        source = this._map.getSource(SEA_ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      }
      if (!source) {
        this._scheduleRouteRenderRetry();
        return;
      }
      source.setData({
        type: 'FeatureCollection',
        features: [feature],
      });
    } catch {
      this._scheduleRouteRenderRetry();
    }
  }

  private _removeRouteLayer() {
    if (!this._map) return;
    if (this._map.getLayer(SEA_ROUTE_LAYER_MAIN_ID)) {
      this._map.removeLayer(SEA_ROUTE_LAYER_MAIN_ID);
    }
    if (this._map.getLayer(SEA_ROUTE_LAYER_OUTLINE_ID)) {
      this._map.removeLayer(SEA_ROUTE_LAYER_OUTLINE_ID);
    }
    if (this._map.getSource(SEA_ROUTE_SOURCE_ID)) {
      this._map.removeSource(SEA_ROUTE_SOURCE_ID);
    }
  }

  private _setRouteEndpointsData() {
    if (!this._map || !this._routeEndpointsFeatureCollection) return;
    const source = this._map.getSource(SEA_ROUTE_ENDPOINTS_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!source) return;

    source.setData(this._routeEndpointsFeatureCollection);
  }

  private _removeRouteEndpointsLayer() {
    if (!this._map) return;
    if (this._map.getLayer(SEA_ROUTE_ENDPOINTS_LAYER_ID)) {
      this._map.removeLayer(SEA_ROUTE_ENDPOINTS_LAYER_ID);
    }
    if (this._map.getSource(SEA_ROUTE_ENDPOINTS_SOURCE_ID)) {
      this._map.removeSource(SEA_ROUTE_ENDPOINTS_SOURCE_ID);
    }
  }

  private _removePortsLayer() {
    if (!this._map) return;
    this._unbindPortsPopupEvents();
    if (this._portsPopup) {
      this._portsPopup.remove();
    }
    if (this._map.getLayer(SEA_PORTS_LAYER_ID)) {
      this._map.removeLayer(SEA_PORTS_LAYER_ID);
    }
    if (this._map.getSource(SEA_PORTS_SOURCE_ID)) {
      this._map.removeSource(SEA_PORTS_SOURCE_ID);
    }
  }

  private _removeRawMeshLayer() {
    if (!this._map) return;
    if (this._map.getLayer(SEA_RAW_MESH_LAYER_ID)) {
      this._map.removeLayer(SEA_RAW_MESH_LAYER_ID);
    }
    if (this._map.getSource(SEA_RAW_MESH_SOURCE_ID)) {
      this._map.removeSource(SEA_RAW_MESH_SOURCE_ID);
    }
  }

  private _fitToRoute(coords: Array<LngLatCoords>) {
    if (!this._map || coords.length < 2) return;

    const start = coords[0] as LngLatCoords;
    const bounds = new maplibregl.LngLatBounds(
      new maplibregl.LngLat(start[0], start[1]),
      new maplibregl.LngLat(start[0], start[1]),
    );
    for (const coord of coords) {
      bounds.extend(new maplibregl.LngLat(coord[0], coord[1]));
    }

    this._map.fitBounds(bounds, {
      padding: 60,
      maxZoom: 7,
      duration: 400,
    });
  }

  private _renderRouteWhenReady(feature: Feature<LineString, GeoJsonProperties>) {
    if (!this._map) return;
    this._ensureRouteLayer();
    this._setRouteData(feature);
    this._ensureRouteEndpointsLayer();
    this._setRouteEndpointsData();
  }

  private _scheduleRouteRenderRetry() {
    if (!this._map || this._routeRenderRetryScheduled) return;
    this._routeRenderRetryScheduled = true;

    const retry = () => {
      this._routeRenderRetryScheduled = false;
      if (!this._routeFeature || !this.routeOnMap.value) return;
      this._renderRouteWhenReady(this._routeFeature);
    };

    this._map.once('styledata', retry);
    this._map.once('idle', retry);
  }

  private _bindRouteHoverEvents() {
    if (!this._map || this._routeHoverEventsBound) return;

    this._routeHoverHandler = (event) => {
      if (!this._map || !this._routeMeta || !this.routeOnMap.value) {
        this._hover.clear();
        return;
      }

      const feature = this._map.queryRenderedFeatures(event.point, {
        layers: [SEA_ROUTE_LAYER_MAIN_ID],
      })[0];

      if (!feature) {
        this._hover.clear();
        return;
      }

      this._hover.set({
        from: this._routeMeta.from.name,
        to: this._routeMeta.to.name,
        distance: this._formatDistanceInAppUnits(this._routeMeta.lengthMeters),
        distanceNm: this._formatDistanceInNauticalMiles(this._routeMeta.lengthMeters),
      });
    };

    this._map.on('mousemove', this._routeHoverHandler);
    this._routeHoverEventsBound = true;
  }

  private _unbindRouteHoverEvents() {
    if (!this._map || !this._routeHoverEventsBound) return;
    if (this._routeHoverHandler) {
      this._map.off('mousemove', this._routeHoverHandler);
    }
    this._routeHoverHandler = undefined;
    this._routeHoverEventsBound = false;
  }

  private _bindPortsPopupEvents() {
    if (!this._map || this._portsEventsBound) return;

    this._portsMouseMoveHandler = (event) => {
      if (!this._map) return;
      const layers = [SEA_PORTS_LAYER_ID].filter((layerId) => this._map?.getLayer(layerId));
      if (layers.length === 0) {
        this._map.getCanvas().style.cursor = '';
        return;
      }
      const feature = this._map.queryRenderedFeatures(event.point, {
        layers,
      })[0];
      this._map.getCanvas().style.cursor = feature ? 'pointer' : '';
    };

    this._portsHoverHandler = (event) => {
      if (!this._map) return;
      const layers = [SEA_ROUTE_ENDPOINTS_LAYER_ID, SEA_PORTS_LAYER_ID].filter((layerId) =>
        this._map?.getLayer(layerId),
      );
      if (layers.length === 0) {
        if (this._portsPopup) {
          this._portsPopup.remove();
        }
        return;
      }
      const feature = this._map.queryRenderedFeatures(event.point, {
        layers,
      })[0];
      if (!feature) {
        if (this._portsPopup) {
          this._portsPopup.remove();
        }
        return;
      }

      if (feature.geometry.type !== 'Point') return;
      const coordinates = feature.geometry.coordinates;
      const lng = coordinates[0];
      const lat = coordinates[1];
      const props = feature.properties as Record<string, unknown> | undefined;
      if (typeof lng !== 'number' || typeof lat !== 'number' || !props) return;

      const name = this._toPopupText(props.name);
      const code = this._toPopupText(props.port);
      const country = this._toPopupText(props.cty);

      if (!this._portsPopup) {
        this._portsPopup = new maplibregl.Popup({
          closeButton: false,
          closeOnClick: true,
          offset: [0, -10],
        });
      }

      this._portsPopup
        .setLngLat(new maplibregl.LngLat(lng, lat))
        .setHTML(`<div><strong>${name}</strong></div><div>${code}</div><div>${country}</div>`)
        .addTo(this._map);
    };

    this._map.on('mousemove', this._portsMouseMoveHandler);
    this._map.on('mousemove', this._portsHoverHandler);
    this._portsEventsBound = true;
  }

  private _unbindPortsPopupEvents() {
    if (!this._map || !this._portsEventsBound) return;
    if (this._portsMouseMoveHandler) {
      this._map.off('mousemove', this._portsMouseMoveHandler);
    }
    if (this._portsHoverHandler) {
      this._map.off('mousemove', this._portsHoverHandler);
    }
    this._portsMouseMoveHandler = undefined;
    this._portsHoverHandler = undefined;
    this._portsEventsBound = false;
    this._map.getCanvas().style.cursor = '';
  }

  private _toPopupText(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  private _formatDistanceInAppUnits(distanceMeters: number): string {
    const settings = useSettingsStore();
    const unitKey = settings.units ?? 'nmile';
    const unitFactor = DistanceUnits[unitKey] ?? DistanceUnits.nmile;
    const value = distanceMeters / unitFactor;
    const digits = value >= 100 ? 1 : 2;
    return `${value.toFixed(digits)} ${this._getDistanceUnitLabel(unitKey)}`;
  }

  private _formatDistanceInNauticalMiles(distanceMeters: number): string {
    const value = distanceMeters / DistanceUnits.nmile;
    const digits = value >= 100 ? 1 : 2;
    return `${value.toFixed(digits)} nmi`;
  }

  private _getDistanceUnitLabel(unitKey: keyof typeof DistanceUnits): string {
    if (unitKey === 'kilometer') return 'km';
    if (unitKey === 'mile') return 'mi';
    if (unitKey === 'meter') return 'm';
    if (unitKey === 'foot') return 'ft';
    if (unitKey === 'yard') return 'yd';
    return 'nmi';
  }

  private _isStyleReady(): boolean {
    if (!this._map) return false;
    const maybeMap = this._map as maplibregl.Map & {
      isStyleLoaded?: () => boolean;
      loaded?: () => boolean;
    };

    if (typeof maybeMap.isStyleLoaded === 'function' && maybeMap.isStyleLoaded()) {
      return true;
    }
    if (typeof maybeMap.loaded === 'function' && maybeMap.loaded()) {
      return true;
    }

    const style = this._map.getStyle();
    return Boolean(style && Array.isArray(style.layers) && style.layers.length > 0);
  }

  private _normalizePorts(input: {
    type?: string;
    features?: Array<Feature<Point, PortProperties>>;
  }): FeatureCollection<Point, PortProperties> {
    const features = Array.isArray(input.features) ? input.features : [];
    return {
      type: 'FeatureCollection',
      features,
    };
  }

  private _normalizeMarnet(input: FeatureCollection<Geometry>): FeatureCollection<LineString> {
    const features: Array<Feature<LineString>> = [];

    for (const feature of input.features ?? []) {
      const geometry = feature.geometry;
      if (!geometry) continue;

      if (geometry.type === 'LineString') {
        features.push({
          type: 'Feature',
          properties: feature.properties ?? {},
          geometry,
        });
        continue;
      }

      if (geometry.type === 'MultiLineString') {
        for (const segment of geometry.coordinates) {
          if (!Array.isArray(segment) || segment.length < 2) continue;
          features.push({
            type: 'Feature',
            properties: feature.properties ?? {},
            geometry: {
              type: 'LineString',
              coordinates: segment,
            },
          });
        }
      }
    }

    return {
      type: 'FeatureCollection',
      features,
    };
  }

  private _buildRouteEndpoints(
    from: SeaPortOption,
    to: SeaPortOption,
  ): FeatureCollection<Point, RouteEndpointsProperties> {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: from.coordinates,
          },
          properties: {
            name: from.name,
            port: from.code,
            cty: from.country,
            role: 'dep',
          },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: to.coordinates,
          },
          properties: {
            name: to.name,
            port: to.code,
            cty: to.country,
            role: 'arr',
          },
        },
      ],
    };
  }
}

const searouteControl = new SearouteControl();

export type { SeaRouteVia, SeaRouteChannelMode, SeaRouteConstraint, SeaPortOption, LngLatCoords };
export default searouteControl;
