import { defineStore } from 'pinia';
export const useMapLayersStore = defineStore('mapLayers', {
  state: () => ({
    baseLayer: 'arcgissat',
    overlayLayers: [] as string[],
    // Chosen style id per map/layer id, for entries with more than one
    // available style. Falls back to that item's own style[0] when absent.
    mapStyles: {} as Record<string, string>,
  }),
  actions: {
    setBaseLayer(layer: string) {
      this.baseLayer = layer;
    },
    addOverlayLayer(layer: string) {
      if (!this.overlayLayers.includes(layer)) {
        this.overlayLayers.push(layer);
      }
    },
    removeOverlayLayer(layer: string) {
      this.overlayLayers = this.overlayLayers.filter((l) => l !== layer);
    },
    clearOverlayLayers() {
      this.overlayLayers = [];
    },
    setMapStyle(mapID: string, style: string) {
      this.mapStyles[mapID] = style;
    },
    getMapStyle(mapID: string, availableStyles?: string[]): string | undefined {
      // A saved choice the map no longer offers falls back to its first style.
      const chosen = this.mapStyles[mapID];
      return chosen && availableStyles?.includes(chosen) ? chosen : availableStyles?.[0];
    },
  },
  persist: true,
});

// Export the type of the store instance
export type MapLayersStore = ReturnType<typeof useMapLayersStore>;
