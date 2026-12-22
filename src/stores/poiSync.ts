//--------------------------------------------------------------------------
// Keeps the POI store in step with the logged-in user's POI set on the server.
//
// The store stays the one place the UI changes POI. This module loads the
// user's set into it, then watches it and sends only what changed since the
// last answer from the server (upserts and deletes by ID), so two devices of
// one user do not overwrite each other's untouched items.
//--------------------------------------------------------------------------
import request from 'src/API/ajax';
import Alerts from 'src/alerts';
import { useSettingsStore } from 'src/stores/settings';
import { usePOIStore } from 'src/stores/poi';
import type { POIFeature, POIFolderItem, POIStore } from 'src/stores/poi';

type Counters = POIStore['counters'];
type Style = POIStore['style'];

interface POISet {
  folders: Array<POIFolderItem>;
  drawings: Array<POIFeature>;
  counters: Partial<Counters> | null;
  style: Partial<Style> | null;
}

export interface POIChanges {
  features: { upsert: Array<POIFeature>; delete: Array<string> };
  folders: { upsert: Array<POIFolderItem>; delete: Array<string> };
  counters?: Counters;
  style?: Style;
}

/** What the server is known to hold, as JSON text by ID. */
export interface Snapshot {
  features: Map<string, string>;
  folders: Map<string, string>;
  counters: string;
  style: string;
}

interface POIState {
  drawings: Array<POIFeature>;
  folders: Array<POIFolderItem>;
  counters: Counters;
  style: Style;
}

/** Before the store kept POI on the server, it kept them in localStorage under this key. */
const LEGACY_STORAGE_KEY = 'poi';
const SEND_DELAY_MS = 400;
const RETRY_MS = 5000;

export function snapshotOf(state: POIState): Snapshot {
  return {
    features: new Map(state.drawings.map((item) => [String(item.id), JSON.stringify(item)])),
    folders: new Map(state.folders.map((item) => [item.ID, JSON.stringify(item)])),
    counters: JSON.stringify(state.counters),
    style: JSON.stringify(state.style),
  };
}

/** The changes that turn `known` into `next`; null when there are none. */
export function diffPOI(known: Snapshot, next: Snapshot): POIChanges | null {
  const changes: POIChanges = {
    features: changesOf(known.features, next.features),
    folders: changesOf(known.folders, next.folders),
  };
  if (known.counters !== next.counters) changes.counters = JSON.parse(next.counters) as Counters;
  if (known.style !== next.style) changes.style = JSON.parse(next.style) as Style;
  const empty =
    changes.features.upsert.length +
      changes.features.delete.length +
      changes.folders.upsert.length +
      changes.folders.delete.length ===
      0 &&
    changes.counters === undefined &&
    changes.style === undefined;
  return empty ? null : changes;
}

function changesOf<T>(known: Map<string, string>, next: Map<string, string>) {
  const upsert: Array<T> = [];
  next.forEach((json, id) => {
    if (known.get(id) !== json) upsert.push(JSON.parse(json) as T);
  });
  const deleted = [...known.keys()].filter((id) => !next.has(id));
  return { upsert, delete: deleted };
}

//--------------------------------------------------------------------------
// The running sync: one at a time, for the logged-in user.
//--------------------------------------------------------------------------
let known: Snapshot | null = null;
let unsubscribe: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | null = null;
let legacyToForget = false;
let failedOnce = false;

function stateOf(store: POIStore): POIState {
  return {
    drawings: store.drawings,
    folders: store.folders,
    counters: store.counters,
    style: store.style,
  };
}

function schedule(delay = SEND_DELAY_MS) {
  clearTimeout(timer);
  timer = setTimeout(() => void flushPOISync(), delay);
}

/** Sends what changed now; resolves when the server has answered. */
export async function flushPOISync(): Promise<void> {
  clearTimeout(timer);
  while (sending) await sending;
  if (!known || !unsubscribe) return;
  const next = snapshotOf(stateOf(usePOIStore()));
  const changes = diffPOI(known, next);
  if (!changes) return;
  sending = (async () => {
    const saved = await request('poi.sync', changes, 'post');
    if (saved) {
      known = next;
      failedOnce = false;
      if (legacyToForget) {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        legacyToForget = false;
      }
    } else {
      if (!failedOnce) Alerts.warning('request.poi.sync.retry');
      failedOnce = true;
      schedule(RETRY_MS);
    }
  })();
  await sending;
  sending = null;
}

/** On leaving the page, sends what is still unsent. */
function sendOnLeave() {
  if (!known || !unsubscribe) return;
  const changes = diffPOI(known, snapshotOf(stateOf(usePOIStore())));
  if (!changes) return;
  const url = `${useSettingsStore().getBaseURL().replace(/\/+$/, '')}/poi/sync`;
  navigator.sendBeacon(url, new Blob([JSON.stringify(changes)], { type: 'application/json' }));
}

/** Loads the user's POI set into the store and starts sending changes. */
export async function startPOISync() {
  const store = usePOIStore();
  const set = await request<POISet>('poi.list');
  if (!set || typeof set !== 'object') {
    Alerts.error('request.poi.list.failed');
    return;
  }
  // One patch: Pinia tells watchers (the map among them) about a patch, but
  // not about plain changes made in the same tick as another patch ($reset).
  store.$patch(() => {
    store.$reset();
    store.setFolders(set.folders);
    store.setDrawings(set.drawings);
    if (set.counters) store.counters = { ...store.counters, ...set.counters };
    if (set.style) store.style = { ...store.style, ...set.style };
  });
  known = snapshotOf(stateOf(store));
  unsubscribe = store.$subscribe(() => schedule(), { detached: true });
  window.addEventListener('pagehide', sendOnLeave);
  mergeLegacy(store, set);
}

/** Stops sending and empties the store: the next user must not see these POI. */
export function stopPOISync() {
  clearTimeout(timer);
  unsubscribe?.();
  unsubscribe = null;
  known = null;
  window.removeEventListener('pagehide', sendOnLeave);
  usePOIStore().$reset();
}

/**
 * POI this browser kept before they lived on the server go to the user's set
 * once: items the set lacks are added; the browser copy is dropped once sent.
 */
function mergeLegacy(store: POIStore, set: POISet) {
  const text = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!text) return;
  let legacy: Partial<POIState>;
  try {
    legacy = JSON.parse(text) as Partial<POIState>;
  } catch {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return;
  }
  const folderIDs = new Set(store.folders.map((item) => item.ID));
  const featureIDs = new Set(store.drawings.map((item) => String(item.id)));
  const folders = (legacy.folders ?? []).filter((item) => !folderIDs.has(String(item.ID)));
  const drawings = (legacy.drawings ?? []).filter((item) => !featureIDs.has(String(item.id)));
  const counters = !set.counters && legacy.counters ? legacy.counters : null;
  const style = !set.style && legacy.style ? legacy.style : null;
  if (folders.length + drawings.length === 0 && !counters && !style) {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return;
  }
  // The store watcher sends these; the browser copy is dropped once they are saved.
  legacyToForget = true;
  store.$patch(() => {
    if (folders.length > 0) store.setFolders([...store.folders, ...folders]);
    if (drawings.length > 0) store.addDrawings(drawings);
    if (counters) store.counters = { ...store.counters, ...counters };
    if (style) store.style = { ...store.style, ...style };
  });
  if (folders.length + drawings.length > 0) Alerts.info('request.poi.legacy_imported');
}
