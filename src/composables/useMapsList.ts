//--------------------------------------------------------------------------
//Import vue
//--------------------------------------------------------------------------
import { type Ref, ref } from 'vue';
//--------------------------------------------------------------------------
//Import API and types
//--------------------------------------------------------------------------
import request from 'src/API/ajax';
import type { iMapItem, iMapMenuEntry, iMapMenuItem } from 'src/interface';
import { eMapType } from 'src/enum';
import Alerts from 'src/alerts';
import { formatStyleLabel } from 'src/helpers/formaters';
//--------------------------------------------------------------------------
//Import stores and composables
//--------------------------------------------------------------------------
import { useMapLayersStore } from 'src/stores/layers';
//--------------------------------------------------------------------------
//Reactive variables to store maps list and current base map
//--------------------------------------------------------------------------
const rawMapsList: Ref<Array<iMapItem>> = ref([]);
const currentBaseMap: Ref<string> = ref('');
const mapsListMenu: Ref<{ [id: string]: Array<iMapMenuEntry> | iMapMenuItem }> = ref({});
const layersListMenu: Ref<{ [id: string]: Array<iMapMenuEntry> | iMapMenuItem }> = ref({});
const layers: Ref<Array<iMapItem>> = ref([]);
//--------------------------------------------------------------------------
//Build one menu row per available style of an item (single row if the item
//has 0-1 styles). Only items with more than one style get a style suffix in
//their displayed label.
//--------------------------------------------------------------------------
function toMenuRows(item: iMapItem): Array<iMapMenuItem> {
  const styles = item.style && item.style.length > 0 ? item.style : [undefined];
  const multiStyle = styles.length > 1;
  return styles.map((style) => ({
    ...item,
    style,
    name: multiStyle && style ? `${item.name} ${formatStyleLabel(style)}` : item.name,
  }));
}
//--------------------------------------------------------------------------
//Group items into a menu structure: items sharing a submenu (explicit, or
//implicit when an un-grouped item itself has multiple styles) become an
//array of rows with a divider inserted between rows belonging to different
//original map ids; everything else stays a single flat entry, as before.
//--------------------------------------------------------------------------
function buildMenu(items: Array<iMapItem>): { [id: string]: Array<iMapMenuEntry> | iMapMenuItem } {
  const menu: { [id: string]: Array<iMapMenuEntry> | iMapMenuItem } = {};
  const groups = new Map<string, Array<iMapItem>>();

  for (const item of items) {
    const multiStyle = (item.style?.length ?? 0) > 1;
    const groupKey = item.submenu || (multiStyle ? item.name : '');
    if (!groupKey) {
      menu[item.name] = toMenuRows(item)[0] as iMapMenuItem;
      continue;
    }
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey)?.push(item);
  }

  for (const [groupKey, groupItems] of groups) {
    const rows: Array<iMapMenuEntry> = [];
    groupItems.forEach((item, index) => {
      if (index > 0) rows.push({ isDivider: true });
      rows.push(...toMenuRows(item));
    });
    menu[groupKey] = rows;
  }

  return menu;
}
//--------------------------------------------------------------------------
//Collapse map entries that share an innerID (e.g. a map/layer pair for the
//same underlying provider) down to one representative per innerID - used by
//tile-download pickers (Job/CachedMap dialogs) where showing both would just
//offer two names for the exact same downloadable tile storage. Prefers the
//"map"-typed entry as the representative; items without an innerID are left
//untouched (one entry each, as before).
//--------------------------------------------------------------------------
export function dedupeMapsByInnerID(items: Array<iMapItem>): Array<iMapItem> {
  const seenAt = new Map<string, number>();
  const result: Array<iMapItem> = [];
  for (const item of items) {
    if (!item.innerID) {
      result.push(item);
      continue;
    }
    const existingIndex = seenAt.get(item.innerID);
    if (existingIndex == null) {
      seenAt.set(item.innerID, result.length);
      result.push(item);
    } else if (result[existingIndex]?.type !== eMapType.map && item.type === eMapType.map) {
      result[existingIndex] = item;
    }
  }
  return result;
}
//--------------------------------------------------------------------------
//Composable for managing maps list and current base map
//--------------------------------------------------------------------------
export const useMapsList = () => {
  //------------------------------------------------------------------------
  // Composable for managing maps list and current base map
  //------------------------------------------------------------------------
  const layersStore = useMapLayersStore();
  //Get from persistent storage current base map
  currentBaseMap.value = layersStore.baseLayer;
  //------------------------------------------------------------------------
  //Get full maps list from server
  //------------------------------------------------------------------------
  const refresh = async (): Promise<void> => {
    const data = (await request('core.maps', {}, 'get')) as false | Array<iMapItem>;
    if (data) {
      rawMapsList.value = data;
      mapsListMenu.value = buildMenu(data.filter((item) => item.type == eMapType.map));
      layersListMenu.value = buildMenu(data.filter((item) => item.type == eMapType.layer));
      layers.value = [];
      const loadLayers = async () => {
        for (const item of layersStore.overlayLayers) {
          const mapInfo = await getMapInfo(item);
          if (mapInfo) layers.value.push(mapInfo);
        }
      };
      void loadLayers();
    }
  };
  //------------------------------------------------------------------------
  //Check if map with ID is exist in list
  //------------------------------------------------------------------------
  const checkMapExist = (ID: string) => {
    if (rawMapsList.value.find((item) => item.id == ID)) return true;
    else return false;
  };
  //------------------------------------------------------------------------
  //Currently selected style for a map/layer id (falls back to its style[0])
  //------------------------------------------------------------------------
  const getActiveStyle = (ID: string): string | undefined => {
    const item = rawMapsList.value.find((map) => map.id == ID);
    return layersStore.getMapStyle(ID, item?.style);
  };
  //-------------------------------------------------------------------------
  //Set ID (and optionally style) for base map
  //-------------------------------------------------------------------------
  const setBaseMap = (mapID: string | undefined, style?: string) => {
    if (!mapID) return;
    if (!checkMapExist(mapID)) return;
    const mapInfo = rawMapsList.value.find((item) => item.id == mapID);
    if (mapInfo && mapInfo.apiKey !== undefined && !mapInfo.apiKey) {
      Alerts.warning('toast.api_key.required');
      return;
    }
    if (style) layersStore.setMapStyle(mapID, style);
    currentBaseMap.value = mapID;
    layersStore.setBaseLayer(mapID);
  };
  //------------------------------------------------------------------------
  //Get map info by ID
  //------------------------------------------------------------------------
  const getMapInfo = async (ID: string): Promise<iMapItem | null> => {
    if (!rawMapsList.value.length) await refresh();
    const map = rawMapsList.value.find((item) => item.id == ID);
    return map ? map : null;
  };

  const addLayer = async (layerID: string | undefined) => {
    if (!layerID) return;
    const mapInfo = await getMapInfo(layerID);
    if (!mapInfo) return;
    if (mapInfo.apiKey !== undefined && !mapInfo.apiKey) {
      Alerts.warning('toast.api_key.required');
      return;
    }
    if (!isLayer(layerID)) {
      layers.value.push(mapInfo);
      layersStore.addOverlayLayer(layerID);
    }
  };

  const removeLayer = (layerID: string | undefined) => {
    if (!layerID) return false;
    const index = layers.value.findIndex((item) => item.id == layerID);
    if (index == -1) return false;
    layers.value.splice(index, 1);
    layersStore.removeOverlayLayer(layerID);
    return true;
  };

  //------------------------------------------------------------------------
  //Toggle a layer id on/off, or switch its active style in place:
  //- not active yet -> activate it (with the given style, if any)
  //- active with a DIFFERENT style clicked -> switch style, stays active
  //- active with the SAME (or no) style clicked -> deactivate it
  //------------------------------------------------------------------------
  const toggleLayer = (layerID: string | undefined, style?: string) => {
    if (!layerID) return;
    const index = layers.value.findIndex((item) => item.id == layerID);
    if (index == -1) {
      if (style) layersStore.setMapStyle(layerID, style);
      addLayer(layerID).catch((e) => {
        console.error(e?.message ?? e);
      });
    } else if (style && getActiveStyle(layerID) !== style) {
      layersStore.setMapStyle(layerID, style);
    } else {
      layers.value.splice(index, 1);
      layersStore.removeOverlayLayer(layerID);
    }
  };

  //------------------------------------------------------------------------
  //Whether layerID is active - if style is given, only true when it's also
  //the currently active style for that id (used for per-row checkmarks)
  //------------------------------------------------------------------------
  const isLayer = (layerID: string | undefined, style?: string) => {
    if (!layerID) return false;
    const index = layers.value.findIndex((item) => item.id == layerID);
    if (index == -1) return false;
    if (style == null) return true;
    return getActiveStyle(layerID) === style;
  };
  //------------------------------------------------------------------------
  //Return all reactive variables and functions to manage maps list and current base map
  //------------------------------------------------------------------------
  return {
    rawMapsList,
    currentBaseMap,
    mapsListMenu,
    layersListMenu,
    layers,
    setBaseMap,
    getMapInfo,
    getActiveStyle,
    refresh,
    addLayer,
    removeLayer,
    toggleLayer,
    isLayer,
  };
};
//-------------------------------------------------------------------------
// Export the type of the store instance
//-------------------------------------------------------------------------
export type MapsList = ReturnType<typeof useMapsList>;
