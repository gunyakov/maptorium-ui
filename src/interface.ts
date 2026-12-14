import type {
  eMapType,
  eMapFormat,
  POIType,
  JobType,
  DownloadMode,
  ManagerItemType,
  TileInCache,
  GPSType,
  NetworkMode,
} from './enum';
export interface iMapItem {
  id: string;
  type: eMapType;
  name: string;
  title?: string;
  tileSize: number;
  attribution: string;
  content: string;
  format: eMapFormat;
  submenu: string;
  storagePath?: string;
  apiKey?: string;
  /** Vendored style folders (json/<style>/style.json) whose layers this map/layer can contribute to the composited MapLibre style; first entry is the default */
  style?: string[];
  /** Groups map entries that share one real underlying tile source (storage path, api key) across multiple UI-facing ids - e.g. a map/layer pair for the same provider */
  innerID?: string;
}

/** A single, style-resolved menu row derived from an iMapItem (see useMapsList's menu builder) */
export type iMapMenuItem = Omit<iMapItem, 'style'> & { style?: string | undefined };

/** A visual separator between rows belonging to different map ids within the same submenu */
export interface iMapMenuDivider {
  isDivider: true;
}

export type iMapMenuEntry = iMapMenuItem | iMapMenuDivider;

export interface GPSCoords {
  lat: number;
  lng: number;
  dir?: number;
}

/** Pro mode: saved map style list row (no style JSON payload) */
export interface UserStyleListItem {
  ID: number;
  name: string;
  created: number;
  updated: number;
}

/** Pro mode: a saved map style with its full snapshot JSON */
export interface UserStyleInfo extends UserStyleListItem {
  style: string;
}

export interface Style {
  name?: string;
  color?: string;
  width?: number;
  fillColor?: string;
  fillOpacity?: number;
  dasharray?: Array<number>;
  radius?: number;
}

export interface Statistic {
  download: number;
  error: number;
  empty: number;
  size: number;
  skip: number;
  queue: number;
}

export interface DefaultConfig {
  map: string;
  layers: Array<string>;
  lat: number;
  lng: number;
  zoom: number;
  showRoute: boolean;
  recordRoute: boolean;
  gpsSampleTime: number;
  mode: NetworkMode;
  jobManager: boolean;
  gpsServiceRun?: boolean;
  gpsServer?: GPSConfig;
  apiKeys?: { [id: string]: string };
  mapStoragePaths?: { [id: string]: string };
}

export interface GPSConfig {
  host: string;
  port: number;
  type: GPSType;
}
export interface RouteList {
  ID: number;
  name: string;
  distance: number;
}

export interface POIInfo {
  ID: number;
  categoryID: number;
  name: string;
  type: POIType;
  color: string;
  width: number;
  fillColor: string;
  fillOpacity: number;
  points: Array<GPSCoords>;
  visible: number;
}

export interface Features {
  type: string;
  features: [
    {
      type: string;
      geometry: {
        type: string;
        coordinates: Array<[lng: number, lat: number]>;
      };
    },
  ];
}

export interface SelectItem {
  value: string | number;
  title: string;
}

export interface iJobList {
  ID: string;
  running: boolean;
  mapID: string;
  type: JobType;
}

export interface iGenJobConfig {
  mapID: string;
  polygonID: number;
  polygon: Array<GPSCoords>;
  /** Zooms to make, each below fromZoom */
  zoom: Array<number>;
  updateTiles: boolean;
  /** Make a tile only when every tile it is drawn from is cached */
  completeTiles: boolean;
  /** The zoom the cached tiles are taken from */
  fromZoom: number;
  /** Draw each zoom from the one just above it */
  previousZoom: boolean;
}

export interface iJobStat {
  download: number;
  error: number;
  empty: number;
  size: number;
  skip: number;
  time: number;
  total: number;
  queue: number;
  progress: number;
  sizeFormated: string;
  timeFormated: string;
  timeETA: string;
  processed: number;
}
export interface iNetworkConfig {
  state: DownloadMode;
  request: {
    userAgent: string;
    timeout: number;
    delay: number;
  };
  banTimeMode: boolean;
  proxy: {
    enable: boolean;
    server: {
      protocol: string;
      host: string;
      port: number;
    };
    authRequired: boolean;
    auth: {
      username: string;
      password: string;
    };
    tor?: {
      enable: boolean;
      HashedControlPassword: string;
      ControlPort: number;
    };
  };
}
export interface iJobInfo {
  mapID: string;
  randomDownload: boolean;
  updateTiles: boolean;
  updateDifferent: boolean;
  updateDateTiles: boolean;
  dateTiles: string;
  emptyTiles: boolean;
  checkEmptyTiles: boolean;
  updateDateEmpty: boolean;
  dateEmpty: string;
  zoom: { [id: number]: boolean };
}
export interface iJobConfig {
  polygonID: number;
  polygon: Array<GPSCoords>;
  customNetworkConfig: boolean;
  network?: iNetworkConfig;
  download?: iJobInfo;
}

export interface ManagerList {
  ID: number;
  name: string;
  parentID: number;
  order: number;
  type: ManagerItemType;
  items?: Array<ManagerList>;
}

export interface CategoryItem {
  ID: number;
  name: string;
  parentID: number;
  order: number;
}

export interface CachedTilesInfo {
  map: string;
  zoom: number;
  /** Pixels of the map's tiles; the tile numbers count in this size. */
  tileSize?: number;
  tiles: { [id: number]: { [id: number]: TileInCache } };
}

export interface FlyToOptions {
  center: [number, number];
}
