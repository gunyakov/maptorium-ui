//--------------------------------------------------------------------------
//Import vue
//--------------------------------------------------------------------------
import { type Ref, computed, ref } from 'vue';
//--------------------------------------------------------------------------
//Import API and types
//--------------------------------------------------------------------------
import request from 'src/API/ajax';
import type { iMapItem } from 'src/interface';
import { eMapType } from 'src/enum';
import Alerts from 'src/alerts';
//--------------------------------------------------------------------------
//Import stores and composables
//--------------------------------------------------------------------------
import { useMapLayersStore } from 'src/stores/layers';
//--------------------------------------------------------------------------
//Reactive variables to store maps list and current base map
//--------------------------------------------------------------------------
const rawMapsList: Ref<Array<iMapItem>> = ref([]);
const currentBaseMap: Ref<string> = ref('');
const mapsListMenu: Ref<{ [id: string]: Array<iMapItem> | iMapItem }> = ref({});
const layersListMenu: Ref<{ [id: string]: Array<iMapItem> | iMapItem }> = ref({});
const layers: Ref<Array<iMapItem>> = ref([]);
//--------------------------------------------------------------------------
//Group items into a menu structure: items sharing a submenu become an array
//of rows, everything else stays a single flat entry. Styles are chosen in the
//Styles menu, not here: one row per map.
//--------------------------------------------------------------------------
function buildMenu(items: Array<iMapItem>): { [id: string]: Array<iMapItem> | iMapItem } {
  const menu: { [id: string]: Array<iMapItem> | iMapItem } = {};
  for (const item of items) {
    if (!item.submenu) {
      menu[item.name] = item;
      continue;
    }
    const group = menu[item.submenu];
    if (Array.isArray(group)) group.push(item);
    else menu[item.submenu] = [item];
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
  console.log('Current base map:', currentBaseMap.value);
  console.log('Current overlay layers:', layersStore.overlayLayers);
  //------------------------------------------------------------------------
  //Get full maps list from server
  //------------------------------------------------------------------------
  const refresh = async (): Promise<void> => {
    const data = (await request('core.maps', {}, 'get')) as false | Array<iMapItem>;
    if (data) {
      rawMapsList.value = data;
      mapsListMenu.value = buildMenu(data.filter((item) => item.type == eMapType.map));
      layersListMenu.value = buildMenu(data.filter((item) => item.type == eMapType.layer));
      const nextLayers: Array<iMapItem> = [];
      for (const item of layersStore.overlayLayers) {
        const mapInfo = await getMapInfo(item);
        if (mapInfo) nextLayers.push(mapInfo);
      }
      layers.value = nextLayers;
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
  //------------------------------------------------------------------------
  //Choose the style of a map/layer; LayerManipulator redraws on the change
  //------------------------------------------------------------------------
  const setStyle = (ID: string, style: string) => {
    layersStore.setMapStyle(ID, style);
  };
  //------------------------------------------------------------------------
  //The base map and active layers that have more than one style to choose from
  //------------------------------------------------------------------------
  const styledOnMap = computed(() =>
    [rawMapsList.value.find((item) => item.id == currentBaseMap.value), ...layers.value].filter(
      (item): item is iMapItem => (item?.style?.length ?? 0) > 1,
    ),
  );
  //-------------------------------------------------------------------------
  //Set ID for base map
  //-------------------------------------------------------------------------
  const setBaseMap = (mapID: string | undefined) => {
    if (!mapID) return;
    if (!checkMapExist(mapID)) return;
    const mapInfo = rawMapsList.value.find((item) => item.id == mapID);
    if (mapInfo && mapInfo.apiKey !== undefined && !mapInfo.apiKey) {
      Alerts.warning('toast.api_key.required');
      return;
    }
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
    console.log('Current overlay layers:', layersStore.overlayLayers);
    return true;
  };

  const toggleLayer = (layerID: string | undefined) => {
    if (!layerID) return;
    const index = layers.value.findIndex((item) => item.id == layerID);
    if (index == -1) {
      addLayer(layerID).catch((e) => {
        console.error(e?.message ?? e);
      });
    } else {
      layers.value.splice(index, 1);
      layersStore.removeOverlayLayer(layerID);
    }
    console.log('Current overlay layers:', layersStore.overlayLayers);
  };

  const isLayer = (layerID: string | undefined) => {
    if (!layerID) return false;
    return layers.value.some((item) => item.id == layerID);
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
    setStyle,
    styledOnMap,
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
