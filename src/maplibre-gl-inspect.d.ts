declare global {
  interface MaplibreInspectOptions {
    showInspectMap?: boolean;
    showInspectMapPopup?: boolean;
    showMapPopup?: boolean;
    showMapPopupOnHover?: boolean;
    showInspectMapPopupOnHover?: boolean;
    popup?: maplibregl.Popup;
    selectThreshold?: number;
  }

  interface MaplibreInspectInstance extends maplibregl.IControl {
    enable(): void;
    disable(): void;
    toggleInspector(): void;
  }

  interface MaplibreInspectConstructor {
    new (options?: MaplibreInspectOptions): MaplibreInspectInstance;
  }

  const MaplibreInspect: MaplibreInspectConstructor;

  interface Window {
    MaplibreInspect: MaplibreInspectConstructor;
  }
}

export {};
