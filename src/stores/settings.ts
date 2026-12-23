import { defineStore } from 'pinia';
import type { DistanceUnits, SquareUnits } from 'src/enum';
export const useSettingsStore = defineStore('settings', {
  state: () => ({
    lat: 42.69751,
    lng: 23.32415,
    zoom: 3.16,
    locale: 'gb',
    darkMode: false,
    jobManager: false,
    poiManager: false,
    gpsInfo: false,
    proMode: false,
    inspectMode: false,
    layerInspector: false,
    units: 'nmile' as keyof typeof DistanceUnits,
    square: ['hectare'] as Array<keyof typeof SquareUnits>,
    logsLength: 10,
    globe: true,
  }),
  actions: {
    set_coordinates(lat: number, lng: number) {
      this.lat = lat;
      this.lng = lng;
    },
    set_zoom(zoom: number) {
      this.zoom = zoom;
    },
    set_locale(locale: string) {
      this.locale = locale;
    },
    set_darkMode(value: boolean) {
      this.darkMode = value;
    },
    set_globe(value: boolean) {
      this.globe = value;
    },
    set_jobManager(value: boolean) {
      this.jobManager = value;
    },
    set_poiManager(value: boolean) {
      this.poiManager = value;
    },
    set_gpsInfo(value: boolean) {
      this.gpsInfo = value;
    },
    set_proMode(value: boolean) {
      this.proMode = value;
    },
    set_inspectMode(value: boolean) {
      this.inspectMode = value;
    },
    set_layerInspector(value: boolean) {
      this.layerInspector = value;
    },
    set_units(units: keyof typeof DistanceUnits) {
      this.units = units;
    },
    set_square(square: keyof typeof SquareUnits) {
      if (this.square.includes(square)) {
        this.square = this.square.filter((item) => item !== square);
      } else {
        this.square = [...this.square, square];
      }
    },
    reset_coords() {
      this.lat = 42.69751;
      this.lng = 23.32415;
      this.zoom = 12;
    },
    getBaseURL() {
      return window.location.origin;
    },
    getVersion() {
      return '2.1.0';
    },
  },
  // jobManager and poiManager are persisted: both panels reopen as left.
  // layerInspector deliberately excluded: Layer Inspector must always start
  // closed on app launch, regardless of whether it was left open last time.
  persist: {
    omit: ['layerInspector'],
  },
});

// Export the type of the store instance
export type SettingsStore = ReturnType<typeof useSettingsStore>;
